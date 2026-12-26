import { z } from "zod";
import {
  formatVietnamDayMonth,
  isSchedulePast,
  parseTimeToMinutes,
} from "./time";
import type {
  AiBatchOutput,
  AiExtractedItem,
  Citation,
  ConflictRef,
  DismissedUpdateSignature,
  EditableScheduleField,
  EditScheduleItemPatch,
  FieldTimestamp,
  ItemActionErrorCode,
  PendingUpdate,
  RawNotice,
  ReviewReason,
  ScheduleItem,
  ScheduleItemView,
  ScheduleKind,
  SourcePlatform,
  SplitBlock,
  TrackableField,
  WeekSummary,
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

export async function computeNoticeContentHash(
  source: SourcePlatform,
  text: string
): Promise<string> {
  const normalized = `${source}|${normalizeWhitespace(text)}`;
  const bytes = new TextEncoder().encode(normalized);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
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

export function buildCitationFromNotice(
  notice: RawNotice,
  extracted: AiExtractedItem,
  contentHash?: string
): { citation: Citation; quoteVerified: boolean } {
  const { verified: quoteVerified, quote: verifiedQuote } = verifyVerbatimQuote(
    notice.text,
    extracted.quote
  );
  const noticeKey = makeNoticeKey(notice.source, notice.externalId);
  const priority = extracted.priority ?? "medium";

  const citation: Citation = {
    id: globalThis.crypto.randomUUID(),
    noticeKey,
    source: notice.source,
    externalId: notice.externalId,
    viaQuickPaste: Boolean(notice.viaQuickPaste),
    sender: notice.sender,
    sentAt: notice.sentAt,
    ...(quoteVerified && verifiedQuote ? { quote: verifiedQuote } : {}),
    webUrl: notice.webUrl,
    ...(contentHash ? { contentHash } : {}),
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
      quoteVerified,
    },
  };

  return { citation, quoteVerified };
}

export function buildItemFromExtraction(
  userId: string,
  notice: RawNotice,
  extracted: AiExtractedItem,
  nowIso: string,
  contentHash?: string
): ScheduleItem {
  const { citation, quoteVerified } = buildCitationFromNotice(
    notice,
    extracted,
    contentHash
  );
  const priority = extracted.priority ?? "medium";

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

/**
 * Compares schedule-relevant fields between an existing item and a newly extracted item.
 * Title and course wording differences are intentionally ignored (Ticket #11).
 * Only fields already populated on `existing` that differ from `extracted` count as changes
 * (missing fields on `existing` are completions, not changes).
 * Kept modular so Ticket #12 can extend change/cancellation handling cleanly.
 */
export function compareIsoTimestamps(a: string, b: string): number {
  const msA = Date.parse(a);
  const msB = Date.parse(b);
  if (!Number.isNaN(msA) && !Number.isNaN(msB)) {
    if (msA < msB) return -1;
    if (msA > msB) return 1;
    return 0;
  }
  return a.localeCompare(b);
}

const TRACKABLE_FIELD_ORDER: readonly TrackableField[] = [
  "date",
  "startTime",
  "endTime",
  "location",
  "isCancelled",
];

function locationsEqual(a?: string, b?: string): boolean {
  if (a === undefined && b === undefined) return true;
  if (a === undefined || b === undefined) return false;
  return (
    normalizeWhitespace(a).toLowerCase() ===
    normalizeWhitespace(b).toLowerCase()
  );
}

export function buildDraftChangeNote(
  changedFields: TrackableField[],
  isCancelled?: boolean
): string | undefined {
  if (changedFields.length === 0) return undefined;
  if (changedFields.includes("isCancelled") && isCancelled) {
    return "Báo hủy";
  }

  const hasDate = changedFields.includes("date");
  const hasTime =
    changedFields.includes("startTime") || changedFields.includes("endTime");
  const hasLocation = changedFields.includes("location");

  if ((hasDate || hasTime) && hasLocation) {
    return hasDate && !hasTime
      ? "Đã đổi ngày và địa điểm"
      : "Đã đổi giờ và địa điểm";
  }
  if (hasDate && hasTime) {
    return "Đã đổi ngày, giờ";
  }
  if (hasTime) {
    return "Đã đổi giờ";
  }
  if (hasDate) {
    return "Đã đổi ngày";
  }
  if (hasLocation) {
    return "Đã đổi địa điểm";
  }
  return undefined;
}

function inferChangedFieldsFromNote(
  note?: string,
  isCancelled?: boolean
): TrackableField[] {
  if (!note) return [];
  if (note === "Báo hủy" || isCancelled) return ["isCancelled"];
  const fields: TrackableField[] = [];
  if (note.includes("ngày")) fields.push("date");
  if (note.includes("giờ")) fields.push("startTime");
  if (note.includes("địa điểm")) fields.push("location");
  return fields;
}

export function detectScheduleFieldChanges(
  existing: ScheduleItem,
  extracted: AiExtractedItem
): TrackableField[] {
  const changed: TrackableField[] = [];

  if (existing.date && extracted.date && existing.date !== extracted.date) {
    changed.push("date");
  }
  if (
    existing.startTime &&
    extracted.startTime &&
    existing.startTime !== extracted.startTime
  ) {
    changed.push("startTime");
  }
  if (
    existing.kind === "event" &&
    existing.endTime &&
    extracted.endTime &&
    existing.endTime !== extracted.endTime
  ) {
    changed.push("endTime");
  }
  if (
    existing.location &&
    extracted.location &&
    !locationsEqual(existing.location, extracted.location)
  ) {
    changed.push("location");
  }
  if (
    extracted.isCancelled !== undefined &&
    extracted.isCancelled !== existing.isCancelled
  ) {
    changed.push("isCancelled");
  }

  return changed;
}

export function hasDuplicateCitation(
  citations: Citation[],
  candidate: Citation
): boolean {
  return citations.some((existing) => {
    if (existing.noticeKey === candidate.noticeKey) {
      return true;
    }
    if (
      existing.contentHash &&
      candidate.contentHash &&
      existing.source === candidate.source &&
      existing.contentHash === candidate.contentHash &&
      (existing.quote ?? "") === (candidate.quote ?? "")
    ) {
      return true;
    }
    return false;
  });
}

export type FillableDuplicateField =
  | "course"
  | "date"
  | "startTime"
  | "endTime"
  | "location";

export interface MergeDuplicateResult {
  item: ScheduleItem;
  citationAdded: boolean;
  filledFields: FillableDuplicateField[];
  changedFields: TrackableField[];
  updatedForNotification: boolean;
}

function buildDismissedSignature(
  pending: Pick<
    PendingUpdate,
    "date" | "startTime" | "endTime" | "location" | "isCancelled"
  >
): DismissedUpdateSignature {
  return {
    ...(pending.date !== undefined ? { date: pending.date } : {}),
    ...(pending.startTime !== undefined ? { startTime: pending.startTime } : {}),
    ...(pending.endTime !== undefined ? { endTime: pending.endTime } : {}),
    ...(pending.location !== undefined
      ? { location: normalizeWhitespace(pending.location) }
      : {}),
    ...(pending.isCancelled !== undefined
      ? { isCancelled: pending.isCancelled }
      : {}),
  };
}

function updateSignaturesEqual(
  a: DismissedUpdateSignature,
  b: DismissedUpdateSignature
): boolean {
  return (
    a.date === b.date &&
    a.startTime === b.startTime &&
    a.endTime === b.endTime &&
    locationsEqual(a.location, b.location) &&
    a.isCancelled === b.isCancelled
  );
}

function isDismissedUpdate(
  dismissed: DismissedUpdateSignature[],
  candidate: DismissedUpdateSignature
): boolean {
  return dismissed.some((sig) => updateSignaturesEqual(sig, candidate));
}

function computeApprovedPendingUpdate(
  existing: ScheduleItem,
  notice: RawNotice,
  extracted: AiExtractedItem,
  nowIso: string
): {
  nextPendingUpdate: PendingUpdate | undefined;
  nextFieldTimestamps: ScheduleItem["fieldTimestamps"];
  changedFields: TrackableField[];
  updatedForNotification: boolean;
  retracted: boolean;
} {
  const prevPending = existing.pendingUpdate;
  const nextOfficialTimestamps = { ...existing.fieldTimestamps };
  const noticeKey = makeNoticeKey(notice.source, notice.externalId);

  // Start from current effective candidate state (official overlaid with existing pendingUpdate)
  const effective: {
    date?: string;
    startTime?: string;
    endTime?: string;
    location?: string;
    isCancelled: boolean;
  } = {
    date: prevPending?.date ?? existing.date,
    startTime: prevPending?.startTime ?? existing.startTime,
    endTime: prevPending?.endTime ?? existing.endTime,
    location: prevPending?.location ?? existing.location,
    isCancelled:
      prevPending?.isCancelled !== undefined
        ? prevPending.isCancelled
        : existing.isCancelled,
  };

  const effectiveTs: Partial<Record<TrackableField, FieldTimestamp>> = {};
  for (const field of TRACKABLE_FIELD_ORDER) {
    const ts =
      prevPending?.fieldTimestamps?.[field] ?? existing.fieldTimestamps[field];
    if (ts) {
      effectiveTs[field] = ts;
    }
  }

  // Per-field timestamp resolution: later-sent notice wins per field; unmentioned fields stay unchanged
  const applyField = <K extends TrackableField>(
    field: K,
    incomingValue: (typeof effective)[K] | undefined
  ) => {
    if (incomingValue === undefined) return;
    if (field === "endTime" && existing.kind === "deadline") return;
    const currentTs = effectiveTs[field];
    if (currentTs && compareIsoTimestamps(notice.sentAt, currentTs.at) <= 0) {
      return;
    }
    effective[field] = incomingValue;
    effectiveTs[field] = { at: notice.sentAt, by: "notice" };
  };

  applyField("date", extracted.date);
  applyField("startTime", extracted.startTime);
  applyField("endTime", extracted.endTime);
  applyField("location", extracted.location);
  if (extracted.isCancelled !== undefined) {
    applyField("isCancelled", extracted.isCancelled);
  }

  // Diff effective state against official fields
  const proposed: Partial<
    Pick<
      PendingUpdate,
      "date" | "startTime" | "endTime" | "location" | "isCancelled"
    >
  > = {};
  const proposedTimestamps: Partial<Record<TrackableField, FieldTimestamp>> = {};
  const diffFields: TrackableField[] = [];

  if (effective.date !== existing.date && effective.date !== undefined) {
    proposed.date = effective.date;
    diffFields.push("date");
    if (effectiveTs.date) proposedTimestamps.date = effectiveTs.date;
  } else if (
    effectiveTs.date &&
    (!nextOfficialTimestamps.date ||
      compareIsoTimestamps(effectiveTs.date.at, nextOfficialTimestamps.date.at) > 0)
  ) {
    nextOfficialTimestamps.date = effectiveTs.date;
  }

  if (
    effective.startTime !== existing.startTime &&
    effective.startTime !== undefined
  ) {
    proposed.startTime = effective.startTime;
    diffFields.push("startTime");
    if (effectiveTs.startTime) {
      proposedTimestamps.startTime = effectiveTs.startTime;
    }
  } else if (
    effectiveTs.startTime &&
    (!nextOfficialTimestamps.startTime ||
      compareIsoTimestamps(
        effectiveTs.startTime.at,
        nextOfficialTimestamps.startTime.at
      ) > 0)
  ) {
    nextOfficialTimestamps.startTime = effectiveTs.startTime;
  }

  if (
    existing.kind === "event" &&
    effective.endTime !== existing.endTime &&
    effective.endTime !== undefined &&
    (!effective.startTime || effective.endTime > effective.startTime)
  ) {
    proposed.endTime = effective.endTime;
    diffFields.push("endTime");
    if (effectiveTs.endTime) {
      proposedTimestamps.endTime = effectiveTs.endTime;
    }
  } else if (
    effectiveTs.endTime &&
    (!nextOfficialTimestamps.endTime ||
      compareIsoTimestamps(
        effectiveTs.endTime.at,
        nextOfficialTimestamps.endTime.at
      ) > 0)
  ) {
    nextOfficialTimestamps.endTime = effectiveTs.endTime;
  }

  if (
    effective.location !== undefined &&
    !locationsEqual(effective.location, existing.location)
  ) {
    proposed.location = effective.location;
    diffFields.push("location");
    if (effectiveTs.location) {
      proposedTimestamps.location = effectiveTs.location;
    }
  } else if (
    effectiveTs.location &&
    (!nextOfficialTimestamps.location ||
      compareIsoTimestamps(
        effectiveTs.location.at,
        nextOfficialTimestamps.location.at
      ) > 0)
  ) {
    nextOfficialTimestamps.location = effectiveTs.location;
  }

  if (effective.isCancelled !== existing.isCancelled) {
    proposed.isCancelled = effective.isCancelled;
    diffFields.push("isCancelled");
    if (effectiveTs.isCancelled) {
      proposedTimestamps.isCancelled = effectiveTs.isCancelled;
    }
  } else if (
    effectiveTs.isCancelled &&
    (!nextOfficialTimestamps.isCancelled ||
      compareIsoTimestamps(
        effectiveTs.isCancelled.at,
        nextOfficialTimestamps.isCancelled.at
      ) > 0)
  ) {
    nextOfficialTimestamps.isCancelled = effectiveTs.isCancelled;
  }

  // Self-retraction: if effective values now match official schedule, retract pendingUpdate!
  if (diffFields.length === 0) {
    return {
      nextPendingUpdate: undefined,
      nextFieldTimestamps: nextOfficialTimestamps,
      changedFields: [],
      updatedForNotification: false,
      retracted: Boolean(prevPending),
    };
  }

  const candidateSig = buildDismissedSignature(proposed);
  if (isDismissedUpdate(existing.dismissedUpdates, candidateSig)) {
    return {
      nextPendingUpdate: prevPending,
      nextFieldTimestamps: existing.fieldTimestamps,
      changedFields: [],
      updatedForNotification: false,
      retracted: false,
    };
  }

  const prevSig = prevPending ? buildDismissedSignature(prevPending) : undefined;
  const didProposalChange =
    !prevSig || !updateSignaturesEqual(prevSig, candidateSig);

  const nextPendingUpdate: PendingUpdate = {
    ...proposed,
    changedFields: diffFields,
    fieldTimestamps: proposedTimestamps,
    detectedAt: didProposalChange ? nowIso : prevPending!.detectedAt,
    sourceNoticeKey: didProposalChange ? noticeKey : prevPending!.sourceNoticeKey,
    sourceNoticeSentAt: didProposalChange
      ? notice.sentAt
      : prevPending!.sourceNoticeSentAt,
    summaryNote: buildDraftChangeNote(diffFields, proposed.isCancelled),
  };

  return {
    nextPendingUpdate,
    nextFieldTimestamps: nextOfficialTimestamps,
    changedFields: diffFields,
    updatedForNotification: didProposalChange,
    retracted: false,
  };
}

export function applyPendingUpdateApproval(
  item: ScheduleItem,
  nowIso: string
): ScheduleItem {
  const pending = item.pendingUpdate;
  if (!pending) return item;

  const nextFieldTimestamps = { ...item.fieldTimestamps };
  const fallbackTs: FieldTimestamp = {
    at: pending.sourceNoticeSentAt ?? pending.detectedAt,
    by: "notice",
  };

  let nextDate = item.date;
  if (pending.date !== undefined) {
    nextDate = pending.date;
    nextFieldTimestamps.date = pending.fieldTimestamps?.date ?? fallbackTs;
  }

  let nextStartTime = item.startTime;
  if (pending.startTime !== undefined) {
    nextStartTime = pending.startTime;
    nextFieldTimestamps.startTime =
      pending.fieldTimestamps?.startTime ?? fallbackTs;
  }

  let nextEndTime = item.endTime;
  if (item.kind === "event" && pending.endTime !== undefined) {
    nextEndTime = pending.endTime;
    nextFieldTimestamps.endTime = pending.fieldTimestamps?.endTime ?? fallbackTs;
  }

  let nextLocation = item.location;
  if (pending.location !== undefined) {
    nextLocation = pending.location;
    nextFieldTimestamps.location =
      pending.fieldTimestamps?.location ?? fallbackTs;
  }

  let nextIsCancelled = item.isCancelled;
  if (pending.isCancelled !== undefined) {
    nextIsCancelled = pending.isCancelled;
    nextFieldTimestamps.isCancelled =
      pending.fieldTimestamps?.isCancelled ?? fallbackTs;
  }

  const updated: ScheduleItem = {
    ...item,
    date: nextDate,
    startTime: nextStartTime,
    endTime: nextEndTime,
    location: nextLocation,
    isCancelled: nextIsCancelled,
    pendingUpdate: undefined,
    isNew: false,
    updatedAt: nowIso,
    fieldTimestamps: nextFieldTimestamps,
  };

  updated.reviewReasons = recomputeReviewReasons(updated);
  return updated;
}

export function applyPendingUpdateDismissal(
  item: ScheduleItem,
  nowIso: string
): ScheduleItem {
  const pending = item.pendingUpdate;
  if (!pending) return item;

  const sig = buildDismissedSignature(pending);
  const nextDismissed = isDismissedUpdate(item.dismissedUpdates, sig)
    ? item.dismissedUpdates
    : [...item.dismissedUpdates, sig];

  return {
    ...item,
    pendingUpdate: undefined,
    dismissedUpdates: nextDismissed,
    isNew: false,
    updatedAt: nowIso,
  };
}

function canNoticeApplyField(
  fieldTimestamps: ScheduleItem["fieldTimestamps"],
  field: TrackableField | "course",
  noticeSentAt: string
): boolean {
  const ts = fieldTimestamps[field];
  if (!ts) return true;
  return compareIsoTimestamps(noticeSentAt, ts.at) > 0;
}

export function mergeDuplicateIntoItem(
  existing: ScheduleItem,
  notice: RawNotice,
  extracted: AiExtractedItem,
  nowIso: string,
  contentHash?: string
): MergeDuplicateResult {
  const { citation, quoteVerified } = buildCitationFromNotice(
    notice,
    extracted,
    contentHash
  );
  const alreadyHasCitation = hasDuplicateCitation(existing.citations, citation);
  const nextCitations = alreadyHasCitation
    ? existing.citations
    : [...existing.citations, citation];

  const filledFields: FillableDuplicateField[] = [];
  let appliedChanges: TrackableField[] = [];
  let nextCourse = existing.course;
  let nextDate = existing.date;
  let nextStartTime = existing.startTime;
  let nextEndTime = existing.endTime;
  let nextLocation = existing.location;
  let nextIsCancelled = existing.isCancelled;
  let nextIsNew = existing.isNew;
  let nextDraftChangeNote = existing.draftChangeNote;
  let nextRecentlyChangedFields = existing.recentlyChangedFields
    ? [...existing.recentlyChangedFields]
    : undefined;
  let nextPendingUpdate = existing.pendingUpdate;
  let nextFieldTimestamps = { ...existing.fieldTimestamps };
  let updatedForNotification = false;
  let retractedPendingUpdate = false;

  // Pending review drafts: fill missing fields AND apply newer changes directly in place
  if (existing.status === "pending_review") {
    if (
      extracted.course &&
      nextCourse === undefined &&
      canNoticeApplyField(nextFieldTimestamps, "course", notice.sentAt)
    ) {
      nextCourse = extracted.course;
      nextFieldTimestamps.course = { at: notice.sentAt, by: "notice" };
      filledFields.push("course");
    }

    if (
      extracted.date !== undefined &&
      canNoticeApplyField(nextFieldTimestamps, "date", notice.sentAt)
    ) {
      if (nextDate === undefined) {
        nextDate = extracted.date;
        nextFieldTimestamps.date = { at: notice.sentAt, by: "notice" };
        filledFields.push("date");
      } else if (nextDate !== extracted.date) {
        nextDate = extracted.date;
        nextFieldTimestamps.date = { at: notice.sentAt, by: "notice" };
        appliedChanges.push("date");
      }
    }

    if (
      extracted.startTime !== undefined &&
      canNoticeApplyField(nextFieldTimestamps, "startTime", notice.sentAt)
    ) {
      if (nextStartTime === undefined) {
        nextStartTime = extracted.startTime;
        nextFieldTimestamps.startTime = { at: notice.sentAt, by: "notice" };
        filledFields.push("startTime");
      } else if (nextStartTime !== extracted.startTime) {
        nextStartTime = extracted.startTime;
        nextFieldTimestamps.startTime = { at: notice.sentAt, by: "notice" };
        appliedChanges.push("startTime");
      }
    }

    if (
      existing.kind === "event" &&
      extracted.endTime !== undefined &&
      canNoticeApplyField(nextFieldTimestamps, "endTime", notice.sentAt)
    ) {
      const validAgainstStart =
        !nextStartTime || extracted.endTime > nextStartTime;
      if (validAgainstStart) {
        if (nextEndTime === undefined) {
          nextEndTime = extracted.endTime;
          nextFieldTimestamps.endTime = { at: notice.sentAt, by: "notice" };
          filledFields.push("endTime");
        } else if (nextEndTime !== extracted.endTime) {
          nextEndTime = extracted.endTime;
          nextFieldTimestamps.endTime = { at: notice.sentAt, by: "notice" };
          appliedChanges.push("endTime");
        }
      }
    }

    if (
      existing.kind === "event" &&
      nextStartTime &&
      nextEndTime &&
      nextEndTime <= nextStartTime
    ) {
      nextEndTime = undefined;
      delete nextFieldTimestamps.endTime;
    }

    if (
      extracted.location !== undefined &&
      canNoticeApplyField(nextFieldTimestamps, "location", notice.sentAt)
    ) {
      if (nextLocation === undefined) {
        nextLocation = extracted.location;
        nextFieldTimestamps.location = { at: notice.sentAt, by: "notice" };
        filledFields.push("location");
      } else if (!locationsEqual(nextLocation, extracted.location)) {
        nextLocation = extracted.location;
        nextFieldTimestamps.location = { at: notice.sentAt, by: "notice" };
        appliedChanges.push("location");
      }
    }

    if (
      extracted.isCancelled !== undefined &&
      canNoticeApplyField(nextFieldTimestamps, "isCancelled", notice.sentAt) &&
      extracted.isCancelled !== nextIsCancelled
    ) {
      nextIsCancelled = extracted.isCancelled;
      nextFieldTimestamps.isCancelled = { at: notice.sentAt, by: "notice" };
      appliedChanges.push("isCancelled");
    }

    if (appliedChanges.length > 0) {
      const mergedChangeSet = new Set<TrackableField>([
        ...(existing.recentlyChangedFields ?? []),
        ...appliedChanges,
      ]);
      if (!nextIsCancelled) {
        mergedChangeSet.delete("isCancelled");
      }
      const orderedChanges = TRACKABLE_FIELD_ORDER.filter((f) =>
        mergedChangeSet.has(f)
      );
      nextRecentlyChangedFields =
        orderedChanges.length > 0 ? orderedChanges : undefined;
      nextDraftChangeNote = buildDraftChangeNote(
        orderedChanges,
        nextIsCancelled
      );
      nextIsNew = true;
      updatedForNotification = true;
    }
  } else if (existing.status === "approved") {
    // Approved official items: official fields stay UNCHANGED; compute/update single pendingUpdate
    const computed = computeApprovedPendingUpdate(
      existing,
      notice,
      extracted,
      nowIso
    );
    nextPendingUpdate = computed.nextPendingUpdate;
    nextFieldTimestamps = computed.nextFieldTimestamps;
    appliedChanges = computed.changedFields;
    updatedForNotification = computed.updatedForNotification;
    retractedPendingUpdate = computed.retracted;
    if (computed.updatedForNotification) {
      nextIsNew = true;
    } else if (computed.retracted) {
      nextIsNew = false;
    }
  }

  // Ignored items: only attach citation, NEVER resurface or create pendingUpdate
  const didMutate =
    !alreadyHasCitation ||
    filledFields.length > 0 ||
    appliedChanges.length > 0 ||
    retractedPendingUpdate;

  const updated: ScheduleItem = {
    ...existing,
    course: nextCourse,
    date: nextDate,
    startTime: nextStartTime,
    endTime: nextEndTime,
    location: nextLocation,
    isCancelled: nextIsCancelled,
    isNew: nextIsNew,
    draftChangeNote: nextDraftChangeNote,
    recentlyChangedFields: nextRecentlyChangedFields,
    pendingUpdate: nextPendingUpdate,
    citations: nextCitations,
    fieldTimestamps: nextFieldTimestamps,
    updatedAt: didMutate ? nowIso : existing.updatedAt,
  };

  if (
    existing.status === "pending_review" &&
    (filledFields.length > 0 || appliedChanges.length > 0)
  ) {
    updated.reviewReasons = recomputeReviewReasons(updated);
    if (!quoteVerified && !updated.reviewReasons.includes("quote_unverified")) {
      updated.reviewReasons = [...updated.reviewReasons, "quote_unverified"];
    }
  }

  return {
    item: updated,
    citationAdded: !alreadyHasCitation,
    filledFields,
    changedFields: appliedChanges,
    updatedForNotification,
  };
}

export function makeContentHashBlockKey(contentHash: string): string {
  return `hash:${contentHash}`;
}

export function isSplitBlockedForItem(
  splitBlocks: SplitBlock[],
  itemId: string,
  noticeKey: string,
  contentHash?: string
): boolean {
  const hashKey = contentHash ? makeContentHashBlockKey(contentHash) : undefined;
  return splitBlocks.some(
    (block) =>
      block.itemId === itemId &&
      (block.noticeKey === noticeKey ||
        (hashKey !== undefined && block.noticeKey === hashKey))
  );
}

export function hasAnySplitBlockForNotice(
  splitBlocks: SplitBlock[],
  noticeKey: string,
  contentHash?: string
): boolean {
  const hashKey = contentHash ? makeContentHashBlockKey(contentHash) : undefined;
  return splitBlocks.some(
    (block) =>
      block.noticeKey === noticeKey ||
      (hashKey !== undefined && block.noticeKey === hashKey)
  );
}

/**
 * Finds an existing non-blocked item that already holds a citation from this notice
 * (by noticeKey or contentHash), used after a split block prevents re-merging into
 * the original item so re-ingesting the same notice keeps them as two separate items.
 */
export function findExistingSplitOwnerItem(
  items: Iterable<ScheduleItem>,
  splitBlocks: SplitBlock[],
  noticeKey: string,
  contentHash: string,
  extracted: AiExtractedItem
): ScheduleItem | undefined {
  for (const item of items) {
    if (isSplitBlockedForItem(splitBlocks, item.id, noticeKey, contentHash)) {
      continue;
    }
    const ownsCitation = item.citations.some(
      (c) =>
        c.noticeKey === noticeKey ||
        (c.contentHash === contentHash &&
          (c.extractedSnapshot?.kind ?? item.kind) === extracted.kind)
    );
    if (ownsCitation) {
      return item;
    }
  }
  return undefined;
}

export type BuildSplitResult =
  | {
      ok: true;
      originalItem: ScheduleItem;
      newItem: ScheduleItem;
      blocksToAdd: SplitBlock[];
    }
  | {
      ok: false;
      code: ItemActionErrorCode;
      error: string;
    };

export function splitCitationFromItem(
  original: ScheduleItem,
  citationId: string,
  nowIso: string
): BuildSplitResult {
  const targetIndex = original.citations.findIndex(
    (c) => c.id === citationId || c.noticeKey === citationId
  );
  if (targetIndex === -1) {
    return {
      ok: false,
      code: "not_found",
      error: "Không tìm thấy trích dẫn cần tách.",
    };
  }

  if (original.citations.length < 2) {
    return {
      ok: false,
      code: "invalid_state",
      error: "Chỉ có thể tách khi mục lịch có từ 2 trích dẫn trở lên.",
    };
  }

  const targetCitation = original.citations[targetIndex];
  const remainingCitations = original.citations.filter(
    (_, idx) => idx !== targetIndex
  );

  // Build brand-new pending_review draft item from target citation's extracted snapshot
  const snap = targetCitation.extractedSnapshot;
  const newKind = snap?.kind ?? original.kind;
  const newTitle = snap?.title ?? original.title;
  const newCourse = snap ? snap.course : original.course;
  const newDate = snap ? snap.date : original.date;
  const newStartTime = snap ? snap.startTime : original.startTime;
  const newEndTime =
    newKind === "deadline"
      ? undefined
      : snap
        ? snap.endTime
        : original.endTime;
  const newLocation = snap ? snap.location : original.location;
  const newPriority = snap?.priority ?? original.priority;
  const newIsRecurring = Boolean(snap?.isRecurring);
  const newIsCancelled = Boolean(snap?.isCancelled);
  const newQuoteVerified = snap?.quoteVerified ?? Boolean(targetCitation.quote);

  const newFieldTimestamps: ScheduleItem["fieldTimestamps"] = {};
  if (newDate) {
    newFieldTimestamps.date = { at: targetCitation.sentAt, by: "notice" };
  }
  if (newStartTime) {
    newFieldTimestamps.startTime = { at: targetCitation.sentAt, by: "notice" };
  }
  if (newEndTime) {
    newFieldTimestamps.endTime = { at: targetCitation.sentAt, by: "notice" };
  }
  if (newLocation) {
    newFieldTimestamps.location = { at: targetCitation.sentAt, by: "notice" };
  }
  if (newIsCancelled) {
    newFieldTimestamps.isCancelled = { at: targetCitation.sentAt, by: "notice" };
  }

  const newItem: ScheduleItem = {
    id: globalThis.crypto.randomUUID(),
    userId: original.userId,
    kind: newKind,
    status: "pending_review",
    title: newTitle,
    course: newCourse,
    date: newDate,
    startTime: newStartTime,
    endTime: newEndTime,
    location: newLocation,
    priority: newPriority,
    isCancelled: newIsCancelled,
    isRecurring: newIsRecurring,
    isNew: true,
    reviewReasons: buildReviewReasons(
      {
        kind: newKind,
        title: newTitle,
        course: newCourse,
        date: newDate,
        startTime: newStartTime,
        endTime: newEndTime,
        location: newLocation,
        priority: newPriority,
        isRecurring: newIsRecurring,
        isCancelled: newIsCancelled,
      },
      newQuoteVerified
    ),
    citations: [targetCitation],
    fieldTimestamps: newFieldTimestamps,
    dismissedUpdates: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  // Update original item: remove citation, and on pending_review revert non-user-edited
  // fields that were ONLY provided by the split-off citation
  const updatedOriginal: ScheduleItem = {
    ...original,
    citations: remainingCitations,
    fieldTimestamps: { ...original.fieldTimestamps },
    updatedAt: nowIso,
  };

  if (original.status === "pending_review") {
    const anyRemainingHasSnapshot = remainingCitations.some((c) =>
      Boolean(c.extractedSnapshot)
    );
    if (anyRemainingHasSnapshot) {
      const sortedRemaining = [...remainingCitations].sort((a, b) =>
        compareIsoTimestamps(a.sentAt, b.sentAt)
      );

      const recomputableTextFields: FillableDuplicateField[] = [
        "course",
        "date",
        "startTime",
        "endTime",
        "location",
      ];
      for (const field of recomputableTextFields) {
        if (updatedOriginal.fieldTimestamps[field]?.by === "user") continue;
        let resolvedVal: string | undefined;
        let resolvedAt: string | undefined;
        for (const cit of sortedRemaining) {
          const val = cit.extractedSnapshot?.[field];
          if (val !== undefined) {
            resolvedVal = val;
            resolvedAt = cit.sentAt;
          }
        }
        updatedOriginal[field] = resolvedVal;
        if (resolvedVal !== undefined && resolvedAt) {
          updatedOriginal.fieldTimestamps[field] = {
            at: resolvedAt,
            by: "notice",
          };
        } else {
          delete updatedOriginal.fieldTimestamps[field];
        }
      }

      if (updatedOriginal.fieldTimestamps.isCancelled?.by !== "user") {
        let resolvedCancelled = false;
        let resolvedAt: string | undefined;
        for (const cit of sortedRemaining) {
          if (cit.extractedSnapshot?.isCancelled !== undefined) {
            resolvedCancelled = cit.extractedSnapshot.isCancelled;
            resolvedAt = cit.sentAt;
          }
        }
        updatedOriginal.isCancelled = resolvedCancelled;
        if (resolvedCancelled && resolvedAt) {
          updatedOriginal.fieldTimestamps.isCancelled = {
            at: resolvedAt,
            by: "notice",
          };
        } else {
          delete updatedOriginal.fieldTimestamps.isCancelled;
        }
      }

      if (sortedRemaining.length <= 1) {
        updatedOriginal.recentlyChangedFields = undefined;
        updatedOriginal.draftChangeNote = undefined;
      }
    }

    updatedOriginal.reviewReasons = recomputeReviewReasons(updatedOriginal);
  } else if (original.status === "approved" && original.pendingUpdate) {
    // Recompute pendingUpdate from remaining citations when a citation is split out of an approved item
    let recomputed: ScheduleItem = {
      ...updatedOriginal,
      pendingUpdate: undefined,
    };
    const sortedRemaining = [...remainingCitations].sort((a, b) =>
      compareIsoTimestamps(a.sentAt, b.sentAt)
    );
    for (const cit of sortedRemaining) {
      if (!cit.extractedSnapshot) continue;
      const computed = computeApprovedPendingUpdate(
        recomputed,
        {
          source: cit.source,
          externalId: cit.externalId,
          sentAt: cit.sentAt,
          text: cit.quote ?? "",
        },
        {
          kind: cit.extractedSnapshot.kind,
          title: cit.extractedSnapshot.title,
          course: cit.extractedSnapshot.course,
          date: cit.extractedSnapshot.date,
          startTime: cit.extractedSnapshot.startTime,
          endTime: cit.extractedSnapshot.endTime,
          location: cit.extractedSnapshot.location,
          priority: cit.extractedSnapshot.priority,
          isCancelled: cit.extractedSnapshot.isCancelled,
          isRecurring: cit.extractedSnapshot.isRecurring,
        },
        nowIso
      );
      recomputed = {
        ...recomputed,
        pendingUpdate: computed.nextPendingUpdate,
      };
    }
    updatedOriginal.pendingUpdate = recomputed.pendingUpdate;
  }

  // Build bidirectional split blocks so neither citation is re-merged into the other item
  const blocksToAdd: SplitBlock[] = [
    {
      userId: original.userId,
      itemId: original.id,
      noticeKey: targetCitation.noticeKey,
    },
  ];
  if (targetCitation.contentHash) {
    blocksToAdd.push({
      userId: original.userId,
      itemId: original.id,
      noticeKey: makeContentHashBlockKey(targetCitation.contentHash),
    });
  }

  for (const rem of remainingCitations) {
    blocksToAdd.push({
      userId: original.userId,
      itemId: newItem.id,
      noticeKey: rem.noticeKey,
    });
    if (rem.contentHash) {
      blocksToAdd.push({
        userId: original.userId,
        itemId: newItem.id,
        noticeKey: makeContentHashBlockKey(rem.contentHash),
      });
    }
  }

  return {
    ok: true,
    originalItem: updatedOriginal,
    newItem,
    blocksToAdd,
  };
}

const EDITABLE_FIELD_ORDER: readonly EditableScheduleField[] = [
  "title",
  "course",
  "kind",
  "date",
  "startTime",
  "endTime",
  "location",
  "priority",
];

const NON_FIELD_REVIEW_REASONS = new Set<ReviewReason>([
  "quote_unverified",
  "recurring_next_only",
]);

function recomputeReviewReasons(item: ScheduleItem): ReviewReason[] {
  const preserved = item.reviewReasons.filter((r) =>
    NON_FIELD_REVIEW_REASONS.has(r)
  );
  const reasons: ReviewReason[] = [];

  if (!item.date) reasons.push("missing_date");
  if (item.kind === "event") {
    if (!item.startTime) reasons.push("missing_start_time");
    if (!item.endTime) reasons.push("missing_end_time");
    if (!item.location) reasons.push("missing_location");
  }

  for (const r of preserved) {
    if (!reasons.includes(r)) {
      reasons.push(r);
    }
  }
  if (item.isRecurring && !reasons.includes("recurring_next_only")) {
    reasons.push("recurring_next_only");
  }

  return reasons;
}

function normalizeOptionalPatchText(
  value: string | null | undefined,
  fallback: string | undefined
): string | undefined {
  if (value === undefined) return fallback;
  if (value === null) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function applyScheduleItemEdit(
  item: ScheduleItem,
  patch: EditScheduleItemPatch,
  nowIso: string
): { ok: true; item: ScheduleItem } | { ok: false; error: string } {
  let nextTitle = item.title;
  if (patch.title !== undefined) {
    if (typeof patch.title !== "string" || patch.title.trim().length === 0) {
      return { ok: false, error: "Tiêu đề mục lịch không được để trống." };
    }
    nextTitle = patch.title.trim();
  }

  let nextKind = item.kind;
  if (patch.kind !== undefined) {
    if (patch.kind !== "event" && patch.kind !== "deadline") {
      return { ok: false, error: "Loại mục lịch không hợp lệ." };
    }
    nextKind = patch.kind;
  }

  let nextPriority = item.priority;
  if (patch.priority !== undefined) {
    if (
      patch.priority !== "high" &&
      patch.priority !== "medium" &&
      patch.priority !== "low"
    ) {
      return { ok: false, error: "Mức ưu tiên không hợp lệ." };
    }
    nextPriority = patch.priority;
  }

  const nextCourse = normalizeOptionalPatchText(patch.course, item.course);
  const nextLocation = normalizeOptionalPatchText(
    patch.location,
    item.location
  );

  const nextDate = normalizeOptionalPatchText(patch.date, item.date);
  if (nextDate !== undefined && !isValidCalendarDate(nextDate)) {
    return {
      ok: false,
      error: "Ngày không hợp lệ theo lịch dương (định dạng YYYY-MM-DD).",
    };
  }

  const nextStartTime = normalizeOptionalPatchText(
    patch.startTime,
    item.startTime
  );
  if (nextStartTime !== undefined && !isValidTimeHHmm(nextStartTime)) {
    return {
      ok: false,
      error: "Giờ bắt đầu không hợp lệ (định dạng HH:mm).",
    };
  }

  let nextEndTime = normalizeOptionalPatchText(patch.endTime, item.endTime);
  if (nextEndTime !== undefined && !isValidTimeHHmm(nextEndTime)) {
    return {
      ok: false,
      error: "Giờ kết thúc không hợp lệ (định dạng HH:mm).",
    };
  }

  if (nextKind === "deadline") {
    nextEndTime = undefined;
  } else {
    if (nextEndTime && !nextStartTime) {
      return {
        ok: false,
        error: "Cần điền giờ bắt đầu trước khi đặt giờ kết thúc.",
      };
    }
    if (nextStartTime && nextEndTime && nextEndTime <= nextStartTime) {
      return {
        ok: false,
        error: "Giờ kết thúc phải sau giờ bắt đầu.",
      };
    }
  }

  if (item.status === "approved") {
    if (!nextDate) {
      return {
        ok: false,
        error: "Mục đã duyệt vào Lịch chính thức không thể bỏ trống ngày.",
      };
    }
    if (nextKind === "event" && !nextStartTime) {
      return {
        ok: false,
        error: "Sự kiện đã duyệt không thể bỏ trống giờ bắt đầu.",
      };
    }
  }

  const nextFieldTimestamps = { ...item.fieldTimestamps };
  const editedSet = new Set<EditableScheduleField>(
    extractUserEditedFields(item)
  );

  const fieldComparisons: Array<[EditableScheduleField, unknown, unknown]> = [
    ["title", item.title, nextTitle],
    ["course", item.course, nextCourse],
    ["kind", item.kind, nextKind],
    ["date", item.date, nextDate],
    ["startTime", item.startTime, nextStartTime],
    ["endTime", item.endTime, nextEndTime],
    ["location", item.location, nextLocation],
    ["priority", item.priority, nextPriority],
  ];

  for (const [field, oldVal, newVal] of fieldComparisons) {
    if (oldVal !== newVal) {
      nextFieldTimestamps[field] = { at: nowIso, by: "user" };
      editedSet.add(field);
    }
  }

  let nextPendingUpdate = item.pendingUpdate;
  let nextIsNew = item.isNew;
  if (item.status === "approved" && item.pendingUpdate) {
    const p = item.pendingUpdate;
    const remaining: Partial<
      Pick<
        PendingUpdate,
        "date" | "startTime" | "endTime" | "location" | "isCancelled"
      >
    > = {};
    const remainingTs: Partial<Record<TrackableField, FieldTimestamp>> = {};
    const remainingFields: TrackableField[] = [];

    if (p.date !== undefined && p.date !== nextDate && item.date === nextDate) {
      remaining.date = p.date;
      remainingFields.push("date");
      if (p.fieldTimestamps?.date) remainingTs.date = p.fieldTimestamps.date;
    }
    if (
      p.startTime !== undefined &&
      p.startTime !== nextStartTime &&
      item.startTime === nextStartTime
    ) {
      remaining.startTime = p.startTime;
      remainingFields.push("startTime");
      if (p.fieldTimestamps?.startTime) {
        remainingTs.startTime = p.fieldTimestamps.startTime;
      }
    }
    if (
      nextKind === "event" &&
      p.endTime !== undefined &&
      p.endTime !== nextEndTime &&
      item.endTime === nextEndTime
    ) {
      remaining.endTime = p.endTime;
      remainingFields.push("endTime");
      if (p.fieldTimestamps?.endTime) {
        remainingTs.endTime = p.fieldTimestamps.endTime;
      }
    }
    if (
      p.location !== undefined &&
      !locationsEqual(p.location, nextLocation) &&
      locationsEqual(item.location, nextLocation)
    ) {
      remaining.location = p.location;
      remainingFields.push("location");
      if (p.fieldTimestamps?.location) {
        remainingTs.location = p.fieldTimestamps.location;
      }
    }
    if (p.isCancelled !== undefined && p.isCancelled !== item.isCancelled) {
      remaining.isCancelled = p.isCancelled;
      remainingFields.push("isCancelled");
      if (p.fieldTimestamps?.isCancelled) {
        remainingTs.isCancelled = p.fieldTimestamps.isCancelled;
      }
    }

    if (remainingFields.length === 0) {
      nextPendingUpdate = undefined;
      nextIsNew = false;
    } else {
      nextPendingUpdate = {
        ...remaining,
        changedFields: remainingFields,
        fieldTimestamps: remainingTs,
        detectedAt: p.detectedAt,
        sourceNoticeKey: p.sourceNoticeKey,
        sourceNoticeSentAt: p.sourceNoticeSentAt,
        summaryNote: buildDraftChangeNote(remainingFields, remaining.isCancelled),
      };
    }
  }

  const updated: ScheduleItem = {
    ...item,
    title: nextTitle,
    course: nextCourse,
    kind: nextKind,
    date: nextDate,
    startTime: nextStartTime,
    endTime: nextEndTime,
    location: nextLocation,
    priority: nextPriority,
    isNew: nextIsNew,
    pendingUpdate: nextPendingUpdate,
    fieldTimestamps: nextFieldTimestamps,
    userEditedFields: EDITABLE_FIELD_ORDER.filter((f) => editedSet.has(f)),
    updatedAt: nowIso,
  };

  updated.reviewReasons = recomputeReviewReasons(updated);

  return { ok: true, item: updated };
}

export function extractUserEditedFields(
  item: ScheduleItem
): EditableScheduleField[] {
  const edited = new Set<EditableScheduleField>(item.userEditedFields ?? []);
  for (const field of EDITABLE_FIELD_ORDER) {
    if (item.fieldTimestamps[field]?.by === "user") {
      edited.add(field);
    }
  }
  return EDITABLE_FIELD_ORDER.filter((field) => edited.has(field));
}

export function formatScheduleDisplayTime(input: {
  kind: ScheduleKind;
  date?: string;
  startTime?: string;
  endTime?: string;
}): string {
  if (!input.date) {
    return "Chưa có ngày";
  }

  const dayMonth = formatVietnamDayMonth(input.date);
  if (input.kind === "deadline") {
    return input.startTime
      ? `${input.startTime}, ${dayMonth}`
      : `Trước ${dayMonth}`;
  }

  if (input.startTime && input.endTime) {
    return `${input.startTime}–${input.endTime}, ${dayMonth}`;
  }
  if (input.startTime) {
    return `${input.startTime} – ?, ${dayMonth}`;
  }
  return `Chưa rõ giờ, ${dayMonth}`;
}

export function buildMissingReason(
  kind: ScheduleKind,
  missingFields: Array<"date" | "startTime">
): string | undefined {
  if (missingFields.length === 0) return undefined;

  if (kind === "deadline") {
    return "Cần chọn ngày cụ thể trước khi duyệt.";
  }

  const hasMissingDate = missingFields.includes("date");
  const hasMissingStart = missingFields.includes("startTime");
  if (hasMissingDate && hasMissingStart) {
    return "Cần điền ngày và giờ bắt đầu trước khi duyệt.";
  }
  if (hasMissingDate) {
    return "Cần điền ngày trước khi duyệt.";
  }
  return "Cần điền giờ bắt đầu trước khi duyệt.";
}

export function toScheduleItemView(
  item: ScheduleItem,
  now: Date = new Date(),
  conflicts: ConflictRef[] = []
): ScheduleItemView {
  const effectiveDate = item.pendingUpdate?.date ?? item.date;
  const effectiveStart = item.pendingUpdate?.startTime ?? item.startTime;
  const effectiveEnd = item.pendingUpdate?.endTime ?? item.endTime;
  const isCancelUpdate = item.pendingUpdate?.isCancelled === true;

  const missingFields: Array<"date" | "startTime"> = [];
  if (!isCancelUpdate) {
    if (!effectiveDate) missingFields.push("date");
    if (item.kind === "event" && !effectiveStart) {
      missingFields.push("startTime");
    }
  }

  const canApprove = isCancelUpdate || missingFields.length === 0;
  const missingReason = canApprove
    ? undefined
    : buildMissingReason(item.kind, missingFields);
  const needsReview =
    item.reviewReasons.length > 0 ||
    missingFields.length > 0 ||
    item.isRecurring;

  const displayTime = formatScheduleDisplayTime({
    kind: item.kind,
    date: effectiveDate,
    startTime: effectiveStart,
    endTime: effectiveEnd,
  });

  const isPast = isSchedulePast(
    {
      kind: item.kind,
      date: effectiveDate,
      startTime: effectiveStart,
      endTime: effectiveEnd,
    },
    now
  );

  const recentlyChangedFields =
    item.recentlyChangedFields ??
    inferChangedFieldsFromNote(item.draftChangeNote, item.isCancelled);

  return {
    ...item,
    canApprove,
    missingFields,
    missingReason,
    displayTime,
    isPast,
    needsReview,
    recentlyChangedFields,
    userEditedFields: extractUserEditedFields(item),
    conflicts,
  };
}

interface ConflictSlot {
  item: ScheduleItem;
  date: string;
  startTime: string;
  endTime?: string;
  startMin: number;
  endMin?: number;
}

function formatConflictTimeRange(startTime: string, endTime?: string): string {
  return endTime ? `${startTime}–${endTime}` : `${startTime} – ?`;
}

function extractConflictSlot(item: ScheduleItem): ConflictSlot | null {
  if (item.kind !== "event") return null;
  if (item.status === "ignored") return null;

  if (item.pendingUpdate) {
    if (item.pendingUpdate.isCancelled === true) return null;
    const date = item.pendingUpdate.date ?? item.date;
    const startTime = item.pendingUpdate.startTime ?? item.startTime;
    const rawEndTime = item.pendingUpdate.endTime ?? item.endTime;
    if (!date || !startTime) return null;
    const startMin = parseTimeToMinutes(startTime);
    const rawEndMin = rawEndTime ? parseTimeToMinutes(rawEndTime) : undefined;
    const endTime =
      rawEndMin !== undefined && rawEndMin > startMin ? rawEndTime : undefined;
    const endMin = endTime ? rawEndMin : undefined;
    return { item, date, startTime, endTime, startMin, endMin };
  }

  if (item.isCancelled) return null;
  if (!item.date || !item.startTime) return null;
  const startMin = parseTimeToMinutes(item.startTime);
  const rawEndMin = item.endTime
    ? parseTimeToMinutes(item.endTime)
    : undefined;
  const endTime =
    rawEndMin !== undefined && rawEndMin > startMin ? item.endTime : undefined;
  const endMin = endTime ? rawEndMin : undefined;

  return {
    item,
    date: item.date,
    startTime: item.startTime,
    endTime,
    startMin,
    endMin,
  };
}

function doConflictSlotsOverlap(a: ConflictSlot, b: ConflictSlot): boolean {
  if (a.date !== b.date) return false;

  if (a.endMin !== undefined && b.endMin !== undefined) {
    return a.startMin < b.endMin && b.startMin < a.endMin;
  }
  if (a.endMin === undefined && b.endMin !== undefined) {
    return b.startMin <= a.startMin && a.startMin < b.endMin;
  }
  if (a.endMin !== undefined && b.endMin === undefined) {
    return a.startMin <= b.startMin && b.startMin < a.endMin;
  }
  return a.startMin === b.startMin;
}

function toConflictRef(slot: ConflictSlot): ConflictRef {
  return {
    itemId: slot.item.id,
    title: slot.item.title,
    date: slot.date,
    startTime: slot.startTime,
    ...(slot.endTime ? { endTime: slot.endTime } : {}),
    status: slot.item.status,
    timeRange: formatConflictTimeRange(slot.startTime, slot.endTime),
    displayTime: formatScheduleDisplayTime({
      kind: "event",
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
    }),
  };
}

/**
 * Computes symmetric schedule conflicts across both Lịch nháp (pending_review)
 * and Lịch chính thức (approved), excluding ignored items, deadlines, and
 * cancelled items. Pending updates are evaluated at their proposed time only.
 */
export function computeConflicts(
  items: ScheduleItem[]
): Map<string, ConflictRef[]> {
  const conflictsById = new Map<string, ConflictRef[]>();
  const slotsByDate = new Map<string, ConflictSlot[]>();

  for (const item of items) {
    const slot = extractConflictSlot(item);
    if (!slot) continue;
    const list = slotsByDate.get(slot.date);
    if (list) {
      list.push(slot);
    } else {
      slotsByDate.set(slot.date, [slot]);
    }
  }

  for (const daySlots of slotsByDate.values()) {
    if (daySlots.length < 2) continue;

    for (let i = 0; i < daySlots.length; i += 1) {
      const a = daySlots[i];
      for (let j = i + 1; j < daySlots.length; j += 1) {
        const b = daySlots[j];
        if (a.item.id === b.item.id) continue;
        if (!doConflictSlotsOverlap(a, b)) continue;

        const listA = conflictsById.get(a.item.id) ?? [];
        listA.push(toConflictRef(b));
        conflictsById.set(a.item.id, listA);

        const listB = conflictsById.get(b.item.id) ?? [];
        listB.push(toConflictRef(a));
        conflictsById.set(b.item.id, listB);
      }
    }
  }

  for (const list of conflictsById.values()) {
    list.sort((a, b) => {
      if (a.startTime !== b.startTime) {
        return a.startTime.localeCompare(b.startTime);
      }
      const titleCmp = a.title.localeCompare(b.title, "vi");
      if (titleCmp !== 0) return titleCmp;
      return a.itemId.localeCompare(b.itemId);
    });
  }

  return conflictsById;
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

export function computeWeekSummaryForRange(
  items: Pick<
    ScheduleItem,
    "kind" | "status" | "date" | "startTime" | "endTime" | "isCancelled" | "pendingUpdate"
  >[],
  weekStart: string,
  weekEnd: string,
  now: Date
): WeekSummary {
  let pastCount = 0;
  let officialCount = 0;
  let pendingCount = 0;
  let cancelledCount = 0;

  for (const item of items) {
    if (item.status === "ignored") continue;

    if (item.status === "pending_review") {
      if (item.date && item.date >= weekStart && item.date <= weekEnd) {
        pendingCount += 1;
      }
      continue;
    }

    if (item.date && item.date >= weekStart && item.date <= weekEnd) {
      if (item.isCancelled) {
        cancelledCount += 1;
      } else if (isSchedulePast(item, now)) {
        pastCount += 1;
      } else {
        officialCount += 1;
      }
    }

    if (item.pendingUpdate) {
      const updateDate = item.pendingUpdate.date ?? item.date;
      if (updateDate && updateDate >= weekStart && updateDate <= weekEnd) {
        pendingCount += 1;
      }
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
