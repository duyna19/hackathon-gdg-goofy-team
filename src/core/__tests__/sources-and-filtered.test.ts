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
  subjects?: Record<string, { subject?: string; webUrl?: string }>;
  aiHandler?: ConstructorParameters<typeof FakeAiReader>[0];
}) {
  const store = new MemoryStore({ schemaVersion: "0001" });
  const clock = new FakeClock(options?.nowIso ?? "2027-01-10T02:00:00.000Z"); // 09:00 VN
  const noticeSource = new FakeNoticeSource(
    options?.notices ?? [],
    options?.subjects ?? {}
  );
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

describe("UniFlowCore Sources & Filtered Notices (Ticket #14)", () => {
  it("returns Gmail status, mailbox email, lastSyncedAt, and marks Outlook & Teams as not connectable with quick-paste link", async () => {
    const { core } = setupCore({
      nowIso: "2027-01-10T02:30:00.000Z",
      notices: [],
    });

    // Before connecting Gmail (demo user)
    const demoUser = await core.startDemoSession();
    const disconnectedView = await core.getSourcesView(demoUser.id);
    expect(disconnectedView.gmail).toEqual({
      source: "gmail",
      status: "disconnected",
    });

    const outlookEntry = disconnectedView.sources.find(
      (s) => s.source === "outlook"
    );
    const teamsEntry = disconnectedView.sources.find(
      (s) => s.source === "teams"
    );
    expect(outlookEntry).toMatchObject({
      source: "outlook",
      connectable: false,
      status: "unsupported",
      quickPasteHref: "/dan-nhanh",
    });
    expect(teamsEntry).toMatchObject({
      source: "teams",
      connectable: false,
      status: "unsupported",
      quickPasteHref: "/dan-nhanh",
    });

    // After connecting & syncing Gmail
    const { user } = await core.connectGmailAccount({
      googleSub: "sub-sources-1",
      email: "sv-nguon@example.edu.vn",
      name: "Sinh viên Nguồn",
      encryptedRefreshToken: "enc-refresh-1",
    });
    await core.syncConnection(user.id, "gmail");

    const connectedView = await core.getSourcesView(user.id);
    expect(connectedView.gmail).toEqual({
      source: "gmail",
      status: "connected",
      accountEmail: "sv-nguon@example.edu.vn",
      lastSyncedAt: "2027-01-10T02:30:00.000Z",
    });
    expect(
      connectedView.sources.find((s) => s.source === "gmail")
    ).toMatchObject({
      source: "gmail",
      connectable: true,
      status: "connected",
      accountEmail: "sv-nguon@example.edu.vn",
      lastSyncedAt: "2027-01-10T02:30:00.000Z",
    });
  });

  it("disconnects Gmail by revoking access at Google first, removing the token from Store, preserving existing schedule, and stopping future syncs", async () => {
    const eventsOrder: string[] = [];
    const { core, store, noticeSource } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-keep-1",
          sender: "Phòng Đào tạo",
          sentAt: "2027-01-10T01:00:00.000Z",
          text: "Thi cuối kỳ lúc 08:00-10:00 ngày 15/1 tại phòng A101.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-keep-1",
        },
      ],
      aiHandler: ({ notices }) => ({
        results: notices.map((n) => ({
          externalId: n.externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Thi cuối kỳ",
              date: "2027-01-15",
              startTime: "08:00",
              endTime: "10:00",
              location: "Phòng A101",
              quote: "Thi cuối kỳ lúc 08:00-10:00 ngày 15/1 tại phòng A101.",
            },
          ],
        })),
      }),
    });

    const { user, connection } = await core.connectGmailAccount({
      googleSub: "sub-disconnect-1",
      email: "sv-disconnect@example.edu.vn",
      encryptedRefreshToken: "enc-refresh-secret-to-delete",
      encryptedAccessToken: "enc-access-secret-to-delete",
    });

    const initialSync = await core.syncConnection(user.id, "gmail");
    expect(initialSync.status).toBe("synced");
    expect(initialSync.createdItemIds).toHaveLength(1);
    const approved = await core.approveItem(
      user.id,
      initialSync.createdItemIds[0]
    );
    expect(approved.ok).toBe(true);

    // Observe strict call order: revokeAccess at provider MUST happen BEFORE deleteConnection in Store
    const origRevoke = noticeSource.revokeAccess.bind(noticeSource);
    noticeSource.revokeAccess = async (conn) => {
      eventsOrder.push(`revoke:${conn.id}`);
      // Token must still be present in Store when revokeAccess is called
      const connsDuringRevoke = await store.getConnections(user.id);
      expect(connsDuringRevoke).toHaveLength(1);
      return origRevoke(conn);
    };

    const origDelete = store.deleteConnection.bind(store);
    store.deleteConnection = async (uid, src) => {
      eventsOrder.push(`delete:${uid}:${src}`);
      return origDelete(uid, src);
    };

    const disconnectRes = await core.disconnectSource(user.id, "gmail");
    expect(disconnectRes).toEqual({
      ok: true,
      source: "gmail",
      disconnected: true,
      revokedAtProvider: true,
    });

    // Revoke happened strictly before store deletion
    expect(eventsOrder).toEqual([
      `revoke:${connection.id}`,
      `delete:${user.id}:gmail`,
    ]);
    expect(noticeSource.revokedConnectionIds).toEqual([connection.id]);

    // Token and connection record are completely gone from Store
    const remainingConnections = await store.getConnections(user.id);
    expect(remainingConnections).toEqual([]);
    expect(JSON.stringify(remainingConnections)).not.toContain(
      "enc-refresh-secret-to-delete"
    );

    // Sources view reflects disconnected state
    const sourcesAfter = await core.getSourcesView(user.id);
    expect(sourcesAfter.gmail).toEqual({
      source: "gmail",
      status: "disconnected",
    });

    // Existing schedule items remain intact
    const scheduleAfter = await core.getScheduleView(user.id);
    expect(scheduleAfter.officialItems).toHaveLength(1);
    expect(scheduleAfter.officialItems[0].title).toBe("Thi cuối kỳ");

    // Future syncs stop reading that mailbox
    const fetchCallsBefore = noticeSource.fetchCalls.length;
    const syncAfter = await core.syncConnection(user.id, "gmail");
    expect(syncAfter.status).toBe("not_found");
    expect(noticeSource.fetchCalls.length).toBe(fetchCallsBefore);
  });

  it("returns both filtered and unreadable notices, fetches Gmail live subjects without persisting them, and keeps quick-paste notices to source and sentAt only", async () => {
    const liveSubjectFiltered = "Bản tin CLB tuần này (chỉ đọc trực tiếp)";
    const liveSubjectUnreadable = "Thư định dạng lạ không đọc được";
    const pastedSecretContent =
      "Tin nhắn Teams nội bộ không có lịch — không được lưu lại!";

    const { core, store, clock, noticeSource, aiReader } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-filtered-1",
          sender: "Bản tin CLB",
          sentAt: "2027-01-10T01:30:00.000Z",
          subject: liveSubjectFiltered,
          text: "Chúc mừng năm mới toàn thể sinh viên!",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-filtered-1",
        },
      ],
      subjects: {
        "gm-filtered-1": {
          subject: liveSubjectFiltered,
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-filtered-1",
        },
        "gm-unreadable-1": {
          subject: liveSubjectUnreadable,
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-unreadable-1",
        },
      },
      aiHandler: ({ notices }) => ({
        results: notices.map((n) => ({
          externalId: n.externalId,
          hasSchedule: false,
          items: [],
        })),
      }),
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-filtered-1",
      email: "sv-loc@example.edu.vn",
      encryptedRefreshToken: "enc-refresh-filtered",
    });

    // 1. Sync a Gmail notice with no schedule -> filtered (no_schedule)
    const sync1 = await core.syncConnection(user.id, "gmail");
    expect(sync1.status).toBe("synced");
    expect(sync1.filteredCount).toBe(1);

    // 2. Sync a second Gmail notice that fails AI 3 times -> filtered (unreadable)
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gm-unreadable-1",
        sender: "Phòng Đào tạo",
        sentAt: "2027-01-10T01:45:00.000Z",
        subject: liveSubjectUnreadable,
        text: "Nội dung lỗi khiến AI không đọc được.",
        webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-unreadable-1",
      },
    ]);
    aiReader.setHandler(() => {
      throw new Error("Gemini 500 internal error");
    });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      clock.advanceMs(60_000);
      await core.syncConnection(user.id, "gmail");
    }

    // 3. Quick-paste a Teams notice with no schedule
    aiReader.setHandler(({ notices }) => ({
      results: notices.map((n) => ({
        externalId: n.externalId,
        hasSchedule: false,
        items: [],
      })),
    }));
    const pasteRes = await core.ingestQuickPaste(user.id, {
      source: "teams",
      sentAt: "2027-01-10T01:55:00.000Z",
      text: pastedSecretContent,
    });
    expect(pasteRes.status).toBe("filtered_no_schedule");

    // Fetch live view via public interface
    const filteredView = await core.getFilteredNoticesView(user.id);
    expect(filteredView.gmailStatus).toBe("connected");
    expect(filteredView.liveSubjectsStatus).toBe("loaded");
    expect(filteredView.items).toHaveLength(3);

    // Sorted newest sentAt first: teams (01:55), unreadable gmail (01:45), no_schedule gmail (01:30)
    const teamsItem = filteredView.items.find((i) => i.source === "teams");
    expect(teamsItem).toMatchObject({
      source: "teams",
      viaQuickPaste: true,
      sentAt: "2027-01-10T01:55:00.000Z",
      reason: "no_schedule",
    });
    expect(teamsItem?.liveSubject).toBeUndefined();
    expect(teamsItem?.webUrl).toBeUndefined();
    expect(JSON.stringify(teamsItem)).not.toContain(pastedSecretContent);

    const unreadableItem = filteredView.items.find(
      (i) => i.reason === "unreadable"
    );
    expect(unreadableItem).toMatchObject({
      source: "gmail",
      viaQuickPaste: false,
      sentAt: "2027-01-10T01:45:00.000Z",
      reason: "unreadable",
      reasonLabel: "không đọc được",
      liveSubject: liveSubjectUnreadable,
      webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-unreadable-1",
    });

    const filteredGmailItem = filteredView.items.find(
      (i) => i.source === "gmail" && i.reason === "no_schedule"
    );
    expect(filteredGmailItem).toMatchObject({
      source: "gmail",
      viaQuickPaste: false,
      sentAt: "2027-01-10T01:30:00.000Z",
      reason: "no_schedule",
      liveSubject: liveSubjectFiltered,
      webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-filtered-1",
    });

    // Privacy invariant: NEVER persisted live subjects or pasted content in Store!
    const storedFiltered = await store.listFilteredNotices(user.id);
    const serializedStore = JSON.stringify(storedFiltered);
    expect(serializedStore).not.toContain(liveSubjectFiltered);
    expect(serializedStore).not.toContain(liveSubjectUnreadable);
    expect(serializedStore).not.toContain(pastedSecretContent);
  });

  it("changes Gmail status to expired on CONNECTION_EXPIRED, preserves existing schedule items, falls back gracefully in filtered view, and recovers on reconnect", async () => {
    const { core, noticeSource } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-schedule-1",
          sender: "GV",
          sentAt: "2027-01-10T01:00:00.000Z",
          text: "Buổi học bù lúc 09:00-11:00 ngày 14/1 tại phòng B202.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-schedule-1",
        },
        {
          source: "gmail",
          externalId: "gm-promo-1",
          sender: "CLB",
          sentAt: "2027-01-10T01:10:00.000Z",
          text: "Thông báo tuyển thành viên CLB nhiếp ảnh.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-promo-1",
        },
      ],
      aiHandler: () => ({
        results: [
          {
            externalId: "gm-schedule-1",
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Học bù phòng B202",
                date: "2027-01-14",
                startTime: "09:00",
                endTime: "11:00",
                location: "Phòng B202",
                quote: "Buổi học bù lúc 09:00-11:00 ngày 14/1 tại phòng B202.",
              },
            ],
          },
          {
            externalId: "gm-promo-1",
            hasSchedule: false,
            items: [],
          },
        ],
      }),
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-expired-flow",
      email: "sv-hethan@example.edu.vn",
      encryptedRefreshToken: "enc-refresh-old",
    });

    const firstSync = await core.syncConnection(user.id, "gmail");
    expect(firstSync.status).toBe("synced");
    expect(firstSync.createdItemIds).toHaveLength(1);

    // Approve the item so we verify official schedule survives expiration too
    await core.approveItem(user.id, firstSync.createdItemIds[0]);

    // Token expires at Google
    let liveSubjectCalls = 0;
    noticeSource.fetchNotices = async () => {
      const err = new Error(
        "Kết nối Gmail đã hết hạn hoặc bị thu hồi. Vui lòng kết nối lại."
      ) as Error & { code?: string };
      err.code = "CONNECTION_EXPIRED";
      throw err;
    };
    noticeSource.fetchLiveSubjects = async () => {
      liveSubjectCalls += 1;
      return {};
    };

    const expiredSync = await core.syncConnection(user.id, "gmail");
    expect(expiredSync.status).toBe("error");

    // Sources view flips to expired while retaining email & lastSyncedAt
    const sourcesView = await core.getSourcesView(user.id);
    expect(sourcesView.gmail).toMatchObject({
      source: "gmail",
      status: "expired",
      accountEmail: "sv-hethan@example.edu.vn",
      lastSyncedAt: "2027-01-10T02:00:00.000Z",
    });

    // Existing schedule items remain intact and ScheduleView shows expired status
    const scheduleView = await core.getScheduleView(user.id);
    expect(scheduleView.officialItems).toHaveLength(1);
    expect(scheduleView.officialItems[0].title).toBe("Học bù phòng B202");
    expect(scheduleView.connections[0].status).toBe("expired");

    // Filtered view gracefully falls back without calling fetchLiveSubjects
    const filteredView = await core.getFilteredNoticesView(user.id);
    expect(liveSubjectCalls).toBe(0);
    expect(filteredView.gmailStatus).toBe("expired");
    expect(filteredView.liveSubjectsStatus).toBe("expired");
    expect(filteredView.items).toHaveLength(1);
    expect(filteredView.items[0].liveSubject).toBeUndefined();
    expect(filteredView.items[0].webUrl).toBe(
      "https://mail.google.com/mail/u/0/#inbox/gm-promo-1"
    );

    // Reconnecting Gmail restores status to connected while keeping all schedule items
    await core.connectGmailAccount({
      googleSub: "sub-expired-flow",
      email: "sv-hethan@example.edu.vn",
      encryptedRefreshToken: "enc-refresh-new",
    });
    const reconnectedSources = await core.getSourcesView(user.id);
    expect(reconnectedSources.gmail.status).toBe("connected");
    expect((await core.getScheduleView(user.id)).officialItems).toHaveLength(1);
  });

  it("gracefully handles live subject fetch failures and CONNECTION_EXPIRED during getFilteredNoticesView", async () => {
    const { core, noticeSource } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-live-err-1",
          sender: "Bản tin",
          sentAt: "2027-01-10T01:00:00.000Z",
          text: "Không có lịch.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-live-err-1",
        },
      ],
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-live-err",
      email: "sv-live-err@example.edu.vn",
      encryptedRefreshToken: "enc-tok",
    });
    await core.syncConnection(user.id, "gmail");

    // 1. Transient network error -> does not crash, keeps connection active
    noticeSource.fetchLiveSubjects = async () => {
      throw new Error("Gmail API tạm thời không phản hồi (503)");
    };
    const unavailableView = await core.getFilteredNoticesView(user.id);
    expect(unavailableView.gmailStatus).toBe("connected");
    expect(unavailableView.liveSubjectsStatus).toBe("unavailable");
    expect(unavailableView.items).toHaveLength(1);
    expect(unavailableView.items[0].webUrl).toBe(
      "https://mail.google.com/mail/u/0/#inbox/gm-live-err-1"
    );

    // 2. CONNECTION_EXPIRED during live fetch -> flips connection to expired gracefully
    noticeSource.fetchLiveSubjects = async () => {
      const err = new Error("Token đã hết hạn") as Error & { code?: string };
      err.code = "CONNECTION_EXPIRED";
      throw err;
    };
    const expiredView = await core.getFilteredNoticesView(user.id);
    expect(expiredView.gmailStatus).toBe("expired");
    expect(expiredView.liveSubjectsStatus).toBe("expired");
    expect(expiredView.items).toHaveLength(1);

    const sources = await core.getSourcesView(user.id);
    expect(sources.gmail.status).toBe("expired");
  });

  it("does not delete stored token if Google revoke fails and falls back cleanly in filtered view after disconnecting", async () => {
    const { core, store, noticeSource } = setupCore({
      nowIso: "2027-01-10T02:00:00.000Z",
      notices: [
        {
          source: "gmail",
          externalId: "gm-disc-filtered",
          sender: "Bản tin",
          sentAt: "2027-01-10T01:00:00.000Z",
          text: "Thông báo chung không có lịch.",
          webUrl: "https://mail.google.com/mail/u/0/#inbox/gm-disc-filtered",
        },
      ],
    });

    const { user } = await core.connectGmailAccount({
      googleSub: "sub-revoke-fail",
      email: "sv-revoke@example.edu.vn",
      encryptedRefreshToken: "enc-refresh-keep-on-fail",
    });
    await core.syncConnection(user.id, "gmail");

    // 1. If provider revoke throws network error, do not silently delete token
    const origRevoke = noticeSource.revokeAccess.bind(noticeSource);
    noticeSource.revokeAccess = async () => {
      throw new Error("Network timeout");
    };
    const failedDisconnect = await core.disconnectSource(user.id, "gmail");
    expect(failedDisconnect.ok).toBe(false);
    expect(failedDisconnect.disconnected).toBe(false);
    expect(await store.getConnections(user.id)).toHaveLength(1);

    // 2. Once provider revoke succeeds, token is deleted and filtered view falls back gracefully
    noticeSource.revokeAccess = origRevoke;
    const okDisconnect = await core.disconnectSource(user.id, "gmail");
    expect(okDisconnect.ok).toBe(true);
    expect(okDisconnect.disconnected).toBe(true);
    expect(await store.getConnections(user.id)).toEqual([]);

    let liveFetchCalled = false;
    noticeSource.fetchLiveSubjects = async () => {
      liveFetchCalled = true;
      return {};
    };
    const filteredAfterDisconnect = await core.getFilteredNoticesView(user.id);
    expect(liveFetchCalled).toBe(false);
    expect(filteredAfterDisconnect.gmailStatus).toBe("disconnected");
    expect(filteredAfterDisconnect.liveSubjectsStatus).toBe("disconnected");
    expect(filteredAfterDisconnect.items).toHaveLength(1);
    expect(filteredAfterDisconnect.items[0].liveSubject).toBeUndefined();
    expect(filteredAfterDisconnect.items[0].webUrl).toBe(
      "https://mail.google.com/mail/u/0/#inbox/gm-disc-filtered"
    );
  });
});
