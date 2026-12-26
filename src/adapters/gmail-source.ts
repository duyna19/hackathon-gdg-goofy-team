import type { NoticeSource } from "@/core/ports";
import type { ConnectionRecord, RawNotice } from "@/core/types";
import { decryptToken, encryptToken } from "./crypto";

export const GMAIL_READONLY_SCOPE =
  "https://www.googleapis.com/auth/gmail.readonly";

export const GOOGLE_OAUTH_SCOPES = [
  "openid",
  "email",
  "profile",
  GMAIL_READONLY_SCOPE,
] as const;

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT =
  "https://openidconnect.googleapis.com/v1/userinfo";
const GOOGLE_REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke";
const GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

const TOKEN_REFRESH_BUFFER_MS = 60_000;
const MAX_GMAIL_RESULTS = 50;

export class ConnectionExpiredError extends Error {
  readonly code = "CONNECTION_EXPIRED" as const;

  constructor(
    message = "Kết nối Gmail đã hết hạn hoặc bị thu hồi. Vui lòng kết nối lại."
  ) {
    super(message);
    this.name = "ConnectionExpiredError";
  }
}

export function buildGmailWebUrl(messageId: string): string {
  return `https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(messageId)}`;
}

export function buildGmailAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_OAUTH_SCOPES.join(" "));
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "false");
  url.searchParams.set("state", params.state);
  return url.toString();
}

export function hasGmailReadonlyScope(scopeString?: string | null): boolean {
  if (!scopeString) return false;
  const granted = scopeString
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return granted.includes(GMAIL_READONLY_SCOPE);
}

export interface GoogleTokenResponse {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

export interface GoogleUserProfile {
  sub: string;
  email: string;
  name?: string;
}

export async function exchangeGoogleAuthCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<GoogleTokenResponse> {
  const fetchFn = params.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
  });

  const res = await fetchFn(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = (await res.json().catch(() => null)) as GoogleTokenResponse | null;
  if (!res.ok || !data?.access_token) {
    throw new Error(
      data?.error_description ||
        data?.error ||
        `Google token exchange thất bại (HTTP ${res.status}).`
    );
  }
  return data;
}

export async function fetchGoogleUserProfile(
  accessToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<GoogleUserProfile> {
  const res = await fetchImpl(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json().catch(() => null)) as
    | Partial<GoogleUserProfile>
    | null;
  if (!res.ok || !data?.sub || !data?.email) {
    throw new Error(
      `Không thể đọc thông tin tài khoản Google (HTTP ${res.status}).`
    );
  }
  return {
    sub: data.sub,
    email: data.email,
    name: data.name,
  };
}

export async function revokeGoogleToken(
  token: string,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  const body = new URLSearchParams({ token });
  await fetchImpl(GOOGLE_REVOKE_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
};

function decodeHtmlEntities(input: string): string {
  return input.replace(
    /&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g,
    (full, entity: string) => {
      if (entity.startsWith("#x") || entity.startsWith("#X")) {
        const code = Number.parseInt(entity.slice(2), 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : full;
      }
      if (entity.startsWith("#")) {
        const code = Number.parseInt(entity.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : full;
      }
      return NAMED_HTML_ENTITIES[entity.toLowerCase()] ?? full;
    }
  );
}

/**
 * Removes balanced HTML elements matching an opening tag regex (handles nested same-name tags
 * such as `<div class="gmail_quote"><div>...</div></div>` and `<blockquote>...</blockquote>`).
 */
function stripBalancedElements(
  html: string,
  tagName: string,
  openTagRegex: RegExp
): string {
  let result = html;
  const openPattern = new RegExp(`<${tagName}\\b[^>]*>`, "gi");
  const closePattern = new RegExp(`</${tagName}\\s*>`, "gi");

  while (true) {
    openTagRegex.lastIndex = 0;
    const match = openTagRegex.exec(result);
    if (!match) break;

    const startIdx = match.index;
    let cursor = startIdx + match[0].length;
    let depth = 1;

    while (depth > 0 && cursor < result.length) {
      openPattern.lastIndex = cursor;
      closePattern.lastIndex = cursor;

      const nextOpen = openPattern.exec(result);
      const nextClose = closePattern.exec(result);

      if (!nextClose) {
        cursor = result.length;
        break;
      }

      if (nextOpen && nextOpen.index < nextClose.index) {
        depth += 1;
        cursor = nextOpen.index + nextOpen[0].length;
      } else {
        depth -= 1;
        cursor = nextClose.index + nextClose[0].length;
      }
    }

    result = result.slice(0, startIdx) + "\n" + result.slice(cursor);
  }

  return result;
}

export function htmlToPlainText(html: string): string {
  let cleaned = html;

  // Remove non-visible sections completely
  cleaned = cleaned.replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, "");

  // Remove Gmail quoted reply containers & blockquotes
  cleaned = stripBalancedElements(
    cleaned,
    "div",
    /<div\b[^>]*class=["'][^"']*\b(gmail_quote|gmail_attr|gmail_extra)\b[^"']*["'][^>]*>/i
  );
  cleaned = stripBalancedElements(cleaned, "blockquote", /<blockquote\b[^>]*>/i);

  // Convert structural breaks to newlines
  cleaned = cleaned.replace(/<br\s*\/?>/gi, "\n");
  cleaned = cleaned.replace(
    /<\/(p|div|li|tr|h[1-6]|section|article|header|footer)>/gi,
    "\n"
  );

  // Strip all remaining HTML tags
  cleaned = cleaned.replace(/<[^>]+>/g, "");

  // Decode entities and normalize line breaks/whitespace
  cleaned = decodeHtmlEntities(cleaned).replace(/\r\n?/g, "\n");
  const lines = cleaned
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim());

  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const REPLY_HEADER_PATTERNS: RegExp[] = [
  /^On .+wrote:\s*$/i,
  /^Vào .+đã viết:\s*$/i,
  /^-{2,}\s*(Original Message|Forwarded message|Thư gốc|Thư đã chuyển tiếp)\s*-{2,}\s*$/i,
  /^_{10,}\s*$/,
];

export function stripQuotedReply(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const kept: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (REPLY_HEADER_PATTERNS.some((pattern) => pattern.test(trimmed))) {
      break;
    }

    // Two-line Gmail reply header: "On ... <email>\nwrote:" or "Vào ...\nđã viết:"
    const nextTrimmed = lines[i + 1]?.trim() ?? "";
    if (
      (/^On .+/i.test(trimmed) && /^wrote:\s*$/i.test(nextTrimmed)) ||
      (/^Vào .+/i.test(trimmed) && /^đã viết:\s*$/i.test(nextTrimmed))
    ) {
      break;
    }

    // Outlook inline header block: "From: ..." followed by "Sent:" or "Date:"
    if (
      /^(From|Từ):\s+.+/i.test(trimmed) &&
      /^(Sent|Date|Ngày gửi|Đã gửi):\s+.+/i.test(nextTrimmed)
    ) {
      break;
    }

    // Strip standard '>' quoted lines
    if (trimmed.startsWith(">")) {
      continue;
    }

    kept.push(line);
  }

  return kept
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

interface GmailMessageHeader {
  name?: string;
  value?: string;
}

interface GmailMessagePart {
  mimeType?: string;
  headers?: GmailMessageHeader[];
  body?: { data?: string; size?: number };
  parts?: GmailMessagePart[];
}

interface GmailMessageResponse {
  id: string;
  internalDate?: string;
  snippet?: string;
  payload?: GmailMessagePart;
}

function decodeBase64Url(data?: string): string {
  if (!data) return "";
  try {
    return Buffer.from(data, "base64url").toString("utf8");
  } catch {
    return "";
  }
}

function getHeader(
  headers: GmailMessageHeader[] | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  const found = headers.find((h) => h.name?.toLowerCase() === target);
  const val = found?.value?.trim();
  return val && val.length > 0 ? val : undefined;
}

function collectMimeBodies(
  part: GmailMessagePart | undefined,
  out: { plain: string[]; html: string[] }
): void {
  if (!part) return;
  const mime = (part.mimeType ?? "").toLowerCase();

  if (mime === "text/plain" && part.body?.data) {
    out.plain.push(decodeBase64Url(part.body.data));
  } else if (mime === "text/html" && part.body?.data) {
    out.html.push(decodeBase64Url(part.body.data));
  }

  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      collectMimeBodies(child, out);
    }
  }
}

export function extractCleanEmailText(
  payload: GmailMessagePart | undefined,
  fallbackSnippet?: string
): string {
  const bodies = { plain: [] as string[], html: [] as string[] };
  collectMimeBodies(payload, bodies);

  if (bodies.plain.length > 0) {
    const cleanedPlain = stripQuotedReply(bodies.plain.join("\n\n"));
    if (cleanedPlain.length > 0) {
      return cleanedPlain;
    }
  }

  if (bodies.html.length > 0) {
    const converted = htmlToPlainText(bodies.html.join("\n\n"));
    const cleanedHtml = stripQuotedReply(converted);
    if (cleanedHtml.length > 0) {
      return cleanedHtml;
    }
  }

  return stripQuotedReply(decodeHtmlEntities(fallbackSnippet ?? ""));
}

export interface GmailNoticeSourceOptions {
  clientId: string;
  clientSecret: string;
  encryptionKey?: string;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  onTokenRefreshed?: (update: {
    connectionId: string;
    encryptedAccessToken: string;
    tokenExpiresAt: string;
  }) => Promise<void>;
  isAlreadyProcessed?: (
    userId: string,
    externalId: string
  ) => Promise<boolean>;
}

export class GmailNoticeSource implements NoticeSource {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly encryptionKey?: string;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => Date;
  private readonly onTokenRefreshed?: GmailNoticeSourceOptions["onTokenRefreshed"];
  private readonly isAlreadyProcessed?: GmailNoticeSourceOptions["isAlreadyProcessed"];

  constructor(options: GmailNoticeSourceOptions) {
    this.clientId = options.clientId;
    this.clientSecret = options.clientSecret;
    this.encryptionKey = options.encryptionKey;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? (() => new Date());
    this.onTokenRefreshed = options.onTokenRefreshed;
    this.isAlreadyProcessed = options.isAlreadyProcessed;
  }

  private async ensureAccessToken(
    connection: ConnectionRecord
  ): Promise<string> {
    const nowMs = this.now().getTime();
    if (
      connection.encryptedAccessToken &&
      connection.tokenExpiresAt &&
      Date.parse(connection.tokenExpiresAt) > nowMs + TOKEN_REFRESH_BUFFER_MS
    ) {
      return decryptToken(connection.encryptedAccessToken, this.encryptionKey);
    }

    const refreshToken = decryptToken(
      connection.encryptedRefreshToken,
      this.encryptionKey
    );

    const body = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    });

    const res = await this.fetchImpl(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    const data = (await res.json().catch(() => null)) as
      | GoogleTokenResponse
      | null;

    if (!res.ok || !data?.access_token) {
      if (data?.error === "invalid_grant" || res.status === 401) {
        throw new ConnectionExpiredError();
      }
      throw new Error(
        data?.error_description ||
          data?.error ||
          `Không thể làm mới quyền đọc Gmail (HTTP ${res.status}).`
      );
    }

    const expiresInSec = data.expires_in ?? 3600;
    const tokenExpiresAt = new Date(
      nowMs + expiresInSec * 1000
    ).toISOString();
    const encryptedAccessToken = encryptToken(
      data.access_token,
      this.encryptionKey
    );

    if (this.onTokenRefreshed) {
      await this.onTokenRefreshed({
        connectionId: connection.id,
        encryptedAccessToken,
        tokenExpiresAt,
      });
    }

    return data.access_token;
  }

  private async gmailGet<T>(accessToken: string, path: string): Promise<T> {
    const res = await this.fetchImpl(`${GMAIL_API_BASE}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 401) {
      throw new ConnectionExpiredError();
    }

    const data = (await res.json().catch(() => null)) as T | null;
    if (!res.ok || !data) {
      throw new Error(`Gmail API lỗi (HTTP ${res.status}).`);
    }
    return data;
  }

  async fetchNotices(
    connection: ConnectionRecord,
    opts: { since?: Date; limit: number; isInitial: boolean }
  ): Promise<{ notices: RawNotice[]; nextCursor?: string }> {
    const accessToken = await this.ensureAccessToken(connection);
    const maxResults = Math.max(1, Math.min(opts.limit, MAX_GMAIL_RESULTS));

    let query: string;
    if (opts.isInitial || !opts.since) {
      query = "in:inbox newer_than:14d";
    } else {
      const afterEpochSec = Math.max(0, Math.floor(opts.since.getTime() / 1000));
      query = `in:inbox after:${afterEpochSec}`;
    }

    const params = new URLSearchParams({
      q: query,
      maxResults: String(maxResults),
    });

    const listRes = await this.gmailGet<{
      messages?: Array<{ id: string }>;
      nextPageToken?: string;
    }>(accessToken, `/messages?${params.toString()}`);

    const messageRefs = listRes.messages ?? [];
    if (messageRefs.length === 0) {
      return { notices: [], nextCursor: listRes.nextPageToken };
    }

    const notices: RawNotice[] = [];
    for (const ref of messageRefs) {
      if (
        this.isAlreadyProcessed &&
        (await this.isAlreadyProcessed(connection.userId, ref.id))
      ) {
        continue;
      }

      const full = await this.gmailGet<GmailMessageResponse>(
        accessToken,
        `/messages/${encodeURIComponent(ref.id)}?format=full`
      );

      const headers = full.payload?.headers;
      const sender = getHeader(headers, "From");
      const subject = getHeader(headers, "Subject");
      const dateHeader = getHeader(headers, "Date");

      let sentAt = this.now().toISOString();
      if (full.internalDate && /^\d+$/.test(full.internalDate)) {
        sentAt = new Date(Number(full.internalDate)).toISOString();
      } else if (dateHeader) {
        const parsed = Date.parse(dateHeader);
        if (!Number.isNaN(parsed)) {
          sentAt = new Date(parsed).toISOString();
        }
      }

      const text = extractCleanEmailText(full.payload, full.snippet);

      notices.push({
        source: "gmail",
        externalId: full.id,
        viaQuickPaste: false,
        sender,
        sentAt,
        subject,
        text,
        webUrl: buildGmailWebUrl(full.id),
      });
    }

    return { notices, nextCursor: listRes.nextPageToken };
  }

  async fetchLiveSubjects(
    connection: ConnectionRecord,
    externalIds: string[]
  ): Promise<Record<string, { subject?: string; webUrl?: string }>> {
    if (externalIds.length === 0) return {};
    const accessToken = await this.ensureAccessToken(connection);
    const out: Record<string, { subject?: string; webUrl?: string }> = {};

    for (const id of externalIds) {
      try {
        const meta = await this.gmailGet<GmailMessageResponse>(
          accessToken,
          `/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject`
        );
        out[id] = {
          subject: getHeader(meta.payload?.headers, "Subject"),
          webUrl: buildGmailWebUrl(id),
        };
      } catch (err) {
        if (err instanceof ConnectionExpiredError) {
          throw err;
        }
        out[id] = { webUrl: buildGmailWebUrl(id) };
      }
    }

    return out;
  }

  async revokeAccess(connection: ConnectionRecord): Promise<void> {
    let token: string | null = null;
    try {
      token = decryptToken(
        connection.encryptedRefreshToken,
        this.encryptionKey
      );
    } catch {
      if (connection.encryptedAccessToken) {
        token = decryptToken(
          connection.encryptedAccessToken,
          this.encryptionKey
        );
      }
    }

    if (token) {
      await revokeGoogleToken(token, this.fetchImpl);
    }
  }
}
