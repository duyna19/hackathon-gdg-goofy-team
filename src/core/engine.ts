import type { CoreDependencies } from "./ports";
import {
  formatVietnamDayMonth,
  getVietnamDateString,
  getVietnamWeekRange,
  isSchedulePast,
} from "./time";
import type {
  AiExtractedItem,
  Citation,
  ExistingItemSummary,
  HealthStatus,
  PublicConnectionSummary,
  PushPayload,
  RawNotice,
  ReviewReason,
  ScheduleItem,
  ScheduleItemView,
  ScheduleView,
  SourcePlatform,
  SyncConnectionResult,
  WeekSummary,
} from "./types";

const SYNC_LOCK_TTL_MS = 60_000;
const INITIAL_FETCH_LIMIT = 50;
const INCREMENTAL_FETCH_LIMIT = 50;

export interface UniFlowCore {
  checkHealth(): Promise<HealthStatus>;
  getScheduleView(userId: string): Promise<ScheduleView>;
  syncConnection(
    userId: string,
    source: SourcePlatform
  ): Promise<SyncConnectionResult>;
}

function makeNoticeKey(source: SourcePlatform, externalId: string): string {
  return `${source}:${externalId}`;
}

function toScheduleItemView(item: ScheduleItem): ScheduleItemView {
  const effectiveDate = item.pendingUpdate?.date ?? item.date;
  const effectiveStart = item.pendingUpdate?.startTime ?? item.startTime;
  const isCancelUpdate = item.pendingUpdate?.isCancelled === true;

  const missingFields: Array<"date" | "startTime"> = [];
  if (!isCancelUpdate) {
    if (!effectiveDate) missingFields.push("date");
    if (item.kind === "event" && !effectiveStart) {
      missingFields.push("startTime");
    }
  }

  const canApprove = isCancelUpdate || missingFields.length === 0;
  const needsReview =
    item.reviewReasons.length > 0 ||
    missingFields.length > 0 ||
    item.isRecurring;

  return {
    ...item,
    canApprove,
    missingFields,
    needsReview,
    conflicts: [],
  };
}

function computeWeekSummary(items: ScheduleItem[], now: Date): WeekSummary {
  const { weekStart, weekEnd } = getVietnamWeekRange(now);
  let pastCount = 0;
  let officialCount = 0;
  let pendingCount = 0;
  let cancelledCount = 0;

  for (const item of items) {
    if (item.status === "ignored") continue;
    const effectiveDate = item.pendingUpdate?.date ?? item.date;
    if (
      !effectiveDate ||
      effectiveDate < weekStart ||
      effectiveDate > weekEnd
    ) {
      continue;
    }

    if (item.status === "pending_review") {
      pendingCount += 1;
      continue;
    }

    if (item.isCancelled) {
      cancelledCount += 1;
    } else if (isSchedulePast(item, now)) {
      pastCount += 1;
    } else {
      officialCount += 1;
    }

    if (item.pendingUpdate) {
      pendingCount += 1;
    }
  }

  return {
    weekStart,
    weekEnd,
    pastCount,
    officialCount,
    pendingCount,
    cancelledCount,
  };
}

function buildReviewReasons(
  extracted: AiExtractedItem,
  quoteVerified: boolean
): ReviewReason[] {
  const reasons: ReviewReason[] = [];
  if (!extracted.date) reasons.push("missing_date");
  if (extracted.kind === "event") {
    if (!extracted.startTime) reasons.push("missing_start_time");
    if (!extracted.endTime) reasons.push("missing_end_time");
    if (!extracted.location) reasons.push("missing_location");
  }
  if (!quoteVerified) reasons.push("quote_unverified");
  if (extracted.isRecurring) reasons.push("recurring_next_only");
  return reasons;
}

function buildItemFromExtraction(
  userId: string,
  notice: RawNotice,
  extracted: AiExtractedItem,
  nowIso: string
): ScheduleItem {
  const trimmedQuote = extracted.quote?.trim();
  const quoteVerified = Boolean(
    trimmedQuote && notice.text.includes(trimmedQuote)
  );
  const noticeKey = makeNoticeKey(notice.source, notice.externalId);
  const priority = extracted.priority ?? "medium";

  const citation: Citation = {
    noticeKey,
    source: notice.source,
    externalId: notice.externalId,
    viaQuickPaste: Boolean(notice.viaQuickPaste),
    sender: notice.sender,
    sentAt: notice.sentAt,
    ...(quoteVerified && trimmedQuote ? { quote: trimmedQuote } : {}),
    webUrl: notice.webUrl,
    extractedSnapshot: {
      kind: extracted.kind,
      title: extracted.title,
      course: extracted.course,
      date: extracted.date,
      startTime: extracted.startTime,
      endTime: extracted.endTime,
      location: extracted.location,
      priority,
      isRecurring: Boolean(extracted.isRecurring),
      isCancelled: Boolean(extracted.isCancelled),
    },
  };

  const fieldTimestamps: ScheduleItem["fieldTimestamps"] = {};
  if (extracted.date) {
    fieldTimestamps.date = { at: notice.sentAt, by: "notice" };
  }
  if (extracted.startTime) {
    fieldTimestamps.startTime = { at: notice.sentAt, by: "notice" };
  }
  if (extracted.endTime) {
    fieldTimestamps.endTime = { at: notice.sentAt, by: "notice" };
  }
  if (extracted.location) {
    fieldTimestamps.location = { at: notice.sentAt, by: "notice" };
  }
  if (extracted.isCancelled) {
    fieldTimestamps.isCancelled = { at: notice.sentAt, by: "notice" };
  }

  return {
    id: globalThis.crypto.randomUUID(),
    userId,
    kind: extracted.kind,
    status: "pending_review",
    title: extracted.title,
    course: extracted.course,
    date: extracted.date,
    startTime: extracted.startTime,
    endTime: extracted.endTime,
    location: extracted.location,
    priority,
    isCancelled: Boolean(extracted.isCancelled),
    isRecurring: Boolean(extracted.isRecurring),
    isNew: true,
    reviewReasons: buildReviewReasons(extracted, quoteVerified),
    citations: [citation],
    fieldTimestamps,
    dismissedUpdates: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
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

export function createUniFlowCore(deps: CoreDependencies): UniFlowCore {
  return {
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

    async getScheduleView(userId: string): Promise<ScheduleView> {
      const now = deps.clock.now();
      const [items, filtered, connections] = await Promise.all([
        deps.store.listItems(userId),
        deps.store.listFilteredNotices(userId),
        deps.store.getConnections(userId),
      ]);

      const views = items.map(toScheduleItemView);
      const draftItems = views.filter(
        (i) => i.status === "pending_review" || Boolean(i.pendingUpdate)
      );
      const officialItems = views.filter((i) => i.status === "approved");
      const ignoredItems = views.filter((i) => i.status === "ignored");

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
        weekSummary: computeWeekSummary(items, now),
      };
    },

    async syncConnection(
      userId: string,
      source: SourcePlatform
    ): Promise<SyncConnectionResult> {
      const now = deps.clock.now();
      const nowIso = now.toISOString();

      const connections = await deps.store.getConnections(userId);
      const connection = connections.find(
        (c) => c.source === source && c.status === "active"
      );
      if (!connection) {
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
        for (const notice of notices) {
          const key = makeNoticeKey(notice.source, notice.externalId);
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

          const aiOutput = await deps.aiReader.extractBatch({
            notices: unseenNotices,
            existingItems: existingSummaries,
            nowIso,
          });

          const byExternalId = new Map(
            aiOutput.results.map((r) => [r.externalId, r])
          );

          for (const notice of unseenNotices) {
            const key = makeNoticeKey(notice.source, notice.externalId);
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

            for (const extracted of result.items) {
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

        await deps.store.upsertConnection({
          ...connection,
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
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await deps.store.upsertConnection({
          ...connection,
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
          error: message,
        };
      } finally {
        await deps.store.releaseSyncLock(connection.id);
      }
    },
  };
}
