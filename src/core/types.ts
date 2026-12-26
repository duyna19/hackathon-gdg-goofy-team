export type SourcePlatform = "gmail" | "outlook" | "teams";

export type ScheduleKind = "event" | "deadline";

export type ScheduleStatus = "pending_review" | "approved" | "ignored";

export type PriorityLevel = "high" | "medium" | "low";

export type ConnectionStatus = "active" | "expired" | "disconnected";

export type FilteredReason = "no_schedule" | "past_event" | "unreadable";

export type ReviewReason =
  | "missing_date"
  | "missing_start_time"
  | "missing_end_time"
  | "missing_location"
  | "quote_unverified"
  | "recurring_next_only";

export type TrackableField =
  | "date"
  | "startTime"
  | "endTime"
  | "location"
  | "isCancelled";

export type EditableScheduleField =
  | "title"
  | "course"
  | "kind"
  | "date"
  | "startTime"
  | "endTime"
  | "location"
  | "priority";

export type FieldTimestampKey = TrackableField | EditableScheduleField;

export interface FieldTimestamp {
  at: string; // ISO-8601 UTC timestamp
  by: "notice" | "user";
}

export interface EditScheduleItemPatch {
  title?: string;
  course?: string | null;
  kind?: ScheduleKind;
  date?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  location?: string | null;
  priority?: PriorityLevel;
}

export type ItemActionErrorCode =
  | "not_found"
  | "invalid_state"
  | "not_approvable"
  | "validation_error";

export type ItemActionResult =
  | {
      ok: true;
      item: ScheduleItemView;
    }
  | {
      ok: false;
      code: ItemActionErrorCode;
      error: string;
      missingFields?: Array<"date" | "startTime">;
    };

export type SplitCitationResult =
  | {
      ok: true;
      originalItem: ScheduleItemView;
      newItem: ScheduleItemView;
    }
  | {
      ok: false;
      code: ItemActionErrorCode;
      error: string;
    };

export interface ExtractedSnapshot {
  kind: ScheduleKind;
  title: string;
  course?: string;
  date?: string; // YYYY-MM-DD in Asia/Ho_Chi_Minh
  startTime?: string; // HH:mm (24h)
  endTime?: string; // HH:mm (24h)
  location?: string;
  priority: PriorityLevel;
  isRecurring?: boolean;
  isCancelled?: boolean;
  quoteVerified?: boolean;
}

export interface Citation {
  id?: string;
  noticeKey: string;
  source: SourcePlatform;
  externalId: string;
  viaQuickPaste: boolean;
  sender?: string;
  sentAt: string; // ISO-8601
  quote?: string; // Verbatim quote verified against notice text; omitted if unverified
  webUrl?: string;
  contentHash?: string; // One-way SHA-256 fingerprint; contains zero plaintext
  extractedSnapshot?: ExtractedSnapshot;
}

export interface PendingUpdate {
  date?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  isCancelled?: boolean;
  changedFields?: TrackableField[];
  fieldTimestamps?: Partial<Record<TrackableField, FieldTimestamp>>;
  detectedAt: string; // ISO-8601
  sourceNoticeKey: string;
  sourceNoticeSentAt?: string;
  summaryNote?: string;
}

export interface DismissedUpdateSignature {
  date?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  isCancelled?: boolean;
}

export interface ScheduleItem {
  id: string;
  userId: string;
  kind: ScheduleKind;
  status: ScheduleStatus;
  title: string;
  course?: string;
  date?: string; // YYYY-MM-DD (Vietnam)
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  location?: string;
  priority: PriorityLevel;
  isCancelled: boolean;
  isRecurring: boolean;
  isNew: boolean;
  draftChangeNote?: string;
  recentlyChangedFields?: TrackableField[];
  reviewReasons: ReviewReason[];
  citations: Citation[];
  fieldTimestamps: Partial<Record<FieldTimestampKey, FieldTimestamp>>;
  userEditedFields?: EditableScheduleField[];
  pendingUpdate?: PendingUpdate;
  dismissedUpdates: DismissedUpdateSignature[];
  createdAt: string;
  updatedAt: string;
}

export interface RawNotice {
  source: SourcePlatform;
  externalId: string;
  viaQuickPaste?: boolean;
  sender?: string;
  sentAt: string; // ISO-8601
  subject?: string; // Transient only — NEVER persisted
  text: string; // Transient only — NEVER persisted
  webUrl?: string;
}

export interface ExistingItemSummary {
  id: string;
  kind: ScheduleKind;
  status: ScheduleStatus;
  title: string;
  course?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  isCancelled?: boolean;
}

export interface AiExtractedItem {
  kind: ScheduleKind;
  title: string;
  course?: string;
  date?: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  location?: string;
  priority?: PriorityLevel;
  quote?: string;
  isCancelled?: boolean;
  isRecurring?: boolean;
  matchedItemId?: string;
  batchGroupKey?: string;
}

export interface AiNoticeExtraction {
  externalId: string;
  hasSchedule: boolean;
  items: AiExtractedItem[];
}

export interface AiBatchOutput {
  results: AiNoticeExtraction[];
}

export interface UserRecord {
  id: string;
  googleSub?: string;
  email?: string;
  name?: string;
  isDemo: boolean;
  demoAiCalls: number;
  createdAt: string;
}

export interface ConnectionRecord {
  id: string;
  userId: string;
  source: SourcePlatform;
  accountEmail: string;
  status: ConnectionStatus;
  encryptedRefreshToken: string;
  encryptedAccessToken?: string;
  tokenExpiresAt?: string;
  lastSyncedAt?: string;
  lastSyncError?: string;
  syncLockedUntil?: string;
}

export interface ProcessedNoticeRecord {
  userId: string;
  noticeKey: string;
  source: SourcePlatform;
  externalId: string;
  sentAt: string;
  outcome: "extracted" | "duplicate" | "filtered" | "unreadable";
}

export interface FilteredNoticeRecord {
  id: string;
  userId: string;
  noticeKey: string;
  source: SourcePlatform;
  externalId: string;
  sentAt: string;
  reason: FilteredReason;
  webUrl?: string;
}

export interface SplitBlock {
  userId: string;
  itemId: string;
  noticeKey: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * Privacy invariant (#16): push payload contains ONLY title, time/count summary, and deep-link URL.
 * NEVER includes raw notice body, subject, citation quote, or sender.
 */
export interface PushPayload {
  title: string;
  body: string;
  url: string;
}

export interface RegisterPushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type PushSubscriptionResult =
  | { ok: true; deviceCount: number }
  | { ok: false; code: "not_found" | "demo_not_allowed"; error: string };

export interface LoadSampleDataResult {
  status: "loaded" | "already_loaded" | "not_demo" | "quota_exceeded" | "ai_error";
  noticeCount: number;
  remainingDemoAiCalls?: number;
  message: string;
  error?: string;
}

export interface ConflictRef {
  itemId: string;
  title: string;
  date: string;
  startTime: string;
  endTime?: string;
  status: ScheduleStatus;
  timeRange: string;
  displayTime: string;
}

export type ConflictInfo = ConflictRef;

export interface ScheduleItemView extends ScheduleItem {
  canApprove: boolean;
  missingFields: Array<"date" | "startTime">;
  missingReason?: string;
  displayTime: string;
  isPast: boolean;
  needsReview: boolean;
  recentlyChangedFields: TrackableField[];
  userEditedFields: EditableScheduleField[];
  conflicts: ConflictRef[];
}

export interface WeekSummary {
  weekStart: string; // YYYY-MM-DD (Monday)
  weekEnd: string; // YYYY-MM-DD (Sunday)
  pastCount: number;
  officialCount: number;
  pendingCount: number;
  cancelledCount: number;
}

export interface PublicConnectionSummary {
  id: string;
  source: SourcePlatform;
  accountEmail: string;
  status: ConnectionStatus;
  lastSyncedAt?: string;
  lastSyncError?: string;
}

export interface ScheduleView {
  userId: string;
  serverNowIso: string;
  vietnamDate: string; // YYYY-MM-DD
  draftItems: ScheduleItemView[];
  officialItems: ScheduleItemView[];
  ignoredItems: ScheduleItemView[];
  filteredCount: number;
  connections: PublicConnectionSummary[];
  weekSummary: WeekSummary;
}

export interface HealthStatus {
  ok: boolean;
  storageMode: "supabase" | "memory";
  schemaVersion: string | null;
  checkedAt: string;
  error?: string;
}

export interface SyncConnectionResult {
  connectionId: string;
  source: SourcePlatform;
  status: "synced" | "skipped_locked" | "not_found" | "error";
  fetchedCount: number;
  createdItemIds: string[];
  mergedItemIds?: string[];
  updatedItemIds?: string[];
  filteredCount: number;
  pushSent: boolean;
  lastSyncedAt?: string;
  error?: string;
}

export interface SyncAllConnectionEntry {
  userId: string;
  connectionId: string;
  source: SourcePlatform;
  accountEmail: string;
  status: SyncConnectionResult["status"];
  fetchedCount: number;
  createdCount: number;
  filteredCount: number;
  pushSent: boolean;
  lastSyncedAt?: string;
  error?: string;
}

export interface SyncAllConnectionsResult {
  checkedAt: string;
  totalConnections: number;
  syncedCount: number;
  skippedLockedCount: number;
  errorCount: number;
  totalCreatedItems: number;
  results: SyncAllConnectionEntry[];
}

export interface ConnectGmailInput {
  googleSub: string;
  email: string;
  name?: string;
  encryptedRefreshToken: string;
  encryptedAccessToken?: string;
  tokenExpiresAt?: string;
}

export interface ConnectGmailResult {
  user: UserRecord;
  connection: ConnectionRecord;
}

export type QuickPasteSource = "teams" | "outlook";

export interface QuickPasteInput {
  source: QuickPasteSource;
  text: string;
  sentAt?: string; // ISO-8601; defaults to clock.now()
  sender?: string;
}

export interface QuickPasteResult {
  status:
    | "extracted"
    | "duplicate"
    | "filtered_no_schedule"
    | "filtered_past_only"
    | "quota_exceeded"
    | "ai_error";
  createdItems: ScheduleItemView[];
  mergedItems?: ScheduleItemView[];
  updatedItems?: ScheduleItemView[];
  filteredPastCount: number;
  remainingDemoAiCalls?: number;
  message: string;
  error?: string;
}

export type SourceDisplayStatus =
  | "connected"
  | "expired"
  | "disconnected"
  | "unsupported";

export interface GmailSourceView {
  source: "gmail";
  status: "connected" | "expired" | "disconnected";
  accountEmail?: string;
  lastSyncedAt?: string;
  lastSyncError?: string;
}

export interface SourceEntryView {
  source: SourcePlatform;
  label: string;
  connectable: boolean;
  status: SourceDisplayStatus;
  accountEmail?: string;
  lastSyncedAt?: string;
  lastSyncError?: string;
  quickPasteHref?: string;
}

export interface SourcesView {
  userId: string;
  gmail: GmailSourceView;
  sources: SourceEntryView[];
  filteredCount: number;
}

export interface DisconnectSourceResult {
  ok: boolean;
  source: SourcePlatform;
  disconnected: boolean;
  revokedAtProvider: boolean;
  error?: string;
}

export type LiveSubjectsStatus =
  | "loaded"
  | "not_applicable"
  | "disconnected"
  | "expired"
  | "unavailable";

export interface FilteredNoticeViewItem {
  id: string;
  noticeKey: string;
  source: SourcePlatform;
  viaQuickPaste: boolean;
  sentAt: string;
  reason: FilteredReason;
  reasonLabel: string;
  liveSubject?: string;
  webUrl?: string;
}

export interface FilteredNoticesView {
  userId: string;
  items: FilteredNoticeViewItem[];
  gmailStatus: "connected" | "expired" | "disconnected";
  liveSubjectsStatus: LiveSubjectsStatus;
  liveSubjectsError?: string;
}

export interface CoreConfig {
  demoAiLimit?: number;
}
