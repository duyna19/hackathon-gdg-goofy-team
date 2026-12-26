import type { CoreDependencies } from "./ports";
import {
  applyScheduleItemEdit,
  buildItemFromExtraction,
  computeWeekSummaryForRange,
  filterAndNormalizeExtractedItems,
  isValidCalendarDate,
  makeNoticeKey,
  sortDraftByUrgency,
  toScheduleItemView,
  validateAiBatchOutput,
} from "./rules";
import {
  formatVietnamDayMonth,
  getVietnamDateString,
  getVietnamWeekRange,
  getVietnamWeekRangeFromDateString,
} from "./time";
import type {
  ConnectGmailInput,
  ConnectGmailResult,
  ConnectionRecord,
  CoreConfig,
  EditScheduleItemPatch,
  ExistingItemSummary,
  FilteredNoticeRecord,
  HealthStatus,
  ItemActionResult,
  PublicConnectionSummary,
  PushPayload,
  QuickPasteInput,
  QuickPasteResult,
  RawNotice,
  ScheduleItem,
  ScheduleView,
  SourcePlatform,
  SyncAllConnectionEntry,
  SyncAllConnectionsResult,
  SyncConnectionResult,
  UserRecord,
  WeekSummary,
} from "./types";

const SYNC_LOCK_TTL_MS = 60_000;
const INITIAL_FETCH_LIMIT = 50;
const INCREMENTAL_FETCH_LIMIT = 50;
const DEFAULT_DEMO_AI_LIMIT = 10;
const MAX_AI_RETRY_ATTEMPTS = 3;

export interface UniFlowCore {
  checkHealth(): Promise<HealthStatus>;
  startDemoSession(): Promise<UserRecord>;
  connectGmailAccount(input: ConnectGmailInput): Promise<ConnectGmailResult>;
  getScheduleView(
    userId: string,
    options?: { weekDate?: string }
  ): Promise<ScheduleView>;
  listFilteredNotices(userId: string): Promise<FilteredNoticeRecord[]>;
  ingestQuickPaste(
    userId: string,
    input: QuickPasteInput
  ): Promise<QuickPasteResult>;
  approveItem(userId: string, itemId: string): Promise<ItemActionResult>;
  editItem(
    userId: string,
    itemId: string,
    patch: EditScheduleItemPatch
  ): Promise<ItemActionResult>;
  dismissItem(userId: string, itemId: string): Promise<ItemActionResult>;
  removeOfficialItem(userId: string, itemId: string): Promise<ItemActionResult>;
  restoreItem(userId: string, itemId: string): Promise<ItemActionResult>;
  markItemSeen(userId: string, itemId: string): Promise<ItemActionResult>;
  syncConnection(
    userId: string,
    source: SourcePlatform
  ): Promise<SyncConnectionResult>;
  syncAllConnections(): Promise<SyncAllConnectionsResult>;
}

function computeWeekSummary(
  items: ScheduleItem[],
  now: Date,
  weekDate?: string
): WeekSummary {
  const { weekStart, weekEnd } =
    weekDate && isValidCalendarDate(weekDate)
      ? getVietnamWeekRangeFromDateString(weekDate)
      : getVietnamWeekRange(now);
  return computeWeekSummaryForRange(items, weekStart, weekEnd, now);
}

function buildPushPayload(items: ScheduleItem[]): PushPayload {
  const sorted = [...items].sort((a, b) => {
    const keyA = a.date ? `${a.date}T${a.startTime ?? "00:00"}` : "9999-99-99";
    const keyB = b.date ? `${b.date}T${b.startTime ?? "00:00"}` : "9999-99-99";
    return keyA.localeCompare(keyB);
  });

  const earliest = sorted[0];
  const remaining = sorted.length - 1;
  const datePart = earliest.date ? formatVietnamDayMonth(earliest.date) : "Chưa có ngày";
  const timePart = earliest.startTime
    ? earliest.endTime
      ? `${earliest.startTime}–${earliest.endTime}`
      : earliest.startTime
    : earliest.kind === "deadline" && earliest.date
      ? `Trước ${datePart}`
      : "";

  const scheduleSummary = timePart
    ? `${timePart}, ${datePart}`
    : datePart;
  const body =
    remaining > 0
      ? `${scheduleSummary} (+${remaining} việc mới cần duyệt)`
      : `${scheduleSummary} — cần duyệt trong Lịch nháp`;

  return {
    title: earliest.title,
    body,
    url: `/?item=${encodeURIComponent(earliest.id)}`,
  };
}

export function createUniFlowCore(
  deps: CoreDependencies,
  config: CoreConfig = {}
): UniFlowCore {
  const demoAiLimit = config.demoAiLimit ?? DEFAULT_DEMO_AI_LIMIT;

  const core: UniFlowCore = {
    async checkHealth(): Promise<HealthStatus> {
      const checkedAt = deps.clock.now().toISOString();
      const ping = await deps.store.ping();
      return {
        ok: ping.ok,
        storageMode: ping.storageMode,
        schemaVersion: ping.schemaVersion,
        checkedAt,
        ...(ping.error ? { error: ping.error } : {}),
      };
    },

    async startDemoSession(): Promise<UserRecord> {
      const user: UserRecord = {
        id: `demo_${globalThis.crypto.randomUUID()}`,
        isDemo: true,
        demoAiCalls: 0,
        createdAt: deps.clock.now().toISOString(),
      };
      await deps.store.upsertUser(user);
      return user;
    },

    async connectGmailAccount(
      input: ConnectGmailInput
    ): Promise<ConnectGmailResult> {
      const googleSub = input.googleSub.trim();
      const email = input.email.trim();
      if (!googleSub || !email) {
        throw new Error("Thiếu thông tin tài khoản Google (sub hoặc email).");
      }

      const nowIso = deps.clock.now().toISOString();
      const userId = `google_${googleSub}`;
      const existingUser = await deps.store.getUser(userId);

      const user: UserRecord = {
        id: userId,
        googleSub,
        email,
        name: input.name?.trim() || existingUser?.name,
        isDemo: false,
        demoAiCalls: existingUser?.demoAiCalls ?? 0,
        createdAt: existingUser?.createdAt ?? nowIso,
      };
      await deps.store.upsertUser(user);

      const existingConnections = await deps.store.getConnections(userId);
      const existingGmail = existingConnections.find(
        (c) => c.source === "gmail"
      );

      const connection: ConnectionRecord = {
        id: existingGmail?.id ?? `conn_gmail_${googleSub}`,
        userId,
        source: "gmail",
        accountEmail: email,
        status: "active",
        encryptedRefreshToken: input.encryptedRefreshToken,
        encryptedAccessToken: input.encryptedAccessToken,
        tokenExpiresAt: input.tokenExpiresAt,
        lastSyncedAt: existingGmail?.lastSyncedAt,
        lastSyncError: undefined,
        syncLockedUntil: existingGmail?.syncLockedUntil,
      };
      await deps.store.upsertConnection(connection);

      return { user, connection };
    },

    async ingestQuickPaste(
      userId: string,
      input: QuickPasteInput
    ): Promise<QuickPasteResult> {
      const now = deps.clock.now();
      const nowIso = now.toISOString();
      const trimmedText = input.text.trim();
      if (!trimmedText) {
        return {
          status: "ai_error",
          createdItems: [],
          filteredPastCount: 0,
          message: "Vui lòng dán nội dung thông báo trước khi gửi.",
          error: "Nội dung thông báo trống.",
        };
      }

      let sentAt = nowIso;
      if (input.sentAt) {
        const parsedSent = new Date(input.sentAt);
        if (Number.isNaN(parsedSent.getTime())) {
          return {
            status: "ai_error",
            createdItems: [],
            filteredPastCount: 0,
            message: "Thời điểm gửi không hợp lệ.",
            error: "Invalid sentAt timestamp",
          };
        }
        sentAt = parsedSent.toISOString();
      }

      const user = await deps.store.getUser(userId);
      let remainingDemoAiCalls: number | undefined;
      if (user?.isDemo) {
        const quota = await deps.store.incrementDemoAiCalls(
          userId,
          demoAiLimit
        );
        remainingDemoAiCalls = Math.max(0, demoAiLimit - quota.count);
        if (!quota.allowed) {
          return {
            status: "quota_exceeded",
            createdItems: [],
            filteredPastCount: 0,
            remainingDemoAiCalls: 0,
            message: `Phiên xem thử đã hết giới hạn ${demoAiLimit} lượt gọi AI. Bạn vẫn có thể xem các mục đã có trong Lịch nháp.`,
            error: "Demo AI call quota exceeded",
          };
        }
      }

      const sender = input.sender?.trim() || undefined;
      const externalId = `paste_${globalThis.crypto.randomUUID()}`;

      const notice: RawNotice = {
        source: input.source,
        externalId,
        viaQuickPaste: true,
        sender,
        sentAt,
        text: trimmedText,
      };

      const existing = await deps.store.listItems(userId);
      const existingSummaries: ExistingItemSummary[] = existing.map((i) => ({
        id: i.id,
        kind: i.kind,
        status: i.status,
        title: i.title,
        course: i.course,
        date: i.date,
        startTime: i.startTime,
        endTime: i.endTime,
        location: i.location,
      }));

      let validatedOutput;
      try {
        const rawAiOutput = await deps.aiReader.extractBatch({
          notices: [notice],
          existingItems: existingSummaries,
          nowIso,
        });
        validatedOutput = validateAiBatchOutput(rawAiOutput, [externalId]);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        return {
          status: "ai_error",
          createdItems: [],
          filteredPastCount: 0,
          remainingDemoAiCalls,
          message:
            "AI không đọc được thông báo lúc này. Nội dung bạn dán vẫn được giữ nguyên để gửi lại.",
          error: errorMessage,
        };
      }

      const extraction = validatedOutput.results.find(
        (r) => r.externalId === externalId
      );
      const noticeKey = makeNoticeKey(notice.source, notice.externalId);

      if (!extraction || !extraction.hasSchedule || extraction.items.length === 0) {
        await deps.store.addFilteredNotice({
          id: globalThis.crypto.randomUUID(),
          userId,
          noticeKey,
          source: notice.source,
          externalId: notice.externalId,
          sentAt: notice.sentAt,
          reason: "no_schedule",
        });
        await deps.store.markNoticeProcessed(userId, {
          userId,
          noticeKey,
          source: notice.source,
          externalId: notice.externalId,
          sentAt: notice.sentAt,
          outcome: "filtered",
        });
        return {
          status: "filtered_no_schedule",
          createdItems: [],
          filteredPastCount: 0,
          remainingDemoAiCalls,
          message:
            "Thông báo không có lịch học hay deadline nào nên không vào Lịch nháp.",
        };
      }

      const { kept, filteredPastCount } = filterAndNormalizeExtractedItems(
        extraction.items,
        now
      );

      if (kept.length === 0) {
        await deps.store.addFilteredNotice({
          id: globalThis.crypto.randomUUID(),
          userId,
          noticeKey,
          source: notice.source,
          externalId: notice.externalId,
          sentAt: notice.sentAt,
          reason: "past_event",
        });
        await deps.store.markNoticeProcessed(userId, {
          userId,
          noticeKey,
          source: notice.source,
          externalId: notice.externalId,
          sentAt: notice.sentAt,
          outcome: "filtered",
        });
        return {
          status: "filtered_past_only",
          createdItems: [],
          filteredPastCount,
          remainingDemoAiCalls,
          message:
            "Thông báo chỉ nói về việc đã qua nên không vào Lịch nháp.",
        };
      }

      const createdItems = kept.map((extracted) =>
        buildItemFromExtraction(userId, notice, extracted, nowIso)
      );

      await deps.store.saveItems(userId, createdItems);
      await deps.store.markNoticeProcessed(userId, {
        userId,
        noticeKey,
        source: notice.source,
        externalId: notice.externalId,
        sentAt: notice.sentAt,
        outcome: "extracted",
      });

      const views = sortDraftByUrgency(
        createdItems.map((item) => toScheduleItemView(item, now))
      );
      const pastSuffix =
        filteredPastCount > 0
          ? ` (đã bỏ qua ${filteredPastCount} việc đã qua)`
          : "";
      return {
        status: "extracted",
        createdItems: views,
        filteredPastCount,
        remainingDemoAiCalls,
        message: `Đã trích xuất ${views.length} mục lịch vào Lịch nháp${pastSuffix}.`,
      };
    },

    async approveItem(
      userId: string,
      itemId: string
    ): Promise<ItemActionResult> {
      const item = await deps.store.getItem(userId, itemId);
      if (!item) {
        return {
          ok: false,
          code: "not_found",
          error: "Không tìm thấy mục lịch.",
        };
      }

      if (item.status !== "pending_review") {
        return {
          ok: false,
          code: "invalid_state",
          error:
            item.status === "approved"
              ? "Mục lịch này đã được duyệt vào Lịch chính thức."
              : "Cần khôi phục mục lịch từ danh sách Đã bỏ qua trước khi duyệt.",
        };
      }

      const now = deps.clock.now();
      const currentView = toScheduleItemView(item, now);
      if (!currentView.canApprove) {
        return {
          ok: false,
          code: "not_approvable",
          error:
            currentView.missingReason ??
            "Còn thiếu thông tin bắt buộc trước khi duyệt.",
          missingFields: currentView.missingFields,
        };
      }

      const nowIso = now.toISOString();
      const approved: ScheduleItem = {
        ...item,
        status: "approved",
        isNew: false,
        updatedAt: nowIso,
      };

      await deps.store.saveItems(userId, [approved]);
      return {
        ok: true,
        item: toScheduleItemView(approved, now),
      };
    },

    async editItem(
      userId: string,
      itemId: string,
      patch: EditScheduleItemPatch
    ): Promise<ItemActionResult> {
      const item = await deps.store.getItem(userId, itemId);
      if (!item) {
        return {
          ok: false,
          code: "not_found",
          error: "Không tìm thấy mục lịch.",
        };
      }

      const now = deps.clock.now();
      const nowIso = now.toISOString();
      const applied = applyScheduleItemEdit(item, patch, nowIso);
      if (!applied.ok) {
        return {
          ok: false,
          code: "validation_error",
          error: applied.error,
        };
      }

      const updatedItem: ScheduleItem = {
        ...applied.item,
        isNew: false,
      };
      await deps.store.saveItems(userId, [updatedItem]);
      return {
        ok: true,
        item: toScheduleItemView(updatedItem, now),
      };
    },

    async dismissItem(
      userId: string,
      itemId: string
    ): Promise<ItemActionResult> {
      const item = await deps.store.getItem(userId, itemId);
      if (!item) {
        return {
          ok: false,
          code: "not_found",
          error: "Không tìm thấy mục lịch.",
        };
      }

      if (item.status !== "pending_review") {
        return {
          ok: false,
          code: "invalid_state",
          error: "Chỉ có thể bỏ qua mục lịch đang chờ duyệt trong Lịch nháp.",
        };
      }

      const now = deps.clock.now();
      const nowIso = now.toISOString();
      const ignored: ScheduleItem = {
        ...item,
        status: "ignored",
        isNew: false,
        updatedAt: nowIso,
      };

      await deps.store.saveItems(userId, [ignored]);
      return {
        ok: true,
        item: toScheduleItemView(ignored, now),
      };
    },

    async removeOfficialItem(
      userId: string,
      itemId: string
    ): Promise<ItemActionResult> {
      const item = await deps.store.getItem(userId, itemId);
      if (!item) {
        return {
          ok: false,
          code: "not_found",
          error: "Không tìm thấy mục lịch.",
        };
      }

      if (item.status !== "approved") {
        return {
          ok: false,
          code: "invalid_state",
          error: "Chỉ có thể gỡ mục lịch đã duyệt khỏi Lịch chính thức.",
        };
      }

      const now = deps.clock.now();
      const nowIso = now.toISOString();
      const removed: ScheduleItem = {
        ...item,
        status: "ignored",
        isNew: false,
        pendingUpdate: undefined,
        updatedAt: nowIso,
      };

      await deps.store.saveItems(userId, [removed]);
      return {
        ok: true,
        item: toScheduleItemView(removed, now),
      };
    },

    async restoreItem(
      userId: string,
      itemId: string
    ): Promise<ItemActionResult> {
      const item = await deps.store.getItem(userId, itemId);
      if (!item) {
        return {
          ok: false,
          code: "not_found",
          error: "Không tìm thấy mục lịch.",
        };
      }

      if (item.status !== "ignored") {
        return {
          ok: false,
          code: "invalid_state",
          error: "Chỉ có thể khôi phục mục nằm trong danh sách Đã bỏ qua.",
        };
      }

      const now = deps.clock.now();
      const nowIso = now.toISOString();
      const restored: ScheduleItem = {
        ...item,
        status: "pending_review",
        updatedAt: nowIso,
      };

      await deps.store.saveItems(userId, [restored]);
      return {
        ok: true,
        item: toScheduleItemView(restored, now),
      };
    },

    async markItemSeen(
      userId: string,
      itemId: string
    ): Promise<ItemActionResult> {
      const item = await deps.store.getItem(userId, itemId);
      if (!item) {
        return {
          ok: false,
          code: "not_found",
          error: "Không tìm thấy mục lịch.",
        };
      }

      const now = deps.clock.now();
      if (!item.isNew) {
        return {
          ok: true,
          item: toScheduleItemView(item, now),
        };
      }

      const seen: ScheduleItem = {
        ...item,
        isNew: false,
        updatedAt: now.toISOString(),
      };
      await deps.store.saveItems(userId, [seen]);
      return {
        ok: true,
        item: toScheduleItemView(seen, now),
      };
    },

    async listFilteredNotices(userId: string): Promise<FilteredNoticeRecord[]> {
      return deps.store.listFilteredNotices(userId);
    },

    async getScheduleView(
      userId: string,
      options?: { weekDate?: string }
    ): Promise<ScheduleView> {
      const now = deps.clock.now();
      const [items, filtered, connections] = await Promise.all([
        deps.store.listItems(userId),
        deps.store.listFilteredNotices(userId),
        deps.store.getConnections(userId),
      ]);

      const views = items.map((item) => toScheduleItemView(item, now));
      const draftItems = sortDraftByUrgency(
        views.filter(
          (i) => i.status === "pending_review" || Boolean(i.pendingUpdate)
        )
      );
      const officialItems = sortDraftByUrgency(
        views.filter((i) => i.status === "approved")
      );
      const ignoredItems = views
        .filter((i) => i.status === "ignored")
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

      const publicConnections: PublicConnectionSummary[] = connections.map(
        (c) => ({
          id: c.id,
          source: c.source,
          accountEmail: c.accountEmail,
          status: c.status,
          lastSyncedAt: c.lastSyncedAt,
          lastSyncError: c.lastSyncError,
        })
      );

      return {
        userId,
        serverNowIso: now.toISOString(),
        vietnamDate: getVietnamDateString(now),
        draftItems,
        officialItems,
        ignoredItems,
        filteredCount: filtered.length,
        connections: publicConnections,
        weekSummary: computeWeekSummary(items, now, options?.weekDate),
      };
    },

    async syncConnection(
      userId: string,
      source: SourcePlatform
    ): Promise<SyncConnectionResult> {
      const now = deps.clock.now();
      const nowIso = now.toISOString();

      const connections = await deps.store.getConnections(userId);
      const connection = connections.find((c) => c.source === source);
      if (!connection || connection.status === "disconnected") {
        return {
          connectionId: "",
          source,
          status: "not_found",
          fetchedCount: 0,
          createdItemIds: [],
          filteredCount: 0,
          pushSent: false,
        };
      }

      if (connection.status === "expired") {
        return {
          connectionId: connection.id,
          source,
          status: "error",
          fetchedCount: 0,
          createdItemIds: [],
          filteredCount: 0,
          pushSent: false,
          lastSyncedAt: connection.lastSyncedAt,
          error:
            connection.lastSyncError ??
            "Kết nối Gmail đã hết hạn. Vui lòng kết nối lại.",
        };
      }

      const locked = await deps.store.acquireSyncLock(
        connection.id,
        SYNC_LOCK_TTL_MS,
        now
      );
      if (!locked) {
        return {
          connectionId: connection.id,
          source,
          status: "skipped_locked",
          fetchedCount: 0,
          createdItemIds: [],
          filteredCount: 0,
          pushSent: false,
        };
      }

      try {
        const isInitial = !connection.lastSyncedAt;
        const since = connection.lastSyncedAt
          ? new Date(new Date(connection.lastSyncedAt).getTime() - 120_000)
          : new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

        const { notices } = await deps.noticeSource.fetchNotices(connection, {
          since,
          limit: isInitial ? INITIAL_FETCH_LIMIT : INCREMENTAL_FETCH_LIMIT,
          isInitial,
        });

        const unseenNotices: RawNotice[] = [];
        const seenKeysInBatch = new Set<string>();
        for (const notice of notices) {
          const key = makeNoticeKey(notice.source, notice.externalId);
          if (seenKeysInBatch.has(key)) continue;
          seenKeysInBatch.add(key);
          const alreadyProcessed = await deps.store.hasProcessedNotice(
            userId,
            key
          );
          if (!alreadyProcessed) {
            unseenNotices.push(notice);
          }
        }

        const createdItems: ScheduleItem[] = [];
        let filteredCount = 0;

        if (unseenNotices.length > 0) {
          const existing = await deps.store.listItems(userId);
          const existingSummaries: ExistingItemSummary[] = existing.map((i) => ({
            id: i.id,
            kind: i.kind,
            status: i.status,
            title: i.title,
            course: i.course,
            date: i.date,
            startTime: i.startTime,
            endTime: i.endTime,
            location: i.location,
          }));

          let aiOutput;
          try {
            const rawAiOutput = await deps.aiReader.extractBatch({
              notices: unseenNotices,
              existingItems: existingSummaries,
              nowIso,
            });
            aiOutput = validateAiBatchOutput(
              rawAiOutput,
              unseenNotices.map((n) => n.externalId)
            );
          } catch (aiErr) {
            const message =
              aiErr instanceof Error ? aiErr.message : String(aiErr);
            let unreadableCount = 0;

            for (const notice of unseenNotices) {
              const key = makeNoticeKey(notice.source, notice.externalId);
              const attempts = await deps.store.incrementRetryCount(
                userId,
                key,
                message
              );
              if (attempts >= MAX_AI_RETRY_ATTEMPTS) {
                unreadableCount += 1;
                await deps.store.addFilteredNotice({
                  id: globalThis.crypto.randomUUID(),
                  userId,
                  noticeKey: key,
                  source: notice.source,
                  externalId: notice.externalId,
                  sentAt: notice.sentAt,
                  reason: "unreadable",
                  webUrl: notice.webUrl,
                });
                await deps.store.markNoticeProcessed(userId, {
                  userId,
                  noticeKey: key,
                  source: notice.source,
                  externalId: notice.externalId,
                  sentAt: notice.sentAt,
                  outcome: "unreadable",
                });
                await deps.store.clearRetryCount(userId, key);
              }
            }

            const latestConn =
              (await deps.store.getConnections(userId)).find(
                (c) => c.id === connection.id
              ) ?? connection;
            await deps.store.upsertConnection({
              ...latestConn,
              lastSyncError: message,
            });

            return {
              connectionId: connection.id,
              source,
              status: "error",
              fetchedCount: notices.length,
              createdItemIds: [],
              filteredCount: unreadableCount,
              pushSent: false,
              lastSyncedAt: connection.lastSyncedAt,
              error: message,
            };
          }

          const byExternalId = new Map(
            aiOutput.results.map((r) => [r.externalId, r])
          );

          for (const notice of unseenNotices) {
            const key = makeNoticeKey(notice.source, notice.externalId);
            await deps.store.clearRetryCount(userId, key);
            const result = byExternalId.get(notice.externalId);

            if (!result || !result.hasSchedule || result.items.length === 0) {
              filteredCount += 1;
              await deps.store.addFilteredNotice({
                id: globalThis.crypto.randomUUID(),
                userId,
                noticeKey: key,
                source: notice.source,
                externalId: notice.externalId,
                sentAt: notice.sentAt,
                reason: "no_schedule",
                webUrl: notice.webUrl,
              });
              await deps.store.markNoticeProcessed(userId, {
                userId,
                noticeKey: key,
                source: notice.source,
                externalId: notice.externalId,
                sentAt: notice.sentAt,
                outcome: "filtered",
              });
              continue;
            }

            const { kept } = filterAndNormalizeExtractedItems(
              result.items,
              now
            );

            if (kept.length === 0) {
              filteredCount += 1;
              await deps.store.addFilteredNotice({
                id: globalThis.crypto.randomUUID(),
                userId,
                noticeKey: key,
                source: notice.source,
                externalId: notice.externalId,
                sentAt: notice.sentAt,
                reason: "past_event",
                webUrl: notice.webUrl,
              });
              await deps.store.markNoticeProcessed(userId, {
                userId,
                noticeKey: key,
                source: notice.source,
                externalId: notice.externalId,
                sentAt: notice.sentAt,
                outcome: "filtered",
              });
              continue;
            }

            for (const extracted of kept) {
              createdItems.push(
                buildItemFromExtraction(userId, notice, extracted, nowIso)
              );
            }

            await deps.store.markNoticeProcessed(userId, {
              userId,
              noticeKey: key,
              source: notice.source,
              externalId: notice.externalId,
              sentAt: notice.sentAt,
              outcome: "extracted",
            });
          }

          if (createdItems.length > 0) {
            await deps.store.saveItems(userId, createdItems);
          }
        }

        const latestConn =
          (await deps.store.getConnections(userId)).find(
            (c) => c.id === connection.id
          ) ?? connection;
        await deps.store.upsertConnection({
          ...latestConn,
          lastSyncedAt: nowIso,
          lastSyncError: undefined,
        });

        let pushSent = false;
        if (createdItems.length > 0) {
          const subscriptions = await deps.store.listPushSubscriptions(userId);
          if (subscriptions.length > 0) {
            const payload = buildPushPayload(createdItems);
            for (const sub of subscriptions) {
              const sendRes = await deps.pushSender.send(sub, payload);
              if (sendRes.ok) {
                pushSent = true;
              } else if (sendRes.gone) {
                await deps.store.deletePushSubscription(userId, sub.endpoint);
              }
            }
          }
        }

        return {
          connectionId: connection.id,
          source,
          status: "synced",
          fetchedCount: notices.length,
          createdItemIds: createdItems.map((i) => i.id),
          filteredCount,
          pushSent,
          lastSyncedAt: nowIso,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const isExpired =
          typeof err === "object" &&
          err !== null &&
          "code" in err &&
          (err as { code?: unknown }).code === "CONNECTION_EXPIRED";

        const latestConn =
          (await deps.store.getConnections(userId)).find(
            (c) => c.id === connection.id
          ) ?? connection;
        await deps.store.upsertConnection({
          ...latestConn,
          status: isExpired ? "expired" : latestConn.status,
          lastSyncError: message,
        });
        return {
          connectionId: connection.id,
          source,
          status: "error",
          fetchedCount: 0,
          createdItemIds: [],
          filteredCount: 0,
          pushSent: false,
          lastSyncedAt: connection.lastSyncedAt,
          error: message,
        };
      } finally {
        await deps.store.releaseSyncLock(connection.id);
      }
    },

    async syncAllConnections(): Promise<SyncAllConnectionsResult> {
      const checkedAt = deps.clock.now().toISOString();
      const activeConnections = await deps.store.listActiveConnections();

      const results = await Promise.all(
        activeConnections.map(async (conn): Promise<SyncAllConnectionEntry> => {
          try {
            const res = await core.syncConnection(conn.userId, conn.source);
            return {
              userId: conn.userId,
              connectionId: res.connectionId || conn.id,
              source: conn.source,
              accountEmail: conn.accountEmail,
              status: res.status,
              fetchedCount: res.fetchedCount,
              createdCount: res.createdItemIds.length,
              filteredCount: res.filteredCount,
              pushSent: res.pushSent,
              lastSyncedAt: res.lastSyncedAt,
              ...(res.error ? { error: res.error } : {}),
            };
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            return {
              userId: conn.userId,
              connectionId: conn.id,
              source: conn.source,
              accountEmail: conn.accountEmail,
              status: "error",
              fetchedCount: 0,
              createdCount: 0,
              filteredCount: 0,
              pushSent: false,
              lastSyncedAt: conn.lastSyncedAt,
              error: message,
            };
          }
        })
      );

      let syncedCount = 0;
      let skippedLockedCount = 0;
      let errorCount = 0;
      let totalCreatedItems = 0;

      for (const entry of results) {
        if (entry.status === "synced") syncedCount += 1;
        else if (entry.status === "skipped_locked") skippedLockedCount += 1;
        else errorCount += 1;
        totalCreatedItems += entry.createdCount;
      }

      return {
        checkedAt,
        totalConnections: activeConnections.length,
        syncedCount,
        skippedLockedCount,
        errorCount,
        totalCreatedItems,
        results,
      };
    },
  };

  return core;
}
