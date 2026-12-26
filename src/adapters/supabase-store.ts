import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Store, StorePingResult } from "@/core/ports";
import type {
  Citation,
  ConnectionRecord,
  ConnectionStatus,
  DismissedUpdateSignature,
  FieldTimestamp,
  FieldTimestampKey,
  FilteredNoticeRecord,
  FilteredReason,
  PendingUpdate,
  PriorityLevel,
  ProcessedNoticeRecord,
  PushSubscriptionRecord,
  ReviewReason,
  ScheduleItem,
  ScheduleKind,
  ScheduleStatus,
  SourcePlatform,
  SplitBlock,
  UserRecord,
} from "@/core/types";

interface DbUserRow {
  id: string;
  google_sub: string | null;
  email: string | null;
  name: string | null;
  is_demo: boolean;
  demo_ai_calls: number;
  created_at: string;
}

interface DbConnectionRow {
  id: string;
  user_id: string;
  source: SourcePlatform;
  account_email: string;
  status: ConnectionStatus;
  encrypted_refresh_token: string;
  encrypted_access_token: string | null;
  token_expires_at: string | null;
  last_synced_at: string | null;
  last_sync_error: string | null;
  sync_locked_until: string | null;
}

interface DbScheduleItemRow {
  id: string;
  user_id: string;
  kind: ScheduleKind;
  status: ScheduleStatus;
  title: string;
  course: string | null;
  date: string | null;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  priority: PriorityLevel;
  is_cancelled: boolean;
  is_recurring: boolean;
  is_new: boolean;
  draft_change_note: string | null;
  review_reasons: ReviewReason[] | null;
  citations: Citation[] | null;
  field_timestamps: Partial<Record<FieldTimestampKey, FieldTimestamp>> | null;
  pending_update: PendingUpdate | null;
  dismissed_updates: DismissedUpdateSignature[] | null;
  created_at: string;
  updated_at: string;
}

interface DbFilteredNoticeRow {
  id: string;
  user_id: string;
  notice_key: string;
  source: SourcePlatform;
  external_id: string;
  sent_at: string;
  reason: FilteredReason;
  web_url: string | null;
}

interface DbSplitBlockRow {
  user_id: string;
  item_id: string;
  notice_key: string;
}

interface DbPushSubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

function mapUser(row: DbUserRow): UserRecord {
  return {
    id: row.id,
    googleSub: row.google_sub ?? undefined,
    email: row.email ?? undefined,
    name: row.name ?? undefined,
    isDemo: row.is_demo,
    demoAiCalls: row.demo_ai_calls,
    createdAt: row.created_at,
  };
}

function mapConnection(row: DbConnectionRow): ConnectionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    source: row.source,
    accountEmail: row.account_email,
    status: row.status,
    encryptedRefreshToken: row.encrypted_refresh_token,
    encryptedAccessToken: row.encrypted_access_token ?? undefined,
    tokenExpiresAt: row.token_expires_at ?? undefined,
    lastSyncedAt: row.last_synced_at ?? undefined,
    lastSyncError: row.last_sync_error ?? undefined,
    syncLockedUntil: row.sync_locked_until ?? undefined,
  };
}

function mapItem(row: DbScheduleItemRow): ScheduleItem {
  return {
    id: row.id,
    userId: row.user_id,
    kind: row.kind,
    status: row.status,
    title: row.title,
    course: row.course ?? undefined,
    date: row.date ?? undefined,
    startTime: row.start_time ?? undefined,
    endTime: row.end_time ?? undefined,
    location: row.location ?? undefined,
    priority: row.priority,
    isCancelled: row.is_cancelled,
    isRecurring: row.is_recurring,
    isNew: row.is_new,
    draftChangeNote: row.draft_change_note ?? undefined,
    reviewReasons: row.review_reasons ?? [],
    citations: row.citations ?? [],
    fieldTimestamps: row.field_timestamps ?? {},
    pendingUpdate: row.pending_update ?? undefined,
    dismissedUpdates: row.dismissed_updates ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SupabaseStore implements Store {
  private readonly client: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.client = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  async ping(): Promise<StorePingResult> {
    const timestamp = new Date().toISOString();
    try {
      const { data, error } = await this.client
        .from("app_meta")
        .select("value")
        .eq("key", "schema_version")
        .maybeSingle();

      if (error) {
        return {
          ok: false,
          storageMode: "supabase",
          schemaVersion: null,
          timestamp,
          error: error.message,
        };
      }

      return {
        ok: true,
        storageMode: "supabase",
        schemaVersion: typeof data?.value === "string" ? data.value : null,
        timestamp,
      };
    } catch (err) {
      return {
        ok: false,
        storageMode: "supabase",
        schemaVersion: null,
        timestamp,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async getUser(userId: string): Promise<UserRecord | null> {
    const { data, error } = await this.client
      .from("users")
      .select("*")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapUser(data as DbUserRow) : null;
  }

  async upsertUser(user: UserRecord): Promise<void> {
    const { error } = await this.client.from("users").upsert({
      id: user.id,
      google_sub: user.googleSub ?? null,
      email: user.email ?? null,
      name: user.name ?? null,
      is_demo: user.isDemo,
      demo_ai_calls: user.demoAiCalls,
      created_at: user.createdAt,
    });
    if (error) throw new Error(error.message);
  }

  async incrementDemoAiCalls(
    userId: string,
    limit: number
  ): Promise<{ allowed: boolean; count: number }> {
    const { data, error } = await this.client.rpc("increment_demo_ai_calls", {
      p_user_id: userId,
      p_limit: limit,
    });
    if (error) throw new Error(error.message);
    const row = Array.isArray(data) ? data[0] : data;
    return {
      allowed: Boolean(row?.allowed),
      count: Number(row?.count ?? limit),
    };
  }

  async getConnections(userId: string): Promise<ConnectionRecord[]> {
    const { data, error } = await this.client
      .from("connections")
      .select("*")
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as DbConnectionRow[]).map(mapConnection);
  }

  async listActiveConnections(): Promise<ConnectionRecord[]> {
    const { data, error } = await this.client
      .from("connections")
      .select("*")
      .eq("status", "active");
    if (error) throw new Error(error.message);
    return ((data ?? []) as DbConnectionRow[]).map(mapConnection);
  }

  async upsertConnection(conn: ConnectionRecord): Promise<void> {
    const { error } = await this.client.from("connections").upsert({
      id: conn.id,
      user_id: conn.userId,
      source: conn.source,
      account_email: conn.accountEmail,
      status: conn.status,
      encrypted_refresh_token: conn.encryptedRefreshToken,
      encrypted_access_token: conn.encryptedAccessToken ?? null,
      token_expires_at: conn.tokenExpiresAt ?? null,
      last_synced_at: conn.lastSyncedAt ?? null,
      last_sync_error: conn.lastSyncError ?? null,
      sync_locked_until: conn.syncLockedUntil ?? null,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  }

  async deleteConnection(userId: string, source: SourcePlatform): Promise<void> {
    const { error } = await this.client
      .from("connections")
      .delete()
      .eq("user_id", userId)
      .eq("source", source);
    if (error) throw new Error(error.message);
  }

  async acquireSyncLock(
    connectionId: string,
    ttlMs: number,
    now: Date
  ): Promise<boolean> {
    const { data, error } = await this.client.rpc(
      "acquire_connection_sync_lock",
      {
        p_connection_id: connectionId,
        p_ttl_ms: ttlMs,
        p_now: now.toISOString(),
      }
    );
    if (error) throw new Error(error.message);
    return Boolean(data);
  }

  async releaseSyncLock(connectionId: string): Promise<void> {
    const { error } = await this.client
      .from("connections")
      .update({
        sync_locked_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", connectionId);
    if (error) throw new Error(error.message);
  }

  async listItems(userId: string): Promise<ScheduleItem[]> {
    const { data, error } = await this.client
      .from("schedule_items")
      .select("*")
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as DbScheduleItemRow[]).map(mapItem);
  }

  async getItem(userId: string, itemId: string): Promise<ScheduleItem | null> {
    const { data, error } = await this.client
      .from("schedule_items")
      .select("*")
      .eq("user_id", userId)
      .eq("id", itemId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapItem(data as DbScheduleItemRow) : null;
  }

  async saveItems(userId: string, items: ScheduleItem[]): Promise<void> {
    if (items.length === 0) return;
    const rows = items.map((item) => ({
      id: item.id,
      user_id: userId,
      kind: item.kind,
      status: item.status,
      title: item.title,
      course: item.course ?? null,
      date: item.date ?? null,
      start_time: item.startTime ?? null,
      end_time: item.endTime ?? null,
      location: item.location ?? null,
      priority: item.priority,
      is_cancelled: item.isCancelled,
      is_recurring: item.isRecurring,
      is_new: item.isNew,
      draft_change_note: item.draftChangeNote ?? null,
      review_reasons: item.reviewReasons,
      citations: item.citations,
      field_timestamps: item.fieldTimestamps,
      pending_update: item.pendingUpdate ?? null,
      dismissed_updates: item.dismissedUpdates,
      created_at: item.createdAt,
      updated_at: item.updatedAt,
    }));
    const { error } = await this.client.from("schedule_items").upsert(rows);
    if (error) throw new Error(error.message);
  }

  async hasProcessedNotice(
    userId: string,
    noticeKey: string
  ): Promise<boolean> {
    const { data, error } = await this.client
      .from("processed_notices")
      .select("notice_key")
      .eq("user_id", userId)
      .eq("notice_key", noticeKey)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return Boolean(data);
  }

  async markNoticeProcessed(
    userId: string,
    record: ProcessedNoticeRecord
  ): Promise<void> {
    const { error } = await this.client.from("processed_notices").upsert({
      user_id: userId,
      notice_key: record.noticeKey,
      source: record.source,
      external_id: record.externalId,
      sent_at: record.sentAt,
      outcome: record.outcome,
    });
    if (error) throw new Error(error.message);
  }

  async listFilteredNotices(userId: string): Promise<FilteredNoticeRecord[]> {
    const { data, error } = await this.client
      .from("filtered_notices")
      .select("*")
      .eq("user_id", userId)
      .order("sent_at", { ascending: false });
    if (error) throw new Error(error.message);
    return ((data ?? []) as DbFilteredNoticeRow[]).map((row) => ({
      id: row.id,
      userId: row.user_id,
      noticeKey: row.notice_key,
      source: row.source,
      externalId: row.external_id,
      sentAt: row.sent_at,
      reason: row.reason,
      webUrl: row.web_url ?? undefined,
    }));
  }

  async addFilteredNotice(record: FilteredNoticeRecord): Promise<void> {
    const { error } = await this.client.from("filtered_notices").upsert(
      {
        id: record.id,
        user_id: record.userId,
        notice_key: record.noticeKey,
        source: record.source,
        external_id: record.externalId,
        sent_at: record.sentAt,
        reason: record.reason,
        web_url: record.webUrl ?? null,
      },
      { onConflict: "user_id,notice_key" }
    );
    if (error) throw new Error(error.message);
  }

  async getRetryCount(userId: string, noticeKey: string): Promise<number> {
    const { data, error } = await this.client
      .from("notice_retries")
      .select("attempts")
      .eq("user_id", userId)
      .eq("notice_key", noticeKey)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return Number(data?.attempts ?? 0);
  }

  async incrementRetryCount(
    userId: string,
    noticeKey: string,
    lastError: string
  ): Promise<number> {
    const current = await this.getRetryCount(userId, noticeKey);
    const next = current + 1;
    const { error } = await this.client.from("notice_retries").upsert({
      user_id: userId,
      notice_key: noticeKey,
      attempts: next,
      last_error: lastError,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return next;
  }

  async clearRetryCount(userId: string, noticeKey: string): Promise<void> {
    const { error } = await this.client
      .from("notice_retries")
      .delete()
      .eq("user_id", userId)
      .eq("notice_key", noticeKey);
    if (error) throw new Error(error.message);
  }

  async listSplitBlocks(userId: string): Promise<SplitBlock[]> {
    const { data, error } = await this.client
      .from("split_blocks")
      .select("user_id, item_id, notice_key")
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as DbSplitBlockRow[]).map((row) => ({
      userId: row.user_id,
      itemId: row.item_id,
      noticeKey: row.notice_key,
    }));
  }

  async addSplitBlock(block: SplitBlock): Promise<void> {
    const { error } = await this.client.from("split_blocks").upsert({
      user_id: block.userId,
      item_id: block.itemId,
      notice_key: block.noticeKey,
    });
    if (error) throw new Error(error.message);
  }

  async listPushSubscriptions(
    userId: string
  ): Promise<PushSubscriptionRecord[]> {
    const { data, error } = await this.client
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as DbPushSubRow[]).map((row) => ({
      id: row.id,
      userId: row.user_id,
      endpoint: row.endpoint,
      p256dh: row.p256dh,
      auth: row.auth,
    }));
  }

  async savePushSubscription(sub: PushSubscriptionRecord): Promise<void> {
    // A browser endpoint belongs to whoever enabled push on it last.
    const { error: releaseError } = await this.client
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", sub.endpoint)
      .neq("user_id", sub.userId);
    if (releaseError) throw new Error(releaseError.message);

    const { error } = await this.client.from("push_subscriptions").upsert(
      {
        id: sub.id,
        user_id: sub.userId,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
      },
      { onConflict: "user_id,endpoint" }
    );
    if (error) throw new Error(error.message);
  }

  async deletePushSubscription(
    userId: string,
    endpoint: string
  ): Promise<void> {
    const { error } = await this.client
      .from("push_subscriptions")
      .delete()
      .eq("user_id", userId)
      .eq("endpoint", endpoint);
    if (error) throw new Error(error.message);
  }
}
