import { createUniFlowCore, type UniFlowCore } from "@/core/engine";
import type {
  AiReader,
  Clock,
  NoticeSource,
  PushSender,
  Store,
} from "@/core/ports";
import { makeNoticeKey } from "@/core/rules";
import type { AiBatchOutput, RawNotice } from "@/core/types";
import { isTokenEncryptionConfigured } from "./crypto";
import { DEFAULT_GEMINI_MODEL, GeminiAiReader } from "./gemini-reader";
import { GmailNoticeSource } from "./gmail-source";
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

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function getGoogleOAuthConfig(
  requestOrigin?: string
): GoogleOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const configuredRedirect = process.env.GOOGLE_REDIRECT_URI?.trim();
  const appUrl = process.env.APP_URL?.trim()?.replace(/\/+$/, "");
  const baseOrigin = appUrl || requestOrigin?.replace(/\/+$/, "") || "";
  const redirectUri =
    configuredRedirect ||
    (baseOrigin ? `${baseOrigin}/api/auth/gmail/callback` : "");

  if (!redirectUri) return null;

  return { clientId, clientSecret, redirectUri };
}

export function createServerNoticeSource(store: Store): NoticeSource {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || !isTokenEncryptionConfigured()) {
    return new UnconfiguredNoticeSource();
  }

  return new GmailNoticeSource({
    clientId,
    clientSecret,
    isAlreadyProcessed: async (userId, externalId) =>
      store.hasProcessedNotice(userId, makeNoticeKey("gmail", externalId)),
    onTokenRefreshed: async ({
      connectionId,
      encryptedAccessToken,
      tokenExpiresAt,
    }) => {
      const active = await store.listActiveConnections();
      const target = active.find((c) => c.id === connectionId);
      if (target) {
        await store.upsertConnection({
          ...target,
          encryptedAccessToken,
          tokenExpiresAt,
        });
      }
    },
  });
}

export function getServerCore(): UniFlowCore {
  const store = createServerStore();
  return createUniFlowCore(
    {
      noticeSource: createServerNoticeSource(store),
      aiReader: createServerAiReader(),
      store,
      pushSender: new UnconfiguredPushSender(),
      clock: new SystemClock(),
    },
    { demoAiLimit: getDemoAiLimit() }
  );
}
