import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  handleCronSyncRequest,
  verifyCronAuthorization,
} from "@/adapters/cron-auth";
import {
  FakeAiReader,
  FakeClock,
  FakeNoticeSource,
  FakePushSender,
} from "@/adapters/fakes";
import { MemoryStore } from "@/adapters/memory-store";
import { POST } from "@/app/api/cron/sync/route";
import { createUniFlowCore } from "@/core/engine";

const ORIGINAL_CRON_SECRET = process.env.CRON_SECRET;

afterEach(() => {
  if (ORIGINAL_CRON_SECRET === undefined) {
    delete process.env.CRON_SECRET;
  } else {
    process.env.CRON_SECRET = ORIGINAL_CRON_SECRET;
  }
});

describe("Cron secret verification (Ticket #15)", () => {
  it("rejects missing, malformed, wrong-length, or unset secrets and accepts exact Bearer match", () => {
    const secret = "super-secret-cron-token-32bytes!";

    // Unset / empty expected secret must ALWAYS fail closed
    expect(verifyCronAuthorization(`Bearer ${secret}`, undefined)).toBe(false);
    expect(verifyCronAuthorization(`Bearer ${secret}`, "")).toBe(false);
    expect(verifyCronAuthorization(`Bearer ${secret}`, "   ")).toBe(false);

    // Missing / malformed Authorization header
    expect(verifyCronAuthorization(null, secret)).toBe(false);
    expect(verifyCronAuthorization("", secret)).toBe(false);
    expect(verifyCronAuthorization(secret, secret)).toBe(false);
    expect(verifyCronAuthorization(`Basic ${secret}`, secret)).toBe(false);
    expect(verifyCronAuthorization("Bearer ", secret)).toBe(false);

    // Wrong token (same length and different length — never throws)
    expect(
      verifyCronAuthorization("Bearer super-secret-cron-token-32bytes?", secret)
    ).toBe(false);
    expect(verifyCronAuthorization("Bearer short", secret)).toBe(false);
    expect(
      verifyCronAuthorization(`Bearer ${secret}extra`, secret)
    ).toBe(false);

    // Exact match passes
    expect(verifyCronAuthorization(`Bearer ${secret}`, secret)).toBe(true);
  });

  it("POST /api/cron/sync returns 401 when CRON_SECRET is unset, missing, or invalid", async () => {
    delete process.env.CRON_SECRET;
    const reqUnset = new NextRequest("http://localhost:3000/api/cron/sync", {
      method: "POST",
      headers: { Authorization: "Bearer anything" },
    });
    const resUnset = await POST(reqUnset);
    expect(resUnset.status).toBe(401);

    process.env.CRON_SECRET = "expected-cron-secret";

    const reqMissing = new NextRequest("http://localhost:3000/api/cron/sync", {
      method: "POST",
    });
    const resMissing = await POST(reqMissing);
    expect(resMissing.status).toBe(401);

    const reqWrong = new NextRequest("http://localhost:3000/api/cron/sync", {
      method: "POST",
      headers: { Authorization: "Bearer wrong-cron-secret" },
    });
    const resWrong = await POST(reqWrong);
    expect(resWrong.status).toBe(401);
  });

  it("POST /api/cron/sync runs syncAllConnections and returns JSON summary when authorized", async () => {
    const store = new MemoryStore({ schemaVersion: "0001" });
    const clock = new FakeClock("2027-01-10T02:00:00.000Z");
    const noticeSource = new FakeNoticeSource([
      {
        source: "gmail",
        externalId: "gm-cron-1",
        sender: "Khoa CNTT",
        sentAt: "2027-01-10T01:45:00.000Z",
        text: "Học bù lúc 14:00-16:00 ngày 15/1 tại phòng C201.",
        webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-cron-1",
      },
    ]);
    const aiReader = new FakeAiReader(({ notices }) => ({
      results: notices.map((n) => ({
        externalId: n.externalId,
        hasSchedule: true,
        items: [
          {
            kind: "event",
            title: "Học bù CNTT",
            date: "2027-01-15",
            startTime: "14:00",
            endTime: "16:00",
            location: "Phòng C201",
            quote: "Học bù lúc 14:00-16:00 ngày 15/1 tại phòng C201.",
          },
        ],
      })),
    }));
    const pushSender = new FakePushSender();
    const core = createUniFlowCore({
      noticeSource,
      aiReader,
      store,
      pushSender,
      clock,
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-cron-route",
      email: "cron@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });

    const req = new NextRequest("http://localhost:3000/api/cron/sync", {
      method: "POST",
      headers: { Authorization: "Bearer valid-cron-secret-123" },
    });

    const res = await handleCronSyncRequest(req, {
      expectedSecret: "valid-cron-secret-123",
      core,
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      summary: {
        totalConnections: number;
        syncedCount: number;
        totalCreatedItems: number;
      };
    };
    expect(body.ok).toBe(true);
    expect(body.summary.totalConnections).toBe(1);
    expect(body.summary.syncedCount).toBe(1);
    expect(body.summary.totalCreatedItems).toBe(1);

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(1);
    expect(view.draftItems[0].isNew).toBe(true);
  });
});
