import type {
  AiBatchOutput,
  ConnectionRecord,
  ExistingItemSummary,
  FilteredNoticeRecord,
  ProcessedNoticeRecord,
  PushPayload,
  PushSubscriptionRecord,
  RawNotice,
  ScheduleItem,
  SourcePlatform,
  SplitBlock,
  UserRecord,
} from "./types";

export interface Clock {
  now(): Date;
}

export interface NoticeSource {
  fetchNotices(
    connection: ConnectionRecord,
    opts: { since?: Date; limit: number; isInitial: boolean }
  ): Promise<{ notices: RawNotice[]; nextCursor?: string }>;
  fetchLiveSubjects(
    connection: ConnectionRecord,
    externalIds: string[]
  ): Promise<Record<string, { subject?: string; webUrl?: string }>>;
  revokeAccess(connection: ConnectionRecord): Promise<void>;
}

export interface AiReader {
  extractBatch(input: {
    notices: RawNotice[];
    existingItems: ExistingItemSummary[];
    nowIso: string;
  }): Promise<AiBatchOutput>;
}

export interface PushSender {
  send(
    subscription: PushSubscriptionRecord,
    payload: PushPayload
  ): Promise<{ ok: boolean; gone?: boolean; error?: string }>;
}

export interface StorePingResult {
  ok: boolean;
  storageMode: "supabase" | "memory";
  schemaVersion: string | null;
  timestamp: string;
  error?: string;
}

export interface Store {
  ping(): Promise<StorePingResult>;

  // Users / demo sessions
  getUser(userId: string): Promise<UserRecord | null>;
  upsertUser(user: UserRecord): Promise<void>;
  incrementDemoAiCalls(
    userId: string,
    limit: number
  ): Promise<{ allowed: boolean; count: number }>;

  // Connections & sync lock
  getConnections(userId: string): Promise<ConnectionRecord[]>;
  listActiveConnections(): Promise<ConnectionRecord[]>;
  upsertConnection(conn: ConnectionRecord): Promise<void>;
  deleteConnection(userId: string, source: SourcePlatform): Promise<void>;
  acquireSyncLock(
    connectionId: string,
    ttlMs: number,
    now: Date
  ): Promise<boolean>;
  releaseSyncLock(connectionId: string): Promise<void>;

  // Schedule items
  listItems(userId: string): Promise<ScheduleItem[]>;
  getItem(userId: string, itemId: string): Promise<ScheduleItem | null>;
  saveItems(userId: string, items: ScheduleItem[]): Promise<void>;

  // Processed / Filtered / Retry notices (NEVER stores subject/body)
  hasProcessedNotice(userId: string, noticeKey: string): Promise<boolean>;
  markNoticeProcessed(
    userId: string,
    record: ProcessedNoticeRecord
  ): Promise<void>;
  listFilteredNotices(userId: string): Promise<FilteredNoticeRecord[]>;
  addFilteredNotice(record: FilteredNoticeRecord): Promise<void>;
  getRetryCount(userId: string, noticeKey: string): Promise<number>;
  incrementRetryCount(
    userId: string,
    noticeKey: string,
    error: string
  ): Promise<number>;
  clearRetryCount(userId: string, noticeKey: string): Promise<void>;

  // Split memory
  listSplitBlocks(userId: string): Promise<SplitBlock[]>;
  addSplitBlock(block: SplitBlock): Promise<void>;

  // Push subscriptions
  listPushSubscriptions(userId: string): Promise<PushSubscriptionRecord[]>;
  savePushSubscription(sub: PushSubscriptionRecord): Promise<void>;
  deletePushSubscription(userId: string, endpoint: string): Promise<void>;
}

export interface CoreDependencies {
  noticeSource: NoticeSource;
  aiReader: AiReader;
  store: Store;
  pushSender: PushSender;
  clock: Clock;
}
