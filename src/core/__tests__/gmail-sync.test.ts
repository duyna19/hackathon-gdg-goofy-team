import { describe, expect, it } from "vitest";
import {
  FakeAiReader,
  FakeClock,
  FakeNoticeSource,
  FakePushSender,
} from "@/adapters/fakes";
import { MemoryStore } from "@/adapters/memory-store";
import { createUniFlowCore } from "@/core/engine";
import type { RawNotice } from "@/core/types";

function setupCore(options?: {
  nowIso?: string;
  notices?: RawNotice[];
  aiHandler?: ConstructorParameters<typeof FakeAiReader>[0];
}) {
  const store = new MemoryStore({ schemaVersion: "0001" });
  const clock = new FakeClock(options?.nowIso ?? "2027-01-05T02:00:00.000Z"); // 09:00 VN
  const noticeSource = new FakeNoticeSource(options?.notices ?? []);
  const aiReader = new FakeAiReader(options?.aiHandler);
  const pushSender = new FakePushSender();
  const core = createUniFlowCore({
    noticeSource,
    aiReader,
    store,
    pushSender,
    clock,
  });
  return { core, store, clock, noticeSource, aiReader, pushSender };
}

describe("UniFlowCore Gmail connection & sync (Ticket #13)", () => {
  it("shares the exact same schedule across devices for the same Google sub and isolates different Google accounts", async () => {
    const { core, noticeSource, aiReader } = setupCore({
      notices: [
        {
          source: "gmail",
          externalId: "gm-1",
          sender: "Phòng Đào tạo",
          sentAt: "2027-01-05T01:00:00.000Z",
          subject: "Lịch thi giữa kỳ",
          text: "Thi giữa kỳ môn Hệ điều hành lúc 08:00-10:00 ngày 9/1 tại phòng A301.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-1",
        },
      ],
      aiHandler: ({ notices }) => ({
        results: notices.map((n) => ({
          externalId: n.externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Thi giữa kỳ Hệ điều hành",
              date: "2027-01-09",
              startTime: "08:00",
              endTime: "10:00",
              location: "Phòng A301",
              quote:
                "Thi giữa kỳ môn Hệ điều hành lúc 08:00-10:00 ngày 9/1 tại phòng A301.",
            },
          ],
        })),
      }),
    });

    // Desktop connects student A
    const desktopLogin = await core.connectGmailAccount({
      googleSub: "google-sub-student-a",
      email: "sv-a@example.edu.vn",
      name: "Sinh viên A",
      encryptedRefreshToken: "enc-refresh-desktop",
      encryptedAccessToken: "enc-access-desktop",
      tokenExpiresAt: "2027-01-05T03:00:00.000Z",
    });

    const syncRes = await core.syncConnection(desktopLogin.user.id, "gmail");
    expect(syncRes.status).toBe("synced");
    expect(syncRes.createdItemIds).toHaveLength(1);

    // Mobile connects the SAME Google account (same sub)
    const mobileLogin = await core.connectGmailAccount({
      googleSub: "google-sub-student-a",
      email: "sv-a@example.edu.vn",
      name: "Sinh viên A",
      encryptedRefreshToken: "enc-refresh-mobile",
      encryptedAccessToken: "enc-access-mobile",
      tokenExpiresAt: "2027-01-05T04:00:00.000Z",
    });

    expect(mobileLogin.user.id).toBe(desktopLogin.user.id);
    expect(mobileLogin.connection.id).toBe(desktopLogin.connection.id);
    // Preserves lastSyncedAt so mobile login doesn't lose sync state
    expect(mobileLogin.connection.lastSyncedAt).toBe(
      "2027-01-05T02:00:00.000Z"
    );

    const mobileView = await core.getScheduleView(mobileLogin.user.id);
    expect(mobileView.draftItems).toHaveLength(1);
    expect(mobileView.draftItems[0].title).toBe("Thi giữa kỳ Hệ điều hành");
    expect(mobileView.draftItems[0].citations[0]?.webUrl).toBe(
      "https://mail.google.com/mail/u/0/#inbox/gm-1"
    );

    // Student B connects a different Google account -> sees zero items from Student A
    noticeSource.setNotices([]);
    const studentBLogin = await core.connectGmailAccount({
      googleSub: "google-sub-student-b",
      email: "sv-b@example.edu.vn",
      name: "Sinh viên B",
      encryptedRefreshToken: "enc-refresh-b",
    });

    expect(studentBLogin.user.id).not.toBe(desktopLogin.user.id);
    const viewB = await core.getScheduleView(studentBLogin.user.id);
    expect(viewB.draftItems).toEqual([]);
    expect(viewB.connections).toHaveLength(1);
    expect(viewB.connections[0].accountEmail).toBe("sv-b@example.edu.vn");
    expect(aiReader.calls).toHaveLength(1);
  });

  it("batches multiple new notices into a single AI call, makes 0 AI calls on repeat sync, and uses 14d initial + 2-minute overlap incremental windows", async () => {
    const initialNow = "2027-01-15T03:00:00.000Z"; // 10:00 VN
    const { core, clock, noticeSource, aiReader } = setupCore({
      nowIso: initialNow,
      notices: [
        {
          source: "gmail",
          externalId: "gm-batch-1",
          sender: "GV Mạng",
          sentAt: "2027-01-15T02:00:00.000Z",
          text: "Lớp Mạng máy tính học bù 14:00-16:00 ngày 17/1 tại B201.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-batch-1",
        },
        {
          source: "gmail",
          externalId: "gm-batch-2",
          sender: "GV CSDL",
          sentAt: "2027-01-15T02:30:00.000Z",
          text: "Hạn nộp bài tập lớn CSDL là trước ngày 20/1.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-batch-2",
        },
        {
          source: "gmail",
          externalId: "gm-batch-3",
          sender: "Bản tin trường",
          sentAt: "2027-01-15T02:45:00.000Z",
          text: "Chúc mừng năm mới các bạn sinh viên!",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-batch-3",
        },
      ],
      aiHandler: ({ notices }) => ({
        results: notices.map((n) => {
          if (n.externalId === "gm-batch-1") {
            return {
              externalId: n.externalId,
              hasSchedule: true,
              items: [
                {
                  kind: "event",
                  title: "Học bù Mạng máy tính",
                  date: "2027-01-17",
                  startTime: "14:00",
                  endTime: "16:00",
                  location: "B201",
                  quote:
                    "Lớp Mạng máy tính học bù 14:00-16:00 ngày 17/1 tại B201.",
                },
              ],
            };
          }
          if (n.externalId === "gm-batch-2") {
            return {
              externalId: n.externalId,
              hasSchedule: true,
              items: [
                {
                  kind: "deadline",
                  title: "Nộp bài tập lớn CSDL",
                  date: "2027-01-20",
                  quote: "Hạn nộp bài tập lớn CSDL là trước ngày 20/1.",
                },
              ],
            };
          }
          return {
            externalId: n.externalId,
            hasSchedule: false,
            items: [],
          };
        }),
      }),
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-batch",
      email: "batch@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });

    const first = await core.syncConnection(user.id, "gmail");
    expect(first.status).toBe("synced");
    expect(first.fetchedCount).toBe(3);
    expect(first.createdItemIds).toHaveLength(2);
    expect(first.filteredCount).toBe(1);
    expect(first.lastSyncedAt).toBe(initialNow);

    // All 3 unseen notices went in ONE single AI batch call
    expect(aiReader.calls).toHaveLength(1);
    expect(aiReader.calls[0].notices.map((n) => n.externalId)).toEqual([
      "gm-batch-1",
      "gm-batch-2",
      "gm-batch-3",
    ]);

    // First fetch was initial: 14 days lookback, limit 50
    expect(noticeSource.fetchCalls[0].isInitial).toBe(true);
    expect(noticeSource.fetchCalls[0].limit).toBe(50);
    expect(noticeSource.fetchCalls[0].since?.toISOString()).toBe(
      "2027-01-01T03:00:00.000Z"
    );

    const viewAfterFirst = await core.getScheduleView(user.id);

    // Sync a second time on the exact same inbox 5 minutes later
    clock.advanceMs(5 * 60_000);
    const second = await core.syncConnection(user.id, "gmail");
    expect(second.status).toBe("synced");
    expect(second.createdItemIds).toHaveLength(0);
    expect(second.filteredCount).toBe(0);
    expect(second.lastSyncedAt).toBe("2027-01-15T03:05:00.000Z");

    // 0 additional AI calls on repeat sync!
    expect(aiReader.calls).toHaveLength(1);

    // Second fetch was incremental: lastSyncedAt minus 2-minute overlap
    expect(noticeSource.fetchCalls[1].isInitial).toBe(false);
    expect(noticeSource.fetchCalls[1].since?.toISOString()).toBe(
      "2027-01-15T02:58:00.000Z"
    );

    const viewAfterSecond = await core.getScheduleView(user.id);
    expect(viewAfterSecond.draftItems).toEqual(viewAfterFirst.draftItems);
    expect(viewAfterSecond.filteredCount).toBe(viewAfterFirst.filteredCount);

    // Also: 0 notices returned -> 0 AI calls
    noticeSource.setNotices([]);
    clock.advanceMs(60_000);
    const third = await core.syncConnection(user.id, "gmail");
    expect(third.status).toBe("synced");
    expect(aiReader.calls).toHaveLength(1);
  });

  it("retries failed AI notices on subsequent syncs without losing them and extracts them once AI recovers", async () => {
    let callNum = 0;
    const { core, clock, aiReader } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-retry-ok",
          sender: "GV Toán",
          sentAt: "2027-01-10T01:30:00.000Z",
          subject: "Bí mật tiêu đề toán",
          text: "Kiểm tra giữa kỳ Toán rời rạc lúc 09:00-11:00 ngày 12/1 tại phòng D101. Nội dung riêng tư 12345.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-retry-ok",
        },
      ],
      aiHandler: ({ notices }) => {
        callNum += 1;
        if (callNum === 1) {
          throw new Error("Gemini 503 overloaded");
        }
        if (callNum === 2) {
          // Invalid schema (endTime <= startTime)
          return {
            results: [
              {
                externalId: notices[0].externalId,
                hasSchedule: true,
                items: [
                  {
                    kind: "event",
                    title: "Kiểm tra giữa kỳ Toán rời rạc",
                    date: "2027-01-12",
                    startTime: "11:00",
                    endTime: "09:00",
                    quote: "Kiểm tra giữa kỳ Toán rời rạc",
                  },
                ],
              },
            ],
          };
        }
        return {
          results: [
            {
              externalId: notices[0].externalId,
              hasSchedule: true,
              items: [
                {
                  kind: "event",
                  title: "Kiểm tra giữa kỳ Toán rời rạc",
                  date: "2027-01-12",
                  startTime: "09:00",
                  endTime: "11:00",
                  location: "Phòng D101",
                  quote:
                    "Kiểm tra giữa kỳ Toán rời rạc lúc 09:00-11:00 ngày 12/1 tại phòng D101.",
                },
              ],
            },
          ],
        };
      },
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-retry-ok",
      email: "retry-ok@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });

    // Attempt 1: runtime AI error -> notice retained for retry, not filtered yet
    const r1 = await core.syncConnection(user.id, "gmail");
    expect(r1.status).toBe("error");
    expect(await core.listFilteredNotices(user.id)).toEqual([]);
    expect((await core.getScheduleView(user.id)).draftItems).toEqual([]);

    // Attempt 2: invalid schema -> still retained for retry, not filtered yet
    clock.advanceMs(60_000);
    const r2 = await core.syncConnection(user.id, "gmail");
    expect(r2.status).toBe("error");
    expect(await core.listFilteredNotices(user.id)).toEqual([]);

    // Attempt 3: AI recovers -> notice extracted into Lịch nháp!
    clock.advanceMs(60_000);
    const r3 = await core.syncConnection(user.id, "gmail");
    expect(r3.status).toBe("synced");
    expect(r3.createdItemIds).toHaveLength(1);
    expect(await core.listFilteredNotices(user.id)).toEqual([]);

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(1);
    expect(view.draftItems[0].title).toBe("Kiểm tra giữa kỳ Toán rời rạc");

    // Attempt 4: already processed -> 0 additional AI calls
    clock.advanceMs(60_000);
    const r4 = await core.syncConnection(user.id, "gmail");
    expect(r4.status).toBe("synced");
    expect(aiReader.calls).toHaveLength(3);
  });

  it("moves a notice to filteredNotices with reason 'unreadable' and webUrl after 3 consecutive AI failures and stops retrying", async () => {
    const secretSubject = "Tiêu đề email bí mật không đọc được";
    const secretBody = "Nội dung bí mật tuyệt đối không được lưu vào kho.";
    const webUrl = "https://mail.google.com/mail/u/0/#inbox/gm-unreadable";

    const { core, store, clock, aiReader } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-unreadable",
          sender: "Khoa KTMT",
          sentAt: "2027-01-10T01:00:00.000Z",
          subject: secretSubject,
          text: secretBody,
          webUrl,
        },
      ],
      aiHandler: () => {
        throw new Error("Gemini JSON parse failure");
      },
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-unreadable",
      email: "unreadable@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });

    // Failures 1 & 2: not yet marked unreadable
    const r1 = await core.syncConnection(user.id, "gmail");
    expect(r1.status).toBe("error");
    expect(await core.listFilteredNotices(user.id)).toEqual([]);

    clock.advanceMs(60_000);
    const r2 = await core.syncConnection(user.id, "gmail");
    expect(r2.status).toBe("error");
    expect(await core.listFilteredNotices(user.id)).toEqual([]);

    // Failure 3: moves to filteredNotices with reason "unreadable" and webUrl
    clock.advanceMs(60_000);
    const r3 = await core.syncConnection(user.id, "gmail");
    expect(r3.status).toBe("error");
    expect(r3.filteredCount).toBe(1);

    const filtered = await core.listFilteredNotices(user.id);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toMatchObject({
      source: "gmail",
      externalId: "gm-unreadable",
      sentAt: "2027-01-10T01:00:00.000Z",
      reason: "unreadable",
      webUrl,
    });

    // Privacy invariant: zero subject or body persisted anywhere in store
    const serialized = JSON.stringify({
      items: await store.listItems(user.id),
      filtered: await store.listFilteredNotices(user.id),
      connections: await store.getConnections(user.id),
    });
    expect(serialized).not.toContain(secretSubject);
    expect(serialized).not.toContain(secretBody);

    // Run 4: stopped retrying -> 0 additional AI calls and sync finishes cleanly
    clock.advanceMs(60_000);
    const r4 = await core.syncConnection(user.id, "gmail");
    expect(r4.status).toBe("synced");
    expect(aiReader.calls).toHaveLength(3);
  });

  it("prevents overlapping concurrent syncs on the same connection via per-connection lock without creating duplicates", async () => {
    let resolveAi!: () => void;
    const aiGate = new Promise<void>((resolve) => {
      resolveAi = resolve;
    });

    const { core, aiReader } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-lock-1",
          sender: "Khoa CNTT",
          sentAt: "2027-01-10T01:00:00.000Z",
          text: "Hội thảo AI lúc 15:00-17:00 ngày 12/1 tại Hội trường A.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-lock-1",
        },
      ],
      aiHandler: async ({ notices }) => {
        await aiGate;
        return {
          results: notices.map((n) => ({
            externalId: n.externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Hội thảo AI",
                date: "2027-01-12",
                startTime: "15:00",
                endTime: "17:00",
                location: "Hội trường A",
                quote: "Hội thảo AI lúc 15:00-17:00 ngày 12/1 tại Hội trường A.",
              },
            ],
          })),
        };
      },
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-lock",
      email: "lock@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });

    const firstPromise = core.syncConnection(user.id, "gmail");
    // Second overlapping sync starts immediately while first holds lock
    const secondResult = await core.syncConnection(user.id, "gmail");
    expect(secondResult.status).toBe("skipped_locked");
    expect(secondResult.createdItemIds).toEqual([]);

    resolveAi();
    const firstResult = await firstPromise;
    expect(firstResult.status).toBe("synced");
    expect(firstResult.createdItemIds).toHaveLength(1);
    expect(aiReader.calls).toHaveLength(1);

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(1);
  });

  it("marks Gmail connection as expired when NoticeSource reports CONNECTION_EXPIRED without losing existing schedule", async () => {
    const { core, store, noticeSource } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-before-expire",
          sender: "GV",
          sentAt: "2027-01-10T01:00:00.000Z",
          text: "Nộp đồ án trước ngày 15/1.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-before-expire",
        },
      ],
      aiHandler: ({ notices }) => ({
        results: notices.map((n) => ({
          externalId: n.externalId,
          hasSchedule: true,
          items: [
            {
              kind: "deadline",
              title: "Nộp đồ án",
              date: "2027-01-15",
              quote: "Nộp đồ án trước ngày 15/1.",
            },
          ],
        })),
      }),
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-expire",
      email: "expire@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });

    const first = await core.syncConnection(user.id, "gmail");
    expect(first.status).toBe("synced");

    // Simulate Google invalid_grant / expired token on next fetch
    noticeSource.fetchNotices = async () => {
      const err = new Error(
        "Kết nối Gmail đã hết hạn hoặc bị thu hồi. Vui lòng kết nối lại."
      ) as Error & { code?: string };
      err.code = "CONNECTION_EXPIRED";
      throw err;
    };

    const second = await core.syncConnection(user.id, "gmail");
    expect(second.status).toBe("error");
    expect(second.error).toContain("hết hạn");

    const view = await core.getScheduleView(user.id);
    expect(view.connections[0].status).toBe("expired");
    // Existing schedule items are preserved intact!
    expect(view.draftItems).toHaveLength(1);
    expect(view.draftItems[0].title).toBe("Nộp đồ án");

    // Verify stored connection status too
    const storedConns = await store.getConnections(user.id);
    expect(storedConns[0].status).toBe("expired");
  });

  it("persists zero email subjects or unquoted bodies anywhere in store across extracted and filtered notices", async () => {
    const subj1 = "SUBJECT-SECRET-ALPHA";
    const body1Private = "PRIVATE-BODY-ALPHA-DO-NOT-STORE";
    const quote1 = "Lớp học bù lúc 10:00-12:00 ngày 14/1 tại phòng B105.";
    const subj2 = "SUBJECT-SECRET-BETA";
    const body2Private = "PRIVATE-BODY-BETA-ADVERTISEMENT";
    const subj3 = "SUBJECT-SECRET-GAMMA";
    const body3Private = "PRIVATE-BODY-GAMMA-PAST-EVENT";

    const { core, store } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-priv-1",
          sender: "GV A",
          sentAt: "2027-01-10T01:00:00.000Z",
          subject: subj1,
          text: `${body1Private}\n${quote1}`,
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-priv-1",
        },
        {
          source: "gmail",
          externalId: "gm-priv-2",
          sender: "Quảng cáo",
          sentAt: "2027-01-10T01:10:00.000Z",
          subject: subj2,
          text: body2Private,
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-priv-2",
        },
        {
          source: "gmail",
          externalId: "gm-priv-3",
          sender: "GV B",
          sentAt: "2027-01-08T01:00:00.000Z",
          subject: subj3,
          text: `${body3Private} Sự kiện đã qua ngày 8/1.`,
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-priv-3",
        },
      ],
      aiHandler: () => ({
        results: [
          {
            externalId: "gm-priv-1",
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Học bù",
                date: "2027-01-14",
                startTime: "10:00",
                endTime: "12:00",
                location: "Phòng B105",
                quote: quote1,
              },
            ],
          },
          {
            externalId: "gm-priv-2",
            hasSchedule: false,
            items: [],
          },
          {
            externalId: "gm-priv-3",
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Sự kiện đã qua",
                date: "2027-01-08",
                startTime: "09:00",
                endTime: "10:00",
                quote: "Sự kiện đã qua ngày 8/1.",
              },
            ],
          },
        ],
      }),
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-priv",
      email: "priv@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });

    const syncRes = await core.syncConnection(user.id, "gmail");
    expect(syncRes.status).toBe("synced");
    expect(syncRes.createdItemIds).toHaveLength(1);
    expect(syncRes.filteredCount).toBe(2);

    const dump = JSON.stringify({
      items: await store.listItems(user.id),
      filtered: await store.listFilteredNotices(user.id),
      connections: await store.getConnections(user.id),
      user: await store.getUser(user.id),
    });

    expect(dump).toContain(quote1);
    for (const secret of [
      subj1,
      body1Private,
      subj2,
      body2Private,
      subj3,
      body3Private,
    ]) {
      expect(dump).not.toContain(secret);
    }
  });
});
