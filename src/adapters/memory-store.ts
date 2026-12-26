import type { Store, StorePingResult } from "@/core/ports";
import type {
  ConnectionRecord,
  FilteredNoticeRecord,
  ProcessedNoticeRecord,
  PushSubscriptionRecord,
  ScheduleItem,
  SourcePlatform,
  SplitBlock,
  UserRecord,
} from "@/core/types";

export interface MemoryStoreOptions {
  schemaVersion?: string;
  shouldFailPing?: boolean;
  pingError?: string;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

export class MemoryStore implements Store {
  private readonly schemaVersion: string;
  private readonly shouldFailPing: boolean;
  private readonly pingError: string;

  private readonly users = new Map<string, UserRecord>();
  private readonly connections = new Map<string, ConnectionRecord>();
  private readonly items = new Map<string, Map<string, ScheduleItem>>();
  private readonly processedNotices = new Map<
    string,
    Map<string, ProcessedNoticeRecord>
  >();
  private readonly filteredNotices = new Map<
    string,
    Map<string, FilteredNoticeRecord>
  >();
  private readonly retryCounts = new Map<
    string,
    { attempts: number; lastError: string }
  >();
  private readonly splitBlocks = new Map<string, SplitBlock[]>();
  private readonly pushSubscriptions = new Map<
    string,
    Map<string, PushSubscriptionRecord>
  >();

  constructor(options: MemoryStoreOptions = {}) {
    this.schemaVersion = options.schemaVersion ?? "0001";
    this.shouldFailPing = options.shouldFailPing ?? false;
    this.pingError = options.pingError ?? "Memory store unavailable";
  }

  async ping(): Promise<StorePingResult> {
    if (this.shouldFailPing) {
      return {
        ok: false,
        storageMode: "memory",
        schemaVersion: null,
        timestamp: new Date().toISOString(),
        error: this.pingError,
      };
    }

    return {
      ok: true,
      storageMode: "memory",
      schemaVersion: this.schemaVersion,
      timestamp: new Date().toISOString(),
    };
  }

  async getUser(userId: string): Promise<UserRecord | null> {
    const user = this.users.get(userId);
    return user ? clone(user) : null;
  }

  async upsertUser(user: UserRecord): Promise<void> {
    this.users.set(user.id, clone(user));
  }

  async incrementDemoAiCalls(
    userId: string,
    limit: number
  ): Promise<{ allowed: boolean; count: number }> {
    const user = this.users.get(userId);
    if (!user) {
      return { allowed: false, count: limit };
    }
    if (user.demoAiCalls >= limit) {
      return { allowed: false, count: user.demoAiCalls };
    }
    user.demoAiCalls += 1;
    return { allowed: true, count: user.demoAiCalls };
  }

  async getConnections(userId: string): Promise<ConnectionRecord[]> {
    const result: ConnectionRecord[] = [];
    for (const conn of this.connections.values()) {
      if (conn.userId === userId) {
        result.push(clone(conn));
      }
    }
    return result;
  }

  async listActiveConnections(): Promise<ConnectionRecord[]> {
    const result: ConnectionRecord[] = [];
    for (const conn of this.connections.values()) {
      if (conn.status === "active") {
        result.push(clone(conn));
      }
    }
    return result;
  }

  async upsertConnection(conn: ConnectionRecord): Promise<void> {
    this.connections.set(conn.id, clone(conn));
  }

  async deleteConnection(userId: string, source: SourcePlatform): Promise<void> {
    for (const [id, conn] of this.connections.entries()) {
      if (conn.userId === userId && conn.source === source) {
        this.connections.delete(id);
      }
    }
  }

  async acquireSyncLock(
    connectionId: string,
    ttlMs: number,
    now: Date
  ): Promise<boolean> {
    const conn = this.connections.get(connectionId);
    if (!conn) return false;
    if (conn.syncLockedUntil && new Date(conn.syncLockedUntil) > now) {
      return false;
    }
    conn.syncLockedUntil = new Date(now.getTime() + ttlMs).toISOString();
    return true;
  }

  async releaseSyncLock(connectionId: string): Promise<void> {
    const conn = this.connections.get(connectionId);
    if (conn) {
      conn.syncLockedUntil = undefined;
    }
  }

  async listItems(userId: string): Promise<ScheduleItem[]> {
    const userMap = this.items.get(userId);
    if (!userMap) return [];
    return Array.from(userMap.values()).map((item) => clone(item));
  }

  async getItem(userId: string, itemId: string): Promise<ScheduleItem | null> {
    const item = this.items.get(userId)?.get(itemId);
    return item ? clone(item) : null;
  }

  async saveItems(userId: string, items: ScheduleItem[]): Promise<void> {
    let userMap = this.items.get(userId);
    if (!userMap) {
      userMap = new Map<string, ScheduleItem>();
      this.items.set(userId, userMap);
    }
    for (const item of items) {
      userMap.set(item.id, clone(item));
    }
  }

  async hasProcessedNotice(
    userId: string,
    noticeKey: string
  ): Promise<boolean> {
    return this.processedNotices.get(userId)?.has(noticeKey) ?? false;
  }

  async markNoticeProcessed(
    userId: string,
    record: ProcessedNoticeRecord
  ): Promise<void> {
    let userMap = this.processedNotices.get(userId);
    if (!userMap) {
      userMap = new Map<string, ProcessedNoticeRecord>();
      this.processedNotices.set(userId, userMap);
    }
    userMap.set(record.noticeKey, clone(record));
  }

  async listFilteredNotices(userId: string): Promise<FilteredNoticeRecord[]> {
    const userMap = this.filteredNotices.get(userId);
    if (!userMap) return [];
    return Array.from(userMap.values())
      .map((r) => clone(r))
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  }

  async addFilteredNotice(record: FilteredNoticeRecord): Promise<void> {
    let userMap = this.filteredNotices.get(record.userId);
    if (!userMap) {
      userMap = new Map<string, FilteredNoticeRecord>();
      this.filteredNotices.set(record.userId, userMap);
    }
    userMap.set(record.noticeKey, clone(record));
  }

  async getRetryCount(userId: string, noticeKey: string): Promise<number> {
    return this.retryCounts.get(`${userId}::${noticeKey}`)?.attempts ?? 0;
  }

  async incrementRetryCount(
    userId: string,
    noticeKey: string,
    error: string
  ): Promise<number> {
    const key = `${userId}::${noticeKey}`;
    const next = (this.retryCounts.get(key)?.attempts ?? 0) + 1;
    this.retryCounts.set(key, { attempts: next, lastError: error });
    return next;
  }

  async clearRetryCount(userId: string, noticeKey: string): Promise<void> {
    this.retryCounts.delete(`${userId}::${noticeKey}`);
  }

  async listSplitBlocks(userId: string): Promise<SplitBlock[]> {
    return clone(this.splitBlocks.get(userId) ?? []);
  }

  async addSplitBlock(block: SplitBlock): Promise<void> {
    const list = this.splitBlocks.get(block.userId) ?? [];
    const exists = list.some(
      (b) => b.itemId === block.itemId && b.noticeKey === block.noticeKey
    );
    if (!exists) {
      list.push(clone(block));
      this.splitBlocks.set(block.userId, list);
    }
  }

  async listPushSubscriptions(
    userId: string
  ): Promise<PushSubscriptionRecord[]> {
    const userMap = this.pushSubscriptions.get(userId);
    if (!userMap) return [];
    return Array.from(userMap.values()).map((sub) => clone(sub));
  }

  async savePushSubscription(sub: PushSubscriptionRecord): Promise<void> {
    // A browser endpoint belongs to whoever enabled push on it last.
    for (const [ownerId, subs] of this.pushSubscriptions) {
      if (ownerId !== sub.userId) subs.delete(sub.endpoint);
    }
    let userMap = this.pushSubscriptions.get(sub.userId);
    if (!userMap) {
      userMap = new Map<string, PushSubscriptionRecord>();
      this.pushSubscriptions.set(sub.userId, userMap);
    }
    userMap.set(sub.endpoint, clone(sub));
  }

  async deletePushSubscription(
    userId: string,
    endpoint: string
  ): Promise<void> {
    this.pushSubscriptions.get(userId)?.delete(endpoint);
  }
}
