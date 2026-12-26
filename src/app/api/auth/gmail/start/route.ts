import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { isTokenEncryptionConfigured } from "@/adapters/crypto";
import { buildGmailAuthUrl } from "@/adapters/gmail-source";
import { getGoogleOAuthConfig } from "@/adapters/runtime";

export const dynamic = "force-dynamic";

const OAUTH_STATE_COOKIE = "uniflow_oauth_state";
const OAUTH_STATE_MAX_AGE_SECONDS = 60 * 10; // 10 minutes

function getAppOrigin(request: NextRequest): string {
  const configured = process.env.APP_URL?.trim()?.replace(/\/+$/, "");
  return configured || request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const appOrigin = getAppOrigin(request);
  const oauthConfig = getGoogleOAuthConfig(appOrigin);

  if (!oauthConfig || !isTokenEncryptionConfigured()) {
    const missingItems: string[] = [];
    if (!process.env.GOOGLE_CLIENT_ID?.trim()) missingItems.push("GOOGLE_CLIENT_ID");
    if (!process.env.GOOGLE_CLIENT_SECRET?.trim()) missingItems.push("GOOGLE_CLIENT_SECRET");
    if (!isTokenEncryptionConfigured()) missingItems.push("TOKEN_ENCRYPTION_KEY");

    const wantsJson = request.headers
      .get("accept")
      ?.includes("application/json");
    if (wantsJson) {
      return NextResponse.json(
        {
          error:
            "Chưa cấu hình đầy đủ Google OAuth hoặc khóa mã hóa token trên máy chủ.",
          missing: missingItems,
        },
        { status: 503 }
      );
    }

    const fallbackUrl = new URL("/", appOrigin);
    fallbackUrl.searchParams.set("auth_error", "not_configured");
    return NextResponse.redirect(fallbackUrl);
  }

  const state = randomBytes(24).toString("base64url");
  const cookieStore = await cookies();
  cookieStore.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: OAUTH_STATE_MAX_AGE_SECONDS,
  });

  const authUrl = buildGmailAuthUrl({
    clientId: oauthConfig.clientId,
    redirectUri: oauthConfig.redirectUri,
    state,
  });

  return NextResponse.redirect(authUrl);
}
