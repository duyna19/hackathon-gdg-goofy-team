import { z } from "zod";
import { isSchedulePast } from "./time";
import type {
  AiBatchOutput,
  AiExtractedItem,
  Citation,
  RawNotice,
  ReviewReason,
  ScheduleItem,
  ScheduleItemView,
  SourcePlatform,
} from "./types";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^(\d{2}):(\d{2})$/;

export function isValidCalendarDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export function isValidTimeHHmm(value: string): boolean {
  const match = TIME_PATTERN.exec(value);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

const optionalTrimmedString = z
  .string()
  .nullable()
  .optional()
  .transform((val) => {
    if (typeof val !== "string") return undefined;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  });

const optionalDateSchema = optionalTrimmedString.refine(
  (val) => val === undefined || isValidCalendarDate(val),
  { message: "Ngày không hợp lệ theo lịch dương (YYYY-MM-DD)." }
);

const optionalTimeSchema = optionalTrimmedString.refine(
  (val) => val === undefined || isValidTimeHHmm(val),
  { message: "Giờ không hợp lệ (HH:mm)." }
);

const aiExtractedItemSchema = z
  .object({
    kind: z.enum(["event", "deadline"]),
    title: z.string().trim().min(1, "Thiếu tiêu đề mục lịch."),
    course: optionalTrimmedString,
    date: optionalDateSchema,
    startTime: optionalTimeSchema,
    endTime: optionalTimeSchema,
    location: optionalTrimmedString,
    priority: z
      .enum(["high", "medium", "low"])
      .nullable()
      .optional()
      .transform((val) => val ?? undefined),
    quote: optionalTrimmedString,
    isCancelled: z
      .boolean()
      .nullable()
      .optional()
      .transform((val) => (val === null ? undefined : val)),
    isRecurring: z
      .boolean()
      .nullable()
      .optional()
      .transform((val) => (val === null ? undefined : val)),
    matchedItemId: optionalTrimmedString,
    batchGroupKey: optionalTrimmedString,
  })
  .superRefine((item, ctx) => {
    if (item.endTime && !item.startTime) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "Có giờ kết thúc nhưng thiếu giờ bắt đầu.",
      });
    }
    if (item.startTime && item.endTime && item.endTime <= item.startTime) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "Giờ kết thúc phải sau giờ bắt đầu.",
      });
    }
  })
  .transform((item): AiExtractedItem => ({
    kind: item.kind,
    title: item.title,
    course: item.course,
    date: item.date,
    startTime: item.startTime,
    endTime: item.kind === "deadline" ? undefined : item.endTime,
    location: item.location,
    priority: item.priority,
    quote: item.quote,
    isCancelled: item.isCancelled,
    isRecurring: item.isRecurring,
    matchedItemId: item.matchedItemId,
    batchGroupKey: item.batchGroupKey,
  }));

const aiNoticeExtractionSchema = z.object({
  externalId: z.string().trim().min(1),
  hasSchedule: z.boolean(),
  items: z.array(aiExtractedItemSchema),
});

const aiBatchOutputSchema = z.object({
  results: z.array(aiNoticeExtractionSchema),
});

export function validateAiBatchOutput(
  raw: unknown,
  expectedExternalIds: string[]
): AiBatchOutput {
  const parsed = aiBatchOutputSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new Error(
      `Kết quả AI sai định dạng: ${firstIssue?.message ?? "schema không hợp lệ"}`
    );
  }

  const returnedIds = new Set(parsed.data.results.map((r) => r.externalId));
  for (const id of expectedExternalIds) {
    if (!returnedIds.has(id)) {
      throw new Error(`Kết quả AI thiếu thông báo mã ${id}.`);
    }
  }

  return parsed.data;
}

export function makeNoticeKey(
  source: SourcePlatform,
  externalId: string
): string {
  return `${source}:${externalId}`;
}

export function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeTitleKey(title: string): string {
  return normalizeWhitespace(title).toLowerCase();
}

function extractionSortKey(item: AiExtractedItem): string {
  if (!item.date) return "9999-99-99T99:99";
  return `${item.date}T${item.startTime ?? "00:00"}`;
}

/**
 * Filters out past items (in Vietnam time) and collapses multiple occurrences
 * of the same recurring item within one notice to only the nearest upcoming one.
 */
export function filterAndNormalizeExtractedItems(
  items: AiExtractedItem[],
  now: Date
): { kept: AiExtractedItem[]; filteredPastCount: number } {
  const futureItems: AiExtractedItem[] = [];
  let filteredPastCount = 0;

  for (const item of items) {
    if (isSchedulePast(item, now)) {
      filteredPastCount += 1;
      continue;
    }
    futureItems.push(item);
  }

  // Collapse recurring duplicates in the same notice to only the nearest upcoming occurrence
  const recurringByKey = new Map<string, AiExtractedItem>();
  const nonRecurring: AiExtractedItem[] = [];

  for (const item of futureItems) {
    if (!item.isRecurring) {
      nonRecurring.push(item);
      continue;
    }
    const key = `${item.kind}:${normalizeTitleKey(item.title)}`;
    const existing = recurringByKey.get(key);
    if (
      !existing ||
      extractionSortKey(item).localeCompare(extractionSortKey(existing)) < 0
    ) {
      recurringByKey.set(key, item);
    }
  }

  return {
    kept: [...nonRecurring, ...recurringByKey.values()],
    filteredPastCount,
  };
}

export function verifyVerbatimQuote(
  noticeText: string,
  candidateQuote?: string
): { verified: boolean; quote?: string } {
  const trimmed = candidateQuote?.trim();
  if (!trimmed) {
    return { verified: false };
  }
  if (noticeText.includes(trimmed)) {
    return { verified: true, quote: trimmed };
  }
  const normalizedText = normalizeWhitespace(noticeText);
  const normalizedQuote = normalizeWhitespace(trimmed);
  if (normalizedQuote.length > 0 && normalizedText.includes(normalizedQuote)) {
    return { verified: true, quote: normalizedQuote };
  }
  return { verified: false };
}

export function buildReviewReasons(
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

export function buildItemFromExtraction(
  userId: string,
  notice: RawNotice,
  extracted: AiExtractedItem,
  nowIso: string
): ScheduleItem {
  const { verified: quoteVerified, quote: verifiedQuote } = verifyVerbatimQuote(
    notice.text,
    extracted.quote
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
    ...(quoteVerified && verifiedQuote ? { quote: verifiedQuote } : {}),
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

export function toScheduleItemView(item: ScheduleItem): ScheduleItemView {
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

function makeDateTimeKey(date?: string, startTime?: string): string | null {
  if (!date) return null;
  return `${date}T${startTime ?? "00:00"}`;
}

/**
 * Urgency sort key:
 * - Undated items sort first ("") so "Chưa có ngày" group is at the top.
 * - Dated items sort ascending by YYYY-MM-DDTHH:mm (date-only uses "00:00").
 * - Pending updates use the earlier of the approved time and updated time.
 */
export function getDraftUrgencyKey(item: ScheduleItem): string {
  if (item.pendingUpdate) {
    const oldKey = makeDateTimeKey(item.date, item.startTime);
    const newKey = makeDateTimeKey(
      item.pendingUpdate.date ?? item.date,
      item.pendingUpdate.startTime ?? item.startTime
    );
    if (!oldKey && !newKey) return "";
    if (!oldKey) return newKey!;
    if (!newKey) return oldKey;
    return oldKey.localeCompare(newKey) <= 0 ? oldKey : newKey;
  }

  return makeDateTimeKey(item.date, item.startTime) ?? "";
}

export function sortDraftByUrgency<T extends ScheduleItem>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const keyA = getDraftUrgencyKey(a);
    const keyB = getDraftUrgencyKey(b);
    if (keyA !== keyB) {
      return keyA.localeCompare(keyB);
    }
    const titleCmp = a.title.localeCompare(b.title, "vi");
    if (titleCmp !== 0) return titleCmp;
    return a.id.localeCompare(b.id);
  });
}
