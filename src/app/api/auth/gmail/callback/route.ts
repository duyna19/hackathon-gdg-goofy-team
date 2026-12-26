import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { encryptToken, isTokenEncryptionConfigured } from "@/adapters/crypto";
import {
  exchangeGoogleAuthCode,
  fetchGoogleUserProfile,
  hasGmailReadonlyScope,
  revokeGoogleToken,
} from "@/adapters/gmail-source";
import {
  createServerStore,
  getGoogleOAuthConfig,
  getServerCore,
} from "@/adapters/runtime";
import { setSessionCookie } from "@/adapters/session";

export const dynamic = "force-dynamic";

const OAUTH_STATE_COOKIE = "uniflow_oauth_state";

function getAppOrigin(request: NextRequest): string {
  const configured = process.env.APP_URL?.trim()?.replace(/\/+$/, "");
  return configured || request.nextUrl.origin;
}

function redirectWithAuthError(appOrigin: string, code: string): NextResponse {
  const url = new URL("/", appOrigin);
  url.searchParams.set("auth_error", code);
  return NextResponse.redirect(url);
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function GET(request: NextRequest) {
  const appOrigin = getAppOrigin(request);
  const oauthConfig = getGoogleOAuthConfig(appOrigin);

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  cookieStore.delete(OAUTH_STATE_COOKIE);

  if (!oauthConfig || !isTokenEncryptionConfigured()) {
    return redirectWithAuthError(appOrigin, "not_configured");
  }

  const oauthError = request.nextUrl.searchParams.get("error");
  if (oauthError) {
    return redirectWithAuthError(appOrigin, "denied");
  }

  const code = request.nextUrl.searchParams.get("code");
  const returnedState = request.nextUrl.searchParams.get("state");
  if (
    !code ||
    !returnedState ||
    !expectedState ||
    !safeEqual(returnedState, expectedState)
  ) {
    return redirectWithAuthError(appOrigin, "invalid_state");
  }

  try {
    const tokenData = await exchangeGoogleAuthCode({
      code,
      clientId: oauthConfig.clientId,
      clientSecret: oauthConfig.clientSecret,
      redirectUri: oauthConfig.redirectUri,
    });

    // Strictly verify gmail.readonly was granted (user can uncheck granular scopes on Google consent screen)
    if (!hasGmailReadonlyScope(tokenData.scope)) {
      const tokenToRevoke = tokenData.refresh_token ?? tokenData.access_token;
      if (tokenToRevoke) {
        await revokeGoogleToken(tokenToRevoke).catch(() => {});
      }
      return redirectWithAuthError(appOrigin, "missing_gmail_scope");
    }

    const profile = await fetchGoogleUserProfile(tokenData.access_token);
    const store = createServerStore();
    const existingConnections = await store.getConnections(
      `google_${profile.sub}`
    );
    const existingGmail = existingConnections.find((c) => c.source === "gmail");

    let encryptedRefreshToken: string;
    if (tokenData.refresh_token) {
      encryptedRefreshToken = encryptToken(tokenData.refresh_token);
    } else if (existingGmail?.encryptedRefreshToken) {
      encryptedRefreshToken = existingGmail.encryptedRefreshToken;
    } else {
      return redirectWithAuthError(appOrigin, "missing_refresh_token");
    }

    const encryptedAccessToken = encryptToken(tokenData.access_token);
    const tokenExpiresAt = tokenData.expires_in
      ? new Date(Date.now() + tokenData.expires_in * 1000).toISOString()
      : undefined;

    const core = getServerCore();
    const { user } = await core.connectGmailAccount({
      googleSub: profile.sub,
      email: profile.email,
      name: profile.name,
      encryptedRefreshToken,
      encryptedAccessToken,
      tokenExpiresAt,
    });

    await setSessionCookie(user);

    // Run initial 14-day sync immediately so Lịch nháp is populated on entry.
    // Errors are recorded on the connection without blocking entry into the app.
    await core.syncConnection(user.id, "gmail").catch(() => {});

    return NextResponse.redirect(new URL("/", appOrigin));
  } catch {
    return redirectWithAuthError(appOrigin, "oauth_failed");
  }
}
