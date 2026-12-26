import type { CoreDependencies } from "./ports";
import {
  applyPendingUpdateApproval,
  applyPendingUpdateDismissal,
  applyScheduleItemEdit,
  buildItemFromExtraction,
  computeConflicts,
  computeNoticeContentHash,
  computeWeekSummaryForRange,
  filterAndNormalizeExtractedItems,
  findExistingSplitOwnerItem,
  getDraftUrgencyKey,
  hasAnySplitBlockForNotice,
  isSplitBlockedForItem,
  isValidCalendarDate,
  makeNoticeKey,
  mergeDuplicateIntoItem,
  sortDraftByUrgency,
  splitCitationFromItem,
  toScheduleItemView,
  validateAiBatchOutput,
} from "./rules";
import {
  formatVietnamDayMonth,
  getVietnamDateString,
  getVietnamWeekRange,
  getVietnamWeekRangeFromDateString,
} from "./time";
import { buildSampleDataset } from "./sample-data";
import type {
  AiBatchOutput,
  AiExtractedItem,
  ConnectGmailInput,
  ConnectGmailResult,
  ConnectionRecord,
  CoreConfig,
  DisconnectSourceResult,
  EditScheduleItemPatch,
  ExistingItemSummary,
  FilteredNoticeRecord,
  FilteredNoticeViewItem,
  FilteredNoticesView,
  FilteredReason,
  HealthStatus,
  ItemActionResult,
  LiveSubjectsStatus,
  LoadSampleDataResult,
  PublicConnectionSummary,
  ProcessedNoticeRecord,
  PushPayload,
  PushSubscriptionResult,
  QuickPasteInput,
  QuickPasteResult,
  RawNotice,
  RegisterPushSubscriptionInput,
  ScheduleItem,
  ScheduleView,
  SourceEntryView,
  SourcePlatform,
  SourcesView,
  SplitBlock,
  SplitCitationResult,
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
  getSourcesView(userId: string): Promise<SourcesView>;
  disconnectSource(
    userId: string,
    source: SourcePlatform
  ): Promise<DisconnectSourceResult>;
  listFilteredNotices(userId: string): Promise<FilteredNoticeRecord[]>;
  getFilteredNoticesView(userId: string): Promise<FilteredNoticesView>;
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
  splitCitation(
    userId: string,
    itemId: string,
    citationId: string
  ): Promise<SplitCitationResult>;
  markItemSeen(userId: string, itemId: string): Promise<ItemActionResult>;
  syncConnection(
    userId: string,
    source: SourcePlatform
  ): Promise<SyncConnectionResult>;
  syncAllConnections(): Promise<SyncAllConnectionsResult>;
  isSampleDataLoaded(userId: string): Promise<boolean>;
  loadSampleData(userId: string): Promise<LoadSampleDataResult>;
  registerPushSubscription(
    userId: string,
    input: RegisterPushSubscriptionInput
  ): Promise<PushSubscriptionResult>;
  unregisterPushSubscription(
    userId: string,
    endpoint: string
  ): Promise<PushSubscriptionResult>;
}

function toExistingItemSummary(item: ScheduleItem): ExistingItemSummary {
  return {
    id: item.id,
    kind: item.kind,
    status: item.status,
    title: item.title,
    course: item.course,
    date: item.date,
    startTime: item.startTime,
    endTime: item.endTime,
    location: item.location,
    isCancelled: item.isCancelled,
  };
}

const FILTERED_REASON_LABELS: Record<FilteredReason, string> = {
  no_schedule: "Không có lịch",
  past_event: "Chỉ có việc đã qua",
  unreadable: "không đọc được",
};

function isConnectionExpiredError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "CONNECTION_EXPIRED"
  );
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
    const keyA = getDraftUrgencyKey(a) || "9999-99-99";
    const keyB = getDraftUrgencyKey(b) || "9999-99-99";
    return keyA.localeCompare(keyB);
  });

  const earliest = sorted[0];
  const remaining = sorted.length - 1;
  const effectiveDate = earliest.pendingUpdate?.date ?? earliest.date;
  const effectiveStart = earliest.pendingUpdate?.startTime ?? earliest.startTime;
  const effectiveEnd = earliest.pendingUpdate?.endTime ?? earliest.endTime;
  const isCancel =
    earliest.pendingUpdate?.isCancelled === true || earliest.isCancelled;

  const datePart = effectiveDate
    ? formatVietnamDayMonth(effectiveDate)
    : "Chưa có ngày";
  const timePart = effectiveStart
    ? effectiveEnd
      ? `${effectiveStart}–${effectiveEnd}`
      : effectiveStart
    : earliest.kind === "deadline" && effectiveDate
      ? `Trước ${datePart}`
      : "";

  const scheduleSummary = isCancel
    ? `Báo hủy · ${timePart ? `${timePart}, ${datePart}` : datePart}`
    : timePart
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

interface BatchIngestionState {
  itemsById: Map<string, ScheduleItem>;
  splitBlocks: SplitBlock[];
  batchGroupToItemId: Map<string, string>;
  dirtyItemIds: Set<string>;
  createdItemIds: Set<string>;
  mergedItemIds: Set<string>;
  updatedItemIds: Set<string>;
}

function createBatchIngestionState(
  existingItems: ScheduleItem[],
  splitBlocks: SplitBlock[]
): BatchIngestionState {
  return {
    itemsById: new Map(existingItems.map((item) => [item.id, item])),
    splitBlocks,
    batchGroupToItemId: new Map(),
    dirtyItemIds: new Set(),
    createdItemIds: new Set(),
    mergedItemIds: new Set(),
    updatedItemIds: new Set(),
  };
}

function applyExtractedItemToBatch(
  state: BatchIngestionState,
  userId: string,
  notice: RawNotice,
  extracted: AiExtractedItem,
  nowIso: string,
  contentHash: string
): { outcome: "created" | "merged"; item: ScheduleItem } {
  const noticeKey = makeNoticeKey(notice.source, notice.externalId);
  const batchGroupKey = extracted.batchGroupKey?.trim() || undefined;
  let targetId: string | undefined;
  let matchedWasBlocked = false;

  if (extracted.matchedItemId && state.itemsById.has(extracted.matchedItemId)) {
    if (
      isSplitBlockedForItem(
        state.splitBlocks,
        extracted.matchedItemId,
        noticeKey,
        contentHash
      )
    ) {
      matchedWasBlocked = true;
    } else {
      targetId = extracted.matchedItemId;
    }
  }

  if (
    !targetId &&
    (matchedWasBlocked ||
      hasAnySplitBlockForNotice(state.splitBlocks, noticeKey, contentHash))
  ) {
    const existingOwner = findExistingSplitOwnerItem(
      state.itemsById.values(),
      state.splitBlocks,
      noticeKey,
      contentHash,
      extracted
    );
    if (existingOwner) {
      targetId = existingOwner.id;
    }
  }

  if (!targetId && batchGroupKey) {
    const groupedId = state.batchGroupToItemId.get(batchGroupKey);
    if (
      groupedId &&
      state.itemsById.has(groupedId) &&
      !isSplitBlockedForItem(state.splitBlocks, groupedId, noticeKey, contentHash)
    ) {
      targetId = groupedId;
    }
  }

  if (targetId) {
    const existing = state.itemsById.get(targetId)!;
    const merged = mergeDuplicateIntoItem(
      existing,
      notice,
      extracted,
      nowIso,
      contentHash
    );
    state.itemsById.set(targetId, merged.item);
    state.dirtyItemIds.add(targetId);
    if (!state.createdItemIds.has(targetId)) {
      state.mergedItemIds.add(targetId);
      if (merged.updatedForNotification) {
        state.updatedItemIds.add(targetId);
      }
    }
    if (batchGroupKey) {
      state.batchGroupToItemId.set(batchGroupKey, targetId);
    }
    return { outcome: "merged", item: merged.item };
  }

  const created = buildItemFromExtraction(
    userId,
    notice,
    extracted,
    nowIso,
    contentHash
  );
  state.itemsById.set(created.id, created);
  state.dirtyItemIds.add(created.id);
  state.createdItemIds.add(created.id);
  if (batchGroupKey) {
    state.batchGroupToItemId.set(batchGroupKey, created.id);
  }
  return { outcome: "created", item: created };
}

export function createUniFlowCore(
  deps: CoreDependencies,
  config: CoreConfig = {}
): UniFlowCore {
  const demoAiLimit = config.demoAiLimit ?? DEFAULT_DEMO_AI_LIMIT;

  /** Applies one validated AI batch to a student's schedule. Shared by sync and Xem thử. */
  async function ingestExtractedBatch(input: {
    userId: string;
    notices: RawNotice[];
    aiOutput: AiBatchOutput;
    existing: ScheduleItem[];
    splitBlocks: SplitBlock[];
    now: Date;
  }): Promise<{
    createdItems: ScheduleItem[];
    updatedItems: ScheduleItem[];
    mergedItemIds: string[];
    filteredCount: number;
  }> {
    const { userId, notices, aiOutput, existing, splitBlocks, now } = input;
    const nowIso = now.toISOString();
    const createdItems: ScheduleItem[] = [];
    const updatedItems: ScheduleItem[] = [];
    const mergedItemIds: string[] = [];
    const processed: ProcessedNoticeRecord[] = [];
    let filteredCount = 0;

    const byExternalId = new Map(
      aiOutput.results.map((r) => [r.externalId, r])
    );
    const batchState = createBatchIngestionState(existing, splitBlocks);

    for (const notice of notices) {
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
        processed.push({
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
        processed.push({
          userId,
          noticeKey: key,
          source: notice.source,
          externalId: notice.externalId,
          sentAt: notice.sentAt,
          outcome: "filtered",
        });
        continue;
      }

      const contentHash = await computeNoticeContentHash(
        notice.source,
        notice.text
      );
      let createdForNotice = 0;

      for (const extracted of kept) {
        const applied = applyExtractedItemToBatch(
          batchState,
          userId,
          notice,
          extracted,
          nowIso,
          contentHash
        );
        if (applied.outcome === "created") {
          createdForNotice += 1;
        }
      }

      processed.push({
        userId,
        noticeKey: key,
        source: notice.source,
        externalId: notice.externalId,
        sentAt: notice.sentAt,
        outcome: createdForNotice > 0 ? "extracted" : "duplicate",
      });
    }

    const itemsToSave = Array.from(batchState.dirtyItemIds)
      .map((id) => batchState.itemsById.get(id))
      .filter((item): item is ScheduleItem => Boolean(item));
    if (itemsToSave.length > 0) {
      await deps.store.saveItems(userId, itemsToSave);
    }

    // Mark notices only after their items are saved, so a failed save is retried next time.
    for (const record of processed) {
      await deps.store.markNoticeProcessed(userId, record);
    }

    for (const id of batchState.createdItemIds) {
      const item = batchState.itemsById.get(id);
      if (item) createdItems.push(item);
    }
    for (const id of batchState.updatedItemIds) {
      const item = batchState.itemsById.get(id);
      if (item) updatedItems.push(item);
    }
    for (const id of batchState.mergedItemIds) {
      mergedItemIds.push(id);
    }

    return { createdItems, updatedItems, mergedItemIds, filteredCount };
  }

  /** Sends one push to every device. A push failure never fails the sync that triggered it. */
  async function sendPushToDevices(
    userId: string,
    items: ScheduleItem[]
  ): Promise<boolean> {
    if (items.length === 0) return false;
    try {
      const subscriptions = await deps.store.listPushSubscriptions(userId);
      if (subscriptions.length === 0) return false;
      const payload = buildPushPayload(items);
      const outcomes = await Promise.all(
        subscriptions.map(async (sub) => {
          try {
            const res = await deps.pushSender.send(sub, payload);
            if (!res.ok && res.gone) {
              await deps.store.deletePushSubscription(userId, sub.endpoint);
            }
            return res.ok;
          } catch {
            return false;
          }
        })
      );
      return outcomes.some(Boolean);
    } catch {
      return false;
    }
  }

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

      const [existing, splitBlocks] = await Promise.all([
        deps.store.listItems(userId),
        deps.store.listSplitBlocks(userId),
      ]);
      const existingSummaries: ExistingItemSummary[] = existing.map(
        toExistingItemSummary
      );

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

      const contentHash = await computeNoticeContentHash(
        notice.source,
        notice.text
      );
      const batchState = createBatchIngestionState(existing, splitBlocks);

      for (const extracted of kept) {
        applyExtractedItemToBatch(
          batchState,
          userId,
          notice,
          extracted,
          nowIso,
          contentHash
        );
      }

      const itemsToSave = Array.from(batchState.dirtyItemIds)
        .map((id) => batchState.itemsById.get(id))
        .filter((item): item is ScheduleItem => Boolean(item));
      if (itemsToSave.length > 0) {
        await deps.store.saveItems(userId, itemsToSave);
      }

      const createdItems = Array.from(batchState.createdItemIds)
        .map((id) => batchState.itemsById.get(id))
        .filter((item): item is ScheduleItem => Boolean(item));
      const mergedItems = Array.from(batchState.mergedItemIds)
        .map((id) => batchState.itemsById.get(id))
        .filter((item): item is ScheduleItem => Boolean(item));
      const updatedItems = Array.from(batchState.updatedItemIds)
        .map((id) => batchState.itemsById.get(id))
        .filter((item): item is ScheduleItem => Boolean(item));

      const onlyDuplicates = createdItems.length === 0 && mergedItems.length > 0;

      await deps.store.markNoticeProcessed(userId, {
        userId,
        noticeKey,
        source: notice.source,
        externalId: notice.externalId,
        sentAt: notice.sentAt,
        outcome:
          createdItems.length > 0 || updatedItems.length > 0
            ? "extracted"
            : "duplicate",
      });

      const conflictsById = computeConflicts(
        Array.from(batchState.itemsById.values())
      );
      const createdViews = sortDraftByUrgency(
        createdItems.map((item) =>
          toScheduleItemView(item, now, conflictsById.get(item.id))
        )
      );
      const mergedViews = sortDraftByUrgency(
        mergedItems.map((item) =>
          toScheduleItemView(item, now, conflictsById.get(item.id))
        )
      );
      const updatedViews = sortDraftByUrgency(
        updatedItems.map((item) =>
          toScheduleItemView(item, now, conflictsById.get(item.id))
        )
      );
      const pastSuffix =
        filteredPastCount > 0
          ? ` (đã bỏ qua ${filteredPastCount} việc đã qua)`
          : "";

      if (onlyDuplicates) {
        const allIgnored = mergedViews.every((i) => i.status === "ignored");
        const hasPendingUpdate = updatedViews.some((i) =>
          Boolean(i.pendingUpdate)
        );
        const hasCancellation = updatedViews.some(
          (i) => i.pendingUpdate?.isCancelled || i.isCancelled
        );
        const message = allIgnored
          ? `Thông báo trùng với mục đã bỏ qua nên không hiện lại trong Lịch nháp${pastSuffix}.`
          : updatedViews.length > 0
            ? hasCancellation
              ? `Đã ghi nhận báo hủy vào Lịch nháp${pastSuffix}.`
              : hasPendingUpdate
                ? `Đã tạo bản cập nhật cho ${updatedViews.length} mục lịch đã duyệt trong Lịch nháp${pastSuffix}.`
                : `Đã cập nhật trực tiếp ${updatedViews.length} mục lịch nháp${pastSuffix}.`
            : `Thông báo trùng — đã gộp trích dẫn vào ${mergedViews.length} mục lịch hiện có${pastSuffix}.`;
        return {
          status: "duplicate",
          createdItems: [],
          mergedItems: mergedViews,
          ...(updatedViews.length > 0 ? { updatedItems: updatedViews } : {}),
          filteredPastCount,
          remainingDemoAiCalls,
          message,
        };
      }

      return {
        status: "extracted",
        createdItems: createdViews,
        ...(mergedViews.length > 0 ? { mergedItems: mergedViews } : {}),
        ...(updatedViews.length > 0 ? { updatedItems: updatedViews } : {}),
        filteredPastCount,
        remainingDemoAiCalls,
        message: `Đã trích xuất ${createdViews.length} mục lịch vào Lịch nháp${pastSuffix}.`,
      };
    },

    async isSampleDataLoaded(userId: string): Promise<boolean> {
      const user = await deps.store.getUser(userId);
      if (!user) return false;
      const { notices } = buildSampleDataset(new Date(user.createdAt));
      const last = notices[notices.length - 1].notice;
      return deps.store.hasProcessedNotice(
        userId,
        makeNoticeKey(last.source, last.externalId)
      );
    },

    async loadSampleData(userId: string): Promise<LoadSampleDataResult> {
      const user = await deps.store.getUser(userId);
      if (!user?.isDemo) {
        return {
          status: "not_demo",
          noticeCount: 0,
          message: "Dữ liệu mẫu chỉ dùng trong phiên Xem thử.",
        };
      }

      // Dates are anchored to the day the session started, so a retry keeps the same story.
      const dataset = buildSampleDataset(new Date(user.createdAt));
      const notices = dataset.notices.map((entry) => entry.notice);
      const alreadyLoaded: LoadSampleDataResult = {
        status: "already_loaded",
        noticeCount: notices.length,
        message: "Dữ liệu mẫu đã có trong phiên này.",
      };
      if (await core.isSampleDataLoaded(userId)) return alreadyLoaded;

      const now = deps.clock.now();
      const nowIso = now.toISOString();
      const before = await deps.store.listItems(userId);
      const seedsToAdd = dataset.officialItems
        .filter((seed) => {
          const key = makeNoticeKey(seed.notice.source, seed.notice.externalId);
          return !before.some((item) =>
            item.citations.some((c) => c.noticeKey === key)
          );
        })
        .map(
          (seed): ScheduleItem => ({
            ...buildItemFromExtraction(
              userId,
              seed.notice,
              seed.extracted,
              nowIso
            ),
            status: "approved",
            isNew: false,
          })
        );
      if (seedsToAdd.length > 0) {
        await deps.store.saveItems(userId, seedsToAdd);
      }

      const quota = await deps.store.incrementDemoAiCalls(userId, demoAiLimit);
      const remainingDemoAiCalls = Math.max(0, demoAiLimit - quota.count);
      if (!quota.allowed) {
        return {
          status: "quota_exceeded",
          noticeCount: notices.length,
          remainingDemoAiCalls: 0,
          message: `Phiên Xem thử đã hết ${demoAiLimit} lượt gọi AI. Bạn vẫn dùng được các mục đang có, hoặc bắt đầu một phiên mới.`,
        };
      }

      let aiOutput: AiBatchOutput;
      try {
        const existingForAi = await deps.store.listItems(userId);
        aiOutput = validateAiBatchOutput(
          await deps.aiReader.extractBatch({
            notices,
            existingItems: existingForAi.map(toExistingItemSummary),
            nowIso,
          }),
          notices.map((n) => n.externalId)
        );
      } catch (err) {
        return {
          status: "ai_error",
          noticeCount: notices.length,
          remainingDemoAiCalls,
          message:
            "AI chưa đọc được bộ thông báo mẫu lúc này. Bạn có thể thử lại.",
          error: err instanceof Error ? err.message : String(err),
        };
      }

      // The page may have been reloaded while the AI was reading: let the first finisher win.
      if (await core.isSampleDataLoaded(userId)) {
        return { ...alreadyLoaded, remainingDemoAiCalls };
      }

      const [existing, splitBlocks] = await Promise.all([
        deps.store.listItems(userId),
        deps.store.listSplitBlocks(userId),
      ]);
      await ingestExtractedBatch({
        userId,
        notices,
        aiOutput,
        existing,
        splitBlocks,
        now,
      });

      return {
        status: "loaded",
        noticeCount: notices.length,
        remainingDemoAiCalls,
        message: `AI đã đọc xong ${notices.length} thông báo mẫu.`,
      };
    },

    async registerPushSubscription(
      userId: string,
      input: RegisterPushSubscriptionInput
    ): Promise<PushSubscriptionResult> {
      const user = await deps.store.getUser(userId);
      if (!user) {
        return {
          ok: false,
          code: "not_found",
          error: "Không tìm thấy tài khoản.",
        };
      }
      if (user.isDemo) {
        return {
          ok: false,
          code: "demo_not_allowed",
          error: "Xem thử không gửi push. Hãy kết nối Gmail để dùng push.",
        };
      }
      await deps.store.savePushSubscription({
        id: globalThis.crypto.randomUUID(),
        userId,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
      });
      const devices = await deps.store.listPushSubscriptions(userId);
      return { ok: true, deviceCount: devices.length };
    },

    async unregisterPushSubscription(
      userId: string,
      endpoint: string
    ): Promise<PushSubscriptionResult> {
      await deps.store.deletePushSubscription(userId, endpoint);
      const devices = await deps.store.listPushSubscriptions(userId);
      return { ok: true, deviceCount: devices.length };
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

      const now = deps.clock.now();
      const nowIso = now.toISOString();

      // Case 1: Approving a pending update / cancellation on an already-approved item
      if (item.status === "approved" && item.pendingUpdate) {
        const currentView = toScheduleItemView(item, now);
        if (!currentView.canApprove) {
          return {
            ok: false,
            code: "not_approvable",
            error:
              currentView.missingReason ??
              "Còn thiếu thông tin bắt buộc trước khi duyệt bản cập nhật.",
            missingFields: currentView.missingFields,
          };
        }

        const applied = applyPendingUpdateApproval(item, nowIso);
        await deps.store.saveItems(userId, [applied]);
        const allItems = await deps.store.listItems(userId);
        const conflictsById = computeConflicts(allItems);
        return {
          ok: true,
          item: toScheduleItemView(
            applied,
            now,
            conflictsById.get(applied.id)
          ),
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

      const approved: ScheduleItem = {
        ...item,
        status: "approved",
        isNew: false,
        draftChangeNote: undefined,
        recentlyChangedFields: undefined,
        updatedAt: nowIso,
      };

      await deps.store.saveItems(userId, [approved]);
      const allItems = await deps.store.listItems(userId);
      const conflictsById = computeConflicts(allItems);
      return {
        ok: true,
        item: toScheduleItemView(approved, now, conflictsById.get(approved.id)),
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
      const allItems = await deps.store.listItems(userId);
      const conflictsById = computeConflicts(allItems);
      return {
        ok: true,
        item: toScheduleItemView(
          updatedItem,
          now,
          conflictsById.get(updatedItem.id)
        ),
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

      const now = deps.clock.now();
      const nowIso = now.toISOString();

      // Dismissing a pending update on an approved item ("Giữ như cũ")
      if (item.status === "approved" && item.pendingUpdate) {
        const kept = applyPendingUpdateDismissal(item, nowIso);
        await deps.store.saveItems(userId, [kept]);
        const allItems = await deps.store.listItems(userId);
        const conflictsById = computeConflicts(allItems);
        return {
          ok: true,
          item: toScheduleItemView(kept, now, conflictsById.get(kept.id)),
        };
      }

      if (item.status !== "pending_review") {
        return {
          ok: false,
          code: "invalid_state",
          error: "Chỉ có thể bỏ qua mục lịch hoặc bản cập nhật đang chờ duyệt trong Lịch nháp.",
        };
      }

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
      const allItems = await deps.store.listItems(userId);
      const conflictsById = computeConflicts(allItems);
      return {
        ok: true,
        item: toScheduleItemView(restored, now, conflictsById.get(restored.id)),
      };
    },

    async splitCitation(
      userId: string,
      itemId: string,
      citationId: string
    ): Promise<SplitCitationResult> {
      const trimmedCitationId = citationId.trim();
      if (!trimmedCitationId) {
        return {
          ok: false,
          code: "validation_error",
          error: "Thiếu mã trích dẫn cần tách.",
        };
      }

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
      const splitResult = splitCitationFromItem(item, trimmedCitationId, nowIso);
      if (!splitResult.ok) {
        return splitResult;
      }

      await deps.store.saveItems(userId, [
        splitResult.originalItem,
        splitResult.newItem,
      ]);
      for (const block of splitResult.blocksToAdd) {
        await deps.store.addSplitBlock(block);
      }

      const allItems = await deps.store.listItems(userId);
      const conflictsById = computeConflicts(allItems);
      return {
        ok: true,
        originalItem: toScheduleItemView(
          splitResult.originalItem,
          now,
          conflictsById.get(splitResult.originalItem.id)
        ),
        newItem: toScheduleItemView(
          splitResult.newItem,
          now,
          conflictsById.get(splitResult.newItem.id)
        ),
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
        const allItems = await deps.store.listItems(userId);
        const conflictsById = computeConflicts(allItems);
        return {
          ok: true,
          item: toScheduleItemView(item, now, conflictsById.get(item.id)),
        };
      }

      const seen: ScheduleItem = {
        ...item,
        isNew: false,
        updatedAt: now.toISOString(),
      };
      await deps.store.saveItems(userId, [seen]);
      const allItems = await deps.store.listItems(userId);
      const conflictsById = computeConflicts(allItems);
      return {
        ok: true,
        item: toScheduleItemView(seen, now, conflictsById.get(seen.id)),
      };
    },

    async listFilteredNotices(userId: string): Promise<FilteredNoticeRecord[]> {
      return deps.store.listFilteredNotices(userId);
    },

    async getFilteredNoticesView(userId: string): Promise<FilteredNoticesView> {
      const [records, connections] = await Promise.all([
        deps.store.listFilteredNotices(userId),
        deps.store.getConnections(userId),
      ]);

      const gmailConn = connections.find((c) => c.source === "gmail");
      let gmailStatus: FilteredNoticesView["gmailStatus"] =
        !gmailConn || gmailConn.status === "disconnected"
          ? "disconnected"
          : gmailConn.status === "expired"
            ? "expired"
            : "connected";

      const gmailExternalIds = Array.from(
        new Set(
          records.filter((r) => r.source === "gmail").map((r) => r.externalId)
        )
      );

      let liveSubjects: Record<string, { subject?: string; webUrl?: string }> =
        {};
      let liveSubjectsStatus: LiveSubjectsStatus = "not_applicable";
      let liveSubjectsError: string | undefined;

      if (gmailExternalIds.length > 0) {
        if (gmailStatus === "disconnected") {
          liveSubjectsStatus = "disconnected";
        } else if (gmailStatus === "expired") {
          liveSubjectsStatus = "expired";
        } else if (gmailConn) {
          try {
            liveSubjects = await deps.noticeSource.fetchLiveSubjects(
              gmailConn,
              gmailExternalIds
            );
            liveSubjectsStatus = "loaded";
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            liveSubjectsError = message;
            if (isConnectionExpiredError(err)) {
              gmailStatus = "expired";
              liveSubjectsStatus = "expired";
              await deps.store.upsertConnection({
                ...gmailConn,
                status: "expired",
                lastSyncError: message,
              });
            } else {
              liveSubjectsStatus = "unavailable";
            }
          }
        }
      }

      const items: FilteredNoticeViewItem[] = records.map((record) => {
        const isGmail = record.source === "gmail";
        const live = isGmail ? liveSubjects[record.externalId] : undefined;
        return {
          id: record.id,
          noticeKey: record.noticeKey,
          source: record.source,
          viaQuickPaste: !isGmail,
          sentAt: record.sentAt,
          reason: record.reason,
          reasonLabel: FILTERED_REASON_LABELS[record.reason],
          ...(isGmail && live?.subject ? { liveSubject: live.subject } : {}),
          ...(isGmail && (live?.webUrl ?? record.webUrl)
            ? { webUrl: live?.webUrl ?? record.webUrl }
            : {}),
        };
      });

      return {
        userId,
        items,
        gmailStatus,
        liveSubjectsStatus,
        ...(liveSubjectsError ? { liveSubjectsError } : {}),
      };
    },

    async disconnectSource(
      userId: string,
      source: SourcePlatform
    ): Promise<DisconnectSourceResult> {
      const connections = await deps.store.getConnections(userId);
      const connection = connections.find((c) => c.source === source);

      if (!connection) {
        return {
          ok: true,
          source,
          disconnected: false,
          revokedAtProvider: false,
        };
      }

      const hasToken = Boolean(
        connection.encryptedRefreshToken || connection.encryptedAccessToken
      );

      if (hasToken) {
        try {
          await deps.noticeSource.revokeAccess(connection);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return {
            ok: false,
            source,
            disconnected: false,
            revokedAtProvider: false,
            error: `Không thể thu hồi quyền truy cập ở nhà cung cấp: ${message}`,
          };
        }
      }

      await deps.store.deleteConnection(userId, source);

      return {
        ok: true,
        source,
        disconnected: true,
        revokedAtProvider: hasToken,
      };
    },

    async getSourcesView(userId: string): Promise<SourcesView> {
      const [connections, filtered] = await Promise.all([
        deps.store.getConnections(userId),
        deps.store.listFilteredNotices(userId),
      ]);

      const gmailConn = connections.find((c) => c.source === "gmail");
      const gmailStatus: SourcesView["gmail"]["status"] =
        !gmailConn || gmailConn.status === "disconnected"
          ? "disconnected"
          : gmailConn.status === "expired"
            ? "expired"
            : "connected";

      const gmail: SourcesView["gmail"] =
        gmailStatus === "disconnected"
          ? { source: "gmail", status: "disconnected" }
          : {
              source: "gmail",
              status: gmailStatus,
              accountEmail: gmailConn?.accountEmail,
              ...(gmailConn?.lastSyncedAt
                ? { lastSyncedAt: gmailConn.lastSyncedAt }
                : {}),
              ...(gmailConn?.lastSyncError
                ? { lastSyncError: gmailConn.lastSyncError }
                : {}),
            };

      const sources: SourceEntryView[] = [
        {
          source: "gmail",
          label: "Gmail",
          connectable: true,
          status: gmail.status,
          ...(gmail.accountEmail ? { accountEmail: gmail.accountEmail } : {}),
          ...(gmail.lastSyncedAt ? { lastSyncedAt: gmail.lastSyncedAt } : {}),
          ...(gmail.lastSyncError
            ? { lastSyncError: gmail.lastSyncError }
            : {}),
        },
        {
          source: "outlook",
          label: "Outlook",
          connectable: false,
          status: "unsupported",
          quickPasteHref: "/dan-nhanh",
        },
        {
          source: "teams",
          label: "Teams",
          connectable: false,
          status: "unsupported",
          quickPasteHref: "/dan-nhanh",
        },
      ];

      return {
        userId,
        gmail,
        sources,
        filteredCount: filtered.length,
      };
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

      const conflictsById = computeConflicts(items);
      const views = items.map((item) =>
        toScheduleItemView(item, now, conflictsById.get(item.id))
      );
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
        const updatedItems: ScheduleItem[] = [];
        const mergedItemIds: string[] = [];
        let filteredCount = 0;

        if (unseenNotices.length > 0) {
          const [existing, splitBlocks] = await Promise.all([
            deps.store.listItems(userId),
            deps.store.listSplitBlocks(userId),
          ]);
          const existingSummaries: ExistingItemSummary[] = existing.map(
        toExistingItemSummary
      );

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

          const ingested = await ingestExtractedBatch({
            userId,
            notices: unseenNotices,
            aiOutput,
            existing,
            splitBlocks,
            now,
          });
          createdItems.push(...ingested.createdItems);
          updatedItems.push(...ingested.updatedItems);
          mergedItemIds.push(...ingested.mergedItemIds);
          filteredCount += ingested.filteredCount;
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

        const pushSent = await sendPushToDevices(userId, [
          ...createdItems,
          ...updatedItems,
        ]);

        return {
          connectionId: connection.id,
          source,
          status: "synced",
          fetchedCount: notices.length,
          createdItemIds: createdItems.map((i) => i.id),
          ...(mergedItemIds.length > 0 ? { mergedItemIds } : {}),
          ...(updatedItems.length > 0
            ? { updatedItemIds: updatedItems.map((i) => i.id) }
            : {}),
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
