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
  const clock = new FakeClock(options?.nowIso ?? "2027-01-10T02:00:00.000Z"); // 09:00 VN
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

describe("UniFlowCore background sync & 'mới' badge lifecycle (Ticket #15)", () => {
  it("marks newly synced items as isNew=true and clears the 'mới' badge via markItemSeen, edit, approve, or dismiss", async () => {
    const { core, clock } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-new-1",
          sender: "Phòng Đào tạo",
          sentAt: "2027-01-10T01:30:00.000Z",
          text: "Lịch thi cuối kỳ Mạng máy tính lúc 08:00-10:00 ngày 15/1 tại phòng A101.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-new-1",
        },
        {
          source: "gmail",
          externalId: "gm-new-2",
          sender: "GV CSDL",
          sentAt: "2027-01-10T01:40:00.000Z",
          text: "Nộp báo cáo CSDL trước ngày 16/1.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-new-2",
        },
        {
          source: "gmail",
          externalId: "gm-new-3",
          sender: "CLB Tin học",
          sentAt: "2027-01-10T01:45:00.000Z",
          text: "Họp CLB Tin học lúc 18:00-19:30 ngày 17/1 tại B101.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-new-3",
        },
        {
          source: "gmail",
          externalId: "gm-new-4",
          sender: "Khoa CNTT",
          sentAt: "2027-01-10T01:50:00.000Z",
          text: "Hội thảo kỹ năng mềm lúc 15:00-17:00 ngày 18/1 tại Hội trường A.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-new-4",
        },
      ],
      aiHandler: ({ notices }) => ({
        results: notices.map((n) => {
          if (n.externalId === "gm-new-1") {
            return {
              externalId: n.externalId,
              hasSchedule: true,
              items: [
                {
                  kind: "event",
                  title: "Thi cuối kỳ Mạng máy tính",
                  date: "2027-01-15",
                  startTime: "08:00",
                  endTime: "10:00",
                  location: "Phòng A101",
                  quote:
                    "Lịch thi cuối kỳ Mạng máy tính lúc 08:00-10:00 ngày 15/1 tại phòng A101.",
                },
              ],
            };
          }
          if (n.externalId === "gm-new-2") {
            return {
              externalId: n.externalId,
              hasSchedule: true,
              items: [
                {
                  kind: "deadline",
                  title: "Nộp báo cáo CSDL",
                  date: "2027-01-16",
                  quote: "Nộp báo cáo CSDL trước ngày 16/1.",
                },
              ],
            };
          }
          if (n.externalId === "gm-new-3") {
            return {
              externalId: n.externalId,
              hasSchedule: true,
              items: [
                {
                  kind: "event",
                  title: "Họp CLB Tin học",
                  date: "2027-01-17",
                  startTime: "18:00",
                  endTime: "19:30",
                  location: "B101",
                  quote: "Họp CLB Tin học lúc 18:00-19:30 ngày 17/1 tại B101.",
                },
              ],
            };
          }
          return {
            externalId: n.externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Hội thảo kỹ năng mềm",
                date: "2027-01-18",
                startTime: "15:00",
                endTime: "17:00",
                location: "Hội trường A",
                quote:
                  "Hội thảo kỹ năng mềm lúc 15:00-17:00 ngày 18/1 tại Hội trường A.",
              },
            ],
          };
        }),
      }),
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-seen-lifecycle",
      email: "seen@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });

    const syncRes = await core.syncConnection(user.id, "gmail");
    expect(syncRes.status).toBe("synced");
    expect(syncRes.createdItemIds).toHaveLength(4);

    const viewBeforeSeen = await core.getScheduleView(user.id);
    expect(viewBeforeSeen.draftItems).toHaveLength(4);
    expect(viewBeforeSeen.draftItems.every((i) => i.isNew)).toBe(true);

    const [firstItem, secondItem, thirdItem, fourthItem] =
      viewBeforeSeen.draftItems;

    // Opening/viewing firstItem clears "mới" without affecting secondItem
    clock.advanceMs(30_000);
    const seenRes = await core.markItemSeen(user.id, firstItem.id);
    expect(seenRes.ok).toBe(true);
    if (!seenRes.ok) return;
    expect(seenRes.item.id).toBe(firstItem.id);
    expect(seenRes.item.isNew).toBe(false);

    const viewAfterSeen = await core.getScheduleView(user.id);
    const reloadedFirst = viewAfterSeen.draftItems.find(
      (i) => i.id === firstItem.id
    )!;
    const reloadedSecond = viewAfterSeen.draftItems.find(
      (i) => i.id === secondItem.id
    )!;
    expect(reloadedFirst.isNew).toBe(false);
    expect(reloadedSecond.isNew).toBe(true);

    // Calling markItemSeen again on an already-seen item is idempotent
    const seenAgain = await core.markItemSeen(user.id, firstItem.id);
    expect(seenAgain.ok).toBe(true);
    if (seenAgain.ok) {
      expect(seenAgain.item.isNew).toBe(false);
    }

    // Editing an unseen item also clears "mới"
    const editedSecond = await core.editItem(user.id, secondItem.id, {
      location: "Nộp qua LMS",
    });
    expect(editedSecond.ok).toBe(true);
    if (editedSecond.ok) {
      expect(editedSecond.item.isNew).toBe(false);
    }

    // Approving an unseen item clears "mới"
    const approvedThird = await core.approveItem(user.id, thirdItem.id);
    expect(approvedThird.ok).toBe(true);
    if (approvedThird.ok) {
      expect(approvedThird.item.isNew).toBe(false);
    }

    // Dismissing an unseen item clears "mới"
    const dismissedFourth = await core.dismissItem(user.id, fourthItem.id);
    expect(dismissedFourth.ok).toBe(true);
    if (dismissedFourth.ok) {
      expect(dismissedFourth.item.isNew).toBe(false);
    }

    // Missing item returns not_found
    const missing = await core.markItemSeen(user.id, "does-not-exist");
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.code).toBe("not_found");
    }
  });

  it("isolates failing and expired connections in syncAllConnections so remaining active connections still complete cleanly", async () => {
    const { core, store, noticeSource } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      aiHandler: ({ notices }) => ({
        results: notices.map((n) => ({
          externalId: n.externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: `Sự kiện từ ${n.externalId}`,
              date: "2027-01-14",
              startTime: "14:00",
              endTime: "16:00",
              location: "Phòng B202",
              quote: n.text,
            },
          ],
        })),
      }),
    });

    const userError = await core.connectGmailAccount({
      googleSub: "sub-conn-error",
      email: "error@example.edu.vn",
      encryptedRefreshToken: "enc-err",
    });
    const userExpired = await core.connectGmailAccount({
      googleSub: "sub-conn-expired",
      email: "expired@example.edu.vn",
      encryptedRefreshToken: "enc-exp",
    });
    const userHealthy = await core.connectGmailAccount({
      googleSub: "sub-conn-healthy",
      email: "healthy@example.edu.vn",
      encryptedRefreshToken: "enc-ok",
    });

    // Seed an existing item for userExpired first so we verify it is preserved on expiry
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gm-exp-initial",
        sender: "GV",
        sentAt: "2027-01-10T01:00:00.000Z",
        text: "Buổi học cũ lúc 14:00-16:00 ngày 14/1 tại B202.",
      },
    ]);
    await core.syncConnection(userExpired.user.id, "gmail");

    // Configure per-connection behavior: error, expired, and healthy
    noticeSource.fetchNotices = async (connection) => {
      if (connection.userId === userError.user.id) {
        throw new Error("Gmail API 500 Internal Server Error");
      }
      if (connection.userId === userExpired.user.id) {
        const err = new Error(
          "Kết nối Gmail đã hết hạn. Vui lòng kết nối lại."
        ) as Error & { code?: string };
        err.code = "CONNECTION_EXPIRED";
        throw err;
      }
      if (connection.userId === userHealthy.user.id) {
        return {
          notices: [
            {
              source: "gmail",
              externalId: "gm-healthy-1",
              sender: "Khoa CNTT",
              sentAt: "2027-01-10T01:45:00.000Z",
              text: "Lớp học bù lúc 14:00-16:00 ngày 14/1 tại Phòng B202.",
              webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-healthy-1",
            },
          ],
        };
      }
      return { notices: [] };
    };

    const summary = await core.syncAllConnections();

    expect(summary.totalConnections).toBe(3);
    expect(summary.syncedCount).toBe(1);
    expect(summary.errorCount).toBe(2);
    expect(summary.skippedLockedCount).toBe(0);
    expect(summary.totalCreatedItems).toBe(1);
    expect(summary.results).toHaveLength(3);

    const errorEntry = summary.results.find(
      (r) => r.connectionId === userError.connection.id
    )!;
    const expiredEntry = summary.results.find(
      (r) => r.connectionId === userExpired.connection.id
    )!;
    const healthyEntry = summary.results.find(
      (r) => r.connectionId === userHealthy.connection.id
    )!;

    expect(errorEntry.status).toBe("error");
    expect(errorEntry.error).toContain("500");

    expect(expiredEntry.status).toBe("error");
    expect(expiredEntry.error).toContain("hết hạn");

    expect(healthyEntry.status).toBe("synced");
    expect(healthyEntry.createdCount).toBe(1);

    // Healthy user received their new item with isNew=true
    const healthyView = await core.getScheduleView(userHealthy.user.id);
    expect(healthyView.draftItems).toHaveLength(1);
    expect(healthyView.draftItems[0].isNew).toBe(true);
    expect(healthyView.draftItems[0].title).toBe("Sự kiện từ gm-healthy-1");

    // Expired user was marked expired and kept their prior item
    const expiredView = await core.getScheduleView(userExpired.user.id);
    expect(expiredView.connections[0].status).toBe("expired");
    expect(expiredView.draftItems).toHaveLength(1);

    // Next cron run skips the now-expired connection and only queries remaining active ones
    const activeAfter = await store.listActiveConnections();
    expect(activeAfter.map((c) => c.id)).not.toContain(
      userExpired.connection.id
    );
  });

  it("produces the exact same schedule with zero duplicates when cron syncAllConnections and manual syncConnection overlap concurrently", async () => {
    const sharedNotices: RawNotice[] = [
      {
        source: "gmail",
        externalId: "gm-overlap-1",
        sender: "Khoa CNTT",
        sentAt: "2027-01-10T01:30:00.000Z",
        text: "Buổi bảo vệ đồ án lúc 09:00-11:00 ngày 15/1 tại Hội trường B.",
        webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-overlap-1",
      },
      {
        source: "gmail",
        externalId: "gm-overlap-2",
        sender: "GV Hệ điều hành",
        sentAt: "2027-01-10T01:40:00.000Z",
        text: "Hạn nộp bài thực hành 3 trước 23:59 ngày 16/1.",
        webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-overlap-2",
      },
    ];

    const makeAiOutput = (notices: RawNotice[]) => ({
      results: notices.map((n) => {
        if (n.externalId === "gm-overlap-1") {
          return {
            externalId: n.externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event" as const,
                title: "Bảo vệ đồ án",
                date: "2027-01-15",
                startTime: "09:00",
                endTime: "11:00",
                location: "Hội trường B",
                quote:
                  "Buổi bảo vệ đồ án lúc 09:00-11:00 ngày 15/1 tại Hội trường B.",
              },
            ],
          };
        }
        return {
          externalId: n.externalId,
          hasSchedule: true,
          items: [
            {
              kind: "deadline" as const,
              title: "Nộp bài thực hành 3",
              date: "2027-01-16",
              startTime: "23:59",
              quote: "Hạn nộp bài thực hành 3 trước 23:59 ngày 16/1.",
            },
          ],
        };
      }),
    });

    // Baseline: single clean sync
    const baseline = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: sharedNotices,
      aiHandler: ({ notices }) => makeAiOutput(notices),
    });
    const baseLogin = await baseline.core.connectGmailAccount({
      googleSub: "sub-overlap",
      email: "overlap@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });
    await baseline.core.syncConnection(baseLogin.user.id, "gmail");
    const baselineView = await baseline.core.getScheduleView(baseLogin.user.id);

    // Concurrent: cron syncAllConnections + manual syncConnection start at the same time
    let releaseAi!: () => void;
    const aiGate = new Promise<void>((resolve) => {
      releaseAi = resolve;
    });

    const concurrent = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: sharedNotices,
      aiHandler: async ({ notices }) => {
        await aiGate;
        return makeAiOutput(notices);
      },
    });
    const concLogin = await concurrent.core.connectGmailAccount({
      googleSub: "sub-overlap",
      email: "overlap@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });

    const cronPromise = concurrent.core.syncAllConnections();
    const manualPromise = concurrent.core.syncConnection(
      concLogin.user.id,
      "gmail"
    );

    // Let both reach lock/AI gate, then release AI
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    releaseAi();

    const [cronRes, manualRes] = await Promise.all([
      cronPromise,
      manualPromise,
    ]);

    const statuses = [cronRes.results[0].status, manualRes.status].sort();
    expect(statuses).toEqual(["skipped_locked", "synced"]);
    expect(concurrent.aiReader.calls).toHaveLength(1);

    // Follow-up run 10 seconds later inside the 2-minute overlap window also creates 0 duplicates
    concurrent.clock.advanceMs(10_000);
    const followUp = await concurrent.core.syncAllConnections();
    expect(followUp.syncedCount).toBe(1);
    expect(followUp.totalCreatedItems).toBe(0);
    expect(concurrent.aiReader.calls).toHaveLength(1);

    const concurrentView = await concurrent.core.getScheduleView(
      concLogin.user.id
    );

    // Compare schedule contents (ignoring random UUIDs)
    const normalize = (items: typeof baselineView.draftItems) =>
      items.map((i) => ({
        kind: i.kind,
        status: i.status,
        title: i.title,
        date: i.date,
        startTime: i.startTime,
        endTime: i.endTime,
        location: i.location,
        isNew: i.isNew,
        noticeKeys: i.citations.map((c) => c.noticeKey),
      }));

    expect(normalize(concurrentView.draftItems)).toEqual(
      normalize(baselineView.draftItems)
    );
    expect(concurrentView.draftItems).toHaveLength(2);
  });
});
