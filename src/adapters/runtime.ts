import { createUniFlowCore, type UniFlowCore } from "@/core/engine";
import type {
  AiReader,
  Clock,
  NoticeSource,
  PushSender,
  Store,
} from "@/core/ports";
import type { AiBatchOutput, RawNotice } from "@/core/types";
import { MemoryStore } from "./memory-store";
import { SupabaseStore } from "./supabase-store";

class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

class UnconfiguredNoticeSource implements NoticeSource {
  async fetchNotices(): Promise<{ notices: RawNotice[]; nextCursor?: string }> {
    throw new Error("Chưa cấu hình nguồn thông báo trên máy chủ.");
  }
  async fetchLiveSubjects(): Promise<
    Record<string, { subject?: string; webUrl?: string }>
  > {
    return {};
  }
  async revokeAccess(): Promise<void> {
    // No-op until Gmail OAuth adapter is wired in Ticket #13/#14.
  }
}

class UnconfiguredAiReader implements AiReader {
  async extractBatch(): Promise<AiBatchOutput> {
    throw new Error("Chưa cấu hình bộ đọc AI trên máy chủ.");
  }
}

class UnconfiguredPushSender implements PushSender {
  async send() {
    return { ok: false, error: "Chưa cấu hình khóa VAPID trên máy chủ." };
  }
}

const globalForUniFlow = globalThis as unknown as {
  __uniflowMemoryStore?: MemoryStore;
};

export function createServerStore(): Store {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (url && serviceRoleKey) {
    return new SupabaseStore(url, serviceRoleKey);
  }

  if (!globalForUniFlow.__uniflowMemoryStore) {
    globalForUniFlow.__uniflowMemoryStore = new MemoryStore({
      schemaVersion: "0001",
    });
  }
  return globalForUniFlow.__uniflowMemoryStore;
}

export function getServerCore(): UniFlowCore {
  return createUniFlowCore({
    noticeSource: new UnconfiguredNoticeSource(),
    aiReader: new UnconfiguredAiReader(),
    store: createServerStore(),
    pushSender: new UnconfiguredPushSender(),
    clock: new SystemClock(),
  });
}
