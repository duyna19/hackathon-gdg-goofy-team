import { describe, expect, it } from "vitest";
import { createUniFlowCore } from "@/core/engine";
import { MemoryStore } from "@/adapters/memory-store";
import {
  FakeAiReader,
  FakeClock,
  FakeNoticeSource,
  FakePushSender,
} from "@/adapters/fakes";

describe("UniFlowCore public interface", () => {
  it("reports storage health using the injected Store and Clock offline", async () => {
    const store = new MemoryStore({ schemaVersion: "0001" });
    const clock = new FakeClock("2027-01-05T02:00:00.000Z"); // 09:00 Vietnam time

    const core = createUniFlowCore({
      noticeSource: new FakeNoticeSource(),
      aiReader: new FakeAiReader(),
      store,
      pushSender: new FakePushSender(),
      clock,
    });

    const health = await core.checkHealth();

    expect(health).toEqual({
      ok: true,
      storageMode: "memory",
      schemaVersion: "0001",
      checkedAt: "2027-01-05T02:00:00.000Z",
    });
  });

  it("returns schedule view with Vietnam timezone date and week summary from Clock", async () => {
    const store = new MemoryStore();
    // 2027-01-05T18:30:00Z is 2027-01-06 01:30 in Asia/Ho_Chi_Minh (UTC+7)
    const clock = new FakeClock("2027-01-05T18:30:00.000Z");

    const core = createUniFlowCore({
      noticeSource: new FakeNoticeSource(),
      aiReader: new FakeAiReader(),
      store,
      pushSender: new FakePushSender(),
      clock,
    });

    const view = await core.getScheduleView("student-1");

    expect(view.userId).toBe("student-1");
    expect(view.serverNowIso).toBe("2027-01-05T18:30:00.000Z");
    expect(view.vietnamDate).toBe("2027-01-06");
    expect(view.draftItems).toEqual([]);
    expect(view.officialItems).toEqual([]);
    expect(view.ignoredItems).toEqual([]);
    expect(view.filteredCount).toBe(0);
    expect(view.connections).toEqual([]);
    expect(view.weekSummary).toEqual({
      weekStart: "2027-01-04",
      weekEnd: "2027-01-10",
      pastCount: 0,
      officialCount: 0,
      pendingCount: 0,
      cancelledCount: 0,
    });
  });

  it("wires all five injectable dependencies offline during sync and never persists raw notice text", async () => {
    const store = new MemoryStore();
    const clock = new FakeClock("2027-01-05T02:00:00.000Z"); // 09:00 VN
    const secretBody = "Nội dung nhạy cảm không được phép lưu trong kho dữ liệu.";
    const secretSubject = "Tiêu đề email bí mật không được lưu";
    const verbatimQuote = "Seminar Nhập môn học máy diễn ra 14:00-16:00 ngày 8/1 tại Hội trường C2";

    await store.upsertUser({
      id: "student-1",
      email: "sv@example.edu.vn",
      name: "Sinh viên A",
      isDemo: false,
      demoAiCalls: 0,
      createdAt: clock.now().toISOString(),
    });
    await store.upsertConnection({
      id: "conn-gmail-1",
      userId: "student-1",
      source: "gmail",
      accountEmail: "sv@example.edu.vn",
      status: "active",
      encryptedRefreshToken: "enc-refresh-token",
    });
    await store.savePushSubscription({
      id: "sub-1",
      userId: "student-1",
      endpoint: "https://push.example/device-1",
      p256dh: "p256dh-key",
      auth: "auth-key",
    });

    const noticeSource = new FakeNoticeSource([
      {
        source: "gmail",
        externalId: "msg-101",
        sender: "Khoa CNTT",
        sentAt: "2027-01-05T01:30:00.000Z",
        subject: secretSubject,
        text: `${secretBody} ${verbatimQuote}.`,
        webUrl: "https://mail.google.com/mail/u/0/#inbox/msg-101",
      },
    ]);

    const aiReader = new FakeAiReader(() => ({
      results: [
        {
          externalId: "msg-101",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Seminar Nhập môn học máy",
              date: "2027-01-08",
              startTime: "14:00",
              endTime: "16:00",
              location: "Hội trường C2",
              priority: "medium",
              quote: verbatimQuote,
            },
          ],
        },
      ],
    }));

    const pushSender = new FakePushSender();

    const core = createUniFlowCore({
      noticeSource,
      aiReader,
      store,
      pushSender,
      clock,
    });

    const syncResult = await core.syncConnection("student-1", "gmail");

    expect(syncResult.status).toBe("synced");
    expect(syncResult.fetchedCount).toBe(1);
    expect(syncResult.createdItemIds).toHaveLength(1);
    expect(syncResult.pushSent).toBe(true);

    const view = await core.getScheduleView("student-1");
    expect(view.draftItems).toHaveLength(1);
    expect(view.draftItems[0].title).toBe("Seminar Nhập môn học máy");
    expect(view.draftItems[0].citations[0]?.quote).toBe(verbatimQuote);
    expect(view.connections[0]?.lastSyncedAt).toBe("2027-01-05T02:00:00.000Z");

    // Push contains title/time and never leaks raw email content or subject
    expect(pushSender.sent).toHaveLength(1);
    expect(pushSender.sent[0].payload.title).toContain("Seminar Nhập môn học máy");
    expect(pushSender.sent[0].payload.body).not.toContain(secretBody);
    expect(pushSender.sent[0].payload.body).not.toContain(secretSubject);

    // Privacy invariant: raw email subject & unquoted body never persisted
    const serializedItems = JSON.stringify(await store.listItems("student-1"));
    expect(serializedItems).not.toContain(secretBody);
    expect(serializedItems).not.toContain(secretSubject);
  });

  it("reports unhealthy status when injected Store fails ping", async () => {
    const failingStore = new MemoryStore({
      shouldFailPing: true,
      pingError: "Connection refused",
    });
    const clock = new FakeClock("2027-01-05T03:00:00.000Z");

    const core = createUniFlowCore({
      noticeSource: new FakeNoticeSource(),
      aiReader: new FakeAiReader(),
      store: failingStore,
      pushSender: new FakePushSender(),
      clock,
    });

    const health = await core.checkHealth();
    expect(health).toEqual({
      ok: false,
      storageMode: "memory",
      schemaVersion: null,
      checkedAt: "2027-01-05T03:00:00.000Z",
      error: "Connection refused",
    });
  });

  it("skips AI and push when re-syncing already processed notices, and prunes gone push subscriptions", async () => {
    const store = new MemoryStore();
    const clock = new FakeClock("2027-01-05T02:00:00.000Z");

    await store.upsertConnection({
      id: "conn-1",
      userId: "student-2",
      source: "gmail",
      accountEmail: "sv2@example.edu.vn",
      status: "active",
      encryptedRefreshToken: "enc-token",
    });
    await store.savePushSubscription({
      id: "sub-gone",
      userId: "student-2",
      endpoint: "https://push.example/expired-device",
      p256dh: "k1",
      auth: "a1",
    });

    const noticeSource = new FakeNoticeSource([
      {
        source: "gmail",
        externalId: "msg-202",
        sentAt: "2027-01-05T01:00:00.000Z",
        text: "Nộp báo cáo Lab 3 trước 6/1.",
      },
    ]);
    const aiReader = new FakeAiReader(() => ({
      results: [
        {
          externalId: "msg-202",
          hasSchedule: true,
          items: [
            {
              kind: "deadline",
              title: "Báo cáo Lab 3",
              date: "2027-01-06",
              quote: "Nộp báo cáo Lab 3 trước 6/1.",
            },
          ],
        },
      ],
    }));
    const pushSender = new FakePushSender();
    pushSender.markEndpointGone("https://push.example/expired-device");

    const core = createUniFlowCore({
      noticeSource,
      aiReader,
      store,
      pushSender,
      clock,
    });

    const first = await core.syncConnection("student-2", "gmail");
    expect(first.createdItemIds).toHaveLength(1);
    expect(first.pushSent).toBe(false);
    expect(await store.listPushSubscriptions("student-2")).toEqual([]);
    expect(aiReader.calls).toHaveLength(1);

    clock.advanceMs(30_000);
    const second = await core.syncConnection("student-2", "gmail");
    expect(second.createdItemIds).toHaveLength(0);
    expect(second.pushSent).toBe(false);
    expect(aiReader.calls).toHaveLength(1);
  });
});
