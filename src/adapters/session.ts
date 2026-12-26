import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { Store } from "@/core/ports";
import type { UserRecord } from "@/core/types";
import { createServerStore, getDemoAiLimit } from "./runtime";

export const SESSION_COOKIE_NAME = "uniflow_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

interface SessionPayload {
  userId: string;
  isDemo: boolean;
  issuedAt: number;
}

export interface ServerSessionInfo {
  userId: string;
  isDemo: boolean;
  demoAiCalls: number;
  demoAiLimit: number;
  remainingDemoAiCalls: number;
}

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  return "uniflow-local-dev-session-secret-change-in-production";
}

function signPayload(encodedPayload: string): string {
  return createHmac("sha256", getSigningSecret())
    .update(encodedPayload)
    .digest("base64url");
}

export function encodeSessionToken(payload: SessionPayload): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function decodeSessionToken(token: string): SessionPayload | null {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = signPayload(encodedPayload);

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<SessionPayload>;
    if (
      typeof parsed.userId !== "string" ||
      parsed.userId.length === 0 ||
      typeof parsed.isDemo !== "boolean" ||
      typeof parsed.issuedAt !== "number"
    ) {
      return null;
    }
    return {
      userId: parsed.userId,
      isDemo: parsed.isDemo,
      issuedAt: parsed.issuedAt,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(user: UserRecord): Promise<void> {
  const cookieStore = await cookies();
  const token = encodeSessionToken({
    userId: user.id,
    isDemo: user.isDemo,
    issuedAt: Date.now(),
  });

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getServerSession(
  store?: Store
): Promise<ServerSessionInfo | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;

  const payload = decodeSessionToken(raw);
  if (!payload) return null;

  const activeStore = store ?? createServerStore();
  const user = await activeStore.getUser(payload.userId);
  if (!user) return null;

  const demoAiLimit = getDemoAiLimit();
  return {
    userId: user.id,
    isDemo: user.isDemo,
    demoAiCalls: user.demoAiCalls,
    demoAiLimit,
    remainingDemoAiCalls: Math.max(0, demoAiLimit - user.demoAiCalls),
  };
}
