import { describe, expect, it } from "vitest";
import { decryptToken, encryptToken } from "@/adapters/crypto";
import {
  buildGmailAuthUrl,
  buildGmailWebUrl,
  ConnectionExpiredError,
  GMAIL_READONLY_SCOPE,
  GmailNoticeSource,
  hasGmailReadonlyScope,
  htmlToPlainText,
  stripQuotedReply,
} from "@/adapters/gmail-source";
import type { ConnectionRecord } from "@/core/types";

const TEST_KEY_HEX =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const OTHER_KEY_HEX =
  "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";

describe("AES-256-GCM token encryption (src/adapters/crypto.ts)", () => {
  it("encrypts and decrypts tokens roundtrip with unique random IVs and hides plaintext", () => {
    const refreshToken = "1//0g_test_google_refresh_token_secret_xyz";

    const enc1 = encryptToken(refreshToken, TEST_KEY_HEX);
    const enc2 = encryptToken(refreshToken, TEST_KEY_HEX);

    expect(enc1).not.toBe(refreshToken);
    expect(enc1).not.toContain(refreshToken);
    // Unique random IV per encryption
    expect(enc1).not.toBe(enc2);

    expect(decryptToken(enc1, TEST_KEY_HEX)).toBe(refreshToken);
    expect(decryptToken(enc2, TEST_KEY_HEX)).toBe(refreshToken);
  });

  it("rejects tampered ciphertext, wrong keys, and malformed keys", () => {
    const encrypted = encryptToken("secret-refresh-token", TEST_KEY_HEX);
    const parts = encrypted.split(":");
    expect(parts).toHaveLength(4);

    // Tamper ciphertext byte
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${parts[3].slice(0, -2)}AA`;
    expect(() => decryptToken(tampered, TEST_KEY_HEX)).toThrow();

    // Wrong key
    expect(() => decryptToken(encrypted, OTHER_KEY_HEX)).toThrow();

    // Invalid key length
    expect(() => encryptToken("tok", "short-key")).toThrow(/TOKEN_ENCRYPTION_KEY/i);
  });
});

describe("Gmail HTML-to-text, quoted-reply stripping, OAuth & API adapter", () => {
  it("converts HTML email to clean plain text and removes .gmail_quote, blockquote, style, and script", () => {
    const html = `
      <html>
        <head><style>.x { color: red; }</style></head>
        <body>
          <script>alert('bad')</script>
          <div>Chào cả lớp,<br/>Lớp học bù diễn ra lúc <b>14:00 &ndash; 16:00</b> ngày 8/1 tại phòng B204.</div>
          <p>Hạn nộp báo cáo &amp; slide: trước 10/1.</p>
          <div class="gmail_quote">
            <div class="gmail_attr">Vào Th 2, 4 thg 1, 2027 lúc 08:00 GV đã viết:</div>
            <blockquote>Nội dung thư cũ không nên giữ lại 09:00 ngày 1/1.</blockquote>
          </div>
        </body>
      </html>
    `;

    const text = htmlToPlainText(html);
    expect(text).toContain("Chào cả lớp,");
    expect(text).toContain("14:00 – 16:00 ngày 8/1 tại phòng B204.");
    expect(text).toContain("Hạn nộp báo cáo & slide: trước 10/1.");
    expect(text).not.toContain("color: red");
    expect(text).not.toContain("alert");
    expect(text).not.toContain("Nội dung thư cũ");
    expect(text).not.toContain("09:00 ngày 1/1");
  });

  it("strips English, Vietnamese, Original Message, and '>' quoted replies from plain text", () => {
    const englishReply = [
      "Lịch họp đổi sang 15:00 ngày 9/1 phòng C102 nhé.",
      "",
      "On Mon, Jan 4, 2027 at 9:00 AM Prof A <a@edu.vn> wrote:",
      "> Lịch cũ là 08:00 ngày 6/1.",
    ].join("\n");

    expect(stripQuotedReply(englishReply)).toBe(
      "Lịch họp đổi sang 15:00 ngày 9/1 phòng C102 nhé."
    );

    const vietnameseReply = [
      "Em xác nhận lịch bảo vệ 10:00 ngày 12/1.",
      "",
      "Vào Th 3, 5 thg 1, 2027 vào lúc 14:20 Giảng viên <gv@edu.vn> đã viết:",
      "> Đề xuất lịch cũ 07:00.",
    ].join("\n");

    expect(stripQuotedReply(vietnameseReply)).toBe(
      "Em xác nhận lịch bảo vệ 10:00 ngày 12/1."
    );

    const originalDivider = [
      "Thông báo hủy buổi học sáng mai.",
      "-----Original Message-----",
      "From: someone@edu.vn",
      "Lịch cũ lúc 08:00.",
    ].join("\n");

    expect(stripQuotedReply(originalDivider)).toBe(
      "Thông báo hủy buổi học sáng mai."
    );

    const inlineQuotedLines = [
      "Đã đổi sang phòng D201.",
      "> Phòng cũ là A101.",
      "> Giờ cũ 07:00.",
    ].join("\n");

    expect(stripQuotedReply(inlineQuotedLines)).toBe("Đã đổi sang phòng D201.");
  });

  it("builds strict read-only Google OAuth URL, direct Gmail links, and validates granted gmail.readonly scope", () => {
    const url = new URL(
      buildGmailAuthUrl({
        clientId: "client-123",
        redirectUri: "http://localhost:3000/api/auth/gmail/callback",
        state: "csrf-state-xyz",
      })
    );

    expect(url.origin + url.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth"
    );
    expect(url.searchParams.get("client_id")).toBe("client-123");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "http://localhost:3000/api/auth/gmail/callback"
    );
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("include_granted_scopes")).toBe("false");
    expect(url.searchParams.get("state")).toBe("csrf-state-xyz");

    const requestedScopes = (url.searchParams.get("scope") ?? "").split(/\s+/);
    expect(requestedScopes).toEqual([
      "openid",
      "email",
      "profile",
      GMAIL_READONLY_SCOPE,
    ]);

    expect(
      hasGmailReadonlyScope(
        "openid email profile https://www.googleapis.com/auth/gmail.readonly"
      )
    ).toBe(true);
    // User unchecked Gmail read permission on granular consent screen
    expect(hasGmailReadonlyScope("openid email profile")).toBe(false);
    expect(hasGmailReadonlyScope("")).toBe(false);

    expect(buildGmailWebUrl("18f9abc")).toBe(
      "https://mail.google.com/mail/u/0/#inbox/18f9abc"
    );
  });

  it("fetches initial (14d max 50) & incremental messages, refreshes tokens, fetches live subjects, revokes access, and detects invalid_grant", async () => {
    const requests: Array<{ url: string; method: string; body?: string }> = [];
    const refreshedUpdates: Array<{
      connectionId: string;
      encryptedAccessToken: string;
      tokenExpiresAt: string;
    }> = [];

    const htmlPayload = Buffer.from(
      `<div>Buổi thi lúc 09:00-11:00 ngày 12/1.<div class="gmail_quote">Thư cũ</div></div>`,
      "utf8"
    ).toString("base64url");

    let simulateInvalidGrant = false;

    const fakeFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? init.body : undefined;
      requests.push({ url, method, body });

      if (url === "https://oauth2.googleapis.com/token") {
        if (simulateInvalidGrant) {
          return new Response(
            JSON.stringify({
              error: "invalid_grant",
              error_description: "Token has been expired or revoked.",
            }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            access_token: "fresh-access-token",
            expires_in: 3600,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.startsWith("https://gmail.googleapis.com/gmail/v1/users/me/messages?")) {
        return new Response(
          JSON.stringify({ messages: [{ id: "msg-abc" }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/messages/msg-abc?format=full")) {
        return new Response(
          JSON.stringify({
            id: "msg-abc",
            internalDate: String(Date.parse("2027-01-10T01:00:00.000Z")),
            payload: {
              mimeType: "text/html",
              headers: [
                { name: "From", value: "Phòng Đào tạo <pdt@edu.vn>" },
                { name: "Subject", value: "Lịch thi giữa kỳ" },
              ],
              body: { data: htmlPayload },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/messages/msg-abc?format=metadata")) {
        return new Response(
          JSON.stringify({
            id: "msg-abc",
            payload: {
              headers: [{ name: "Subject", value: "Lịch thi giữa kỳ" }],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "https://oauth2.googleapis.com/revoke") {
        return new Response("", { status: 200 });
      }

      return new Response("Not found", { status: 404 });
    };

    const source = new GmailNoticeSource({
      clientId: "cid",
      clientSecret: "csec",
      encryptionKey: TEST_KEY_HEX,
      fetchImpl: fakeFetch,
      now: () => new Date("2027-01-10T02:00:00.000Z"),
      onTokenRefreshed: async (update) => {
        refreshedUpdates.push(update);
      },
    });

    const conn: ConnectionRecord = {
      id: "conn-1",
      userId: "google_u1",
      source: "gmail",
      accountEmail: "u1@example.edu.vn",
      status: "active",
      encryptedRefreshToken: encryptToken("refresh-secret-1", TEST_KEY_HEX),
      // No access token yet -> forces refresh
    };

    // Initial sync
    const initial = await source.fetchNotices(conn, {
      since: new Date("2026-12-27T02:00:00.000Z"),
      limit: 50,
      isInitial: true,
    });

    expect(refreshedUpdates).toHaveLength(1);
    expect(
      decryptToken(refreshedUpdates[0].encryptedAccessToken, TEST_KEY_HEX)
    ).toBe("fresh-access-token");

    const listReq1 = requests.find((r) => r.url.includes("/messages?"));
    expect(listReq1?.url).toContain("q=in%3Ainbox+newer_than%3A14d");
    expect(listReq1?.url).toContain("maxResults=50");

    expect(initial.notices).toHaveLength(1);
    expect(initial.notices[0]).toMatchObject({
      source: "gmail",
      externalId: "msg-abc",
      sender: "Phòng Đào tạo <pdt@edu.vn>",
      sentAt: "2027-01-10T01:00:00.000Z",
      webUrl: "https://mail.google.com/mail/u/0/#inbox/msg-abc",
    });
    expect(initial.notices[0].text).toContain("Buổi thi lúc 09:00-11:00 ngày 12/1.");
    expect(initial.notices[0].text).not.toContain("Thư cũ");

    // Incremental sync with cached valid access token
    const connWithToken: ConnectionRecord = {
      ...conn,
      encryptedAccessToken: refreshedUpdates[0].encryptedAccessToken,
      tokenExpiresAt: refreshedUpdates[0].tokenExpiresAt,
    };
    const sinceDate = new Date("2027-01-10T01:58:00.000Z");
    await source.fetchNotices(connWithToken, {
      since: sinceDate,
      limit: 50,
      isInitial: false,
    });
    const listReqs = requests.filter((r) => r.url.includes("/messages?"));
    const expectedEpoch = Math.floor(sinceDate.getTime() / 1000);
    expect(listReqs[1].url).toContain(`after%3A${expectedEpoch}`);

    // fetchLiveSubjects
    const subjects = await source.fetchLiveSubjects(connWithToken, ["msg-abc"]);
    expect(subjects["msg-abc"]).toEqual({
      subject: "Lịch thi giữa kỳ",
      webUrl: "https://mail.google.com/mail/u/0/#inbox/msg-abc",
    });

    // revokeAccess
    await source.revokeAccess(connWithToken);
    const revokeReq = requests.find(
      (r) => r.url === "https://oauth2.googleapis.com/revoke"
    );
    expect(revokeReq?.method).toBe("POST");
    expect(revokeReq?.body).toContain("token=refresh-secret-1");

    // invalid_grant -> ConnectionExpiredError
    simulateInvalidGrant = true;
    await expect(
      source.fetchNotices(conn, { limit: 50, isInitial: true })
    ).rejects.toBeInstanceOf(ConnectionExpiredError);
  });
});
