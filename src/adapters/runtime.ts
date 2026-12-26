import { createUniFlowCore, type UniFlowCore } from "@/core/engine";
import type {
  AiReader,
  Clock,
  NoticeSource,
  PushSender,
  Store,
} from "@/core/ports";
import type { AiBatchOutput, RawNotice } from "@/core/types";
import { DEFAULT_GEMINI_MODEL, GeminiAiReader } from "./gemini-reader";
import { MemoryStore } from "./memory-store";
import { SupabaseStore } from "./supabase-store";

const DEFAULT_DEMO_AI_LIMIT = 10;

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
    throw new Error(
      "Chưa cấu hình khóa GEMINI_API_KEY trên máy chủ để đọc thông báo."
    );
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

export function getDemoAiLimit(): number {
  const parsed = Number(process.env.DEMO_AI_LIMIT);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.floor(parsed);
  }
  return DEFAULT_DEMO_AI_LIMIT;
}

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

export function createServerAiReader(): AiReader {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return new UnconfiguredAiReader();
  }
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return new GeminiAiReader({ apiKey, model });
}

export function getServerCore(): UniFlowCore {
  return createUniFlowCore(
    {
      noticeSource: new UnconfiguredNoticeSource(),
      aiReader: createServerAiReader(),
      store: createServerStore(),
      pushSender: new UnconfiguredPushSender(),
      clock: new SystemClock(),
    },
    { demoAiLimit: getDemoAiLimit() }
  );
}
