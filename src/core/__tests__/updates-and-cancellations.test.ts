import { describe, expect, it } from "vitest";
import { createUniFlowCore } from "@/core/engine";
import { MemoryStore } from "@/adapters/memory-store";
import {
  FakeAiReader,
  FakeClock,
  FakeNoticeSource,
  FakePushSender,
} from "@/adapters/fakes";
import type { RawNotice } from "@/core/types";

function createHarness(options?: {
  nowIso?: string;
  notices?: RawNotice[];
}) {
  const store = new MemoryStore({ schemaVersion: "0001" });
  const clock = new FakeClock(options?.nowIso ?? "2027-01-05T02:00:00.000Z"); // 09:00 VN on 5/1/2027
  const noticeSource = new FakeNoticeSource(options?.notices ?? []);
  const aiReader = new FakeAiReader();
  const pushSender = new FakePushSender();

  const core = createUniFlowCore({
    noticeSource,
    aiReader,
    store,
    pushSender,
    clock,
  });

  async function seedGmailUser(userId = "student-12") {
    await store.upsertUser({
      id: userId,
      email: "sv12@example.edu.vn",
      name: "Sinh viên 12",
      isDemo: false,
      demoAiCalls: 0,
      createdAt: clock.now().toISOString(),
    });
    await store.upsertConnection({
      id: `conn-gmail-${userId}`,
      userId,
      source: "gmail",
      accountEmail: "sv12@example.edu.vn",
      status: "active",
      encryptedRefreshToken: "enc-refresh-token",
    });
    await store.savePushSubscription({
      id: `sub-${userId}`,
      userId,
      endpoint: `https://push.example/${userId}`,
      p256dh: "p256dh",
      auth: "auth",
    });
    return userId;
  }

  return {
    core,
    store,
    clock,
    noticeSource,
    aiReader,
    pushSender,
    seedGmailUser,
  };
}

describe("UniFlowCore updates and cancellations (Ticket #12)", () => {
  it("edits a pending_review draft directly on time/location change with changed badge and sends push on sync", async () => {
    const quote1 =
      "Buổi học Mạng máy tính diễn ra 08:00-10:00 ngày 7/1 tại Phòng A101.";
    const quote2 =
      "Đổi lịch: buổi học Mạng máy tính dời sang 14:00-16:00 ngày 7/1 tại Phòng B204.";

    const { core, noticeSource, aiReader, pushSender, seedGmailUser } =
      createHarness({
        notices: [
          {
            source: "gmail",
            externalId: "gmail-draft-1",
            sender: "Khoa CNTT",
            sentAt: "2027-01-05T01:00:00.000Z",
            text: quote1,
          },
        ],
      });

    const userId = await seedGmailUser();

    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-draft-1",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Học Mạng máy tính",
              course: "Mạng máy tính",
              date: "2027-01-07",
              startTime: "08:00",
              endTime: "10:00",
              location: "Phòng A101",
              priority: "medium",
              quote: quote1,
            },
          ],
        },
      ],
    }));

    const sync1 = await core.syncConnection(userId, "gmail");
    expect(sync1.status).toBe("synced");
    expect(sync1.createdItemIds).toHaveLength(1);
    const itemId = sync1.createdItemIds[0];
    expect(pushSender.sent).toHaveLength(1);

    // Newer notice changes startTime, endTime, and location on the still-pending draft
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gmail-draft-2",
        sender: "Khoa CNTT",
        sentAt: "2027-01-05T03:00:00.000Z",
        text: quote2,
      },
    ]);

    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-draft-2",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Lớp Mạng máy tính (đổi giờ)",
              date: "2027-01-07",
              startTime: "14:00",
              endTime: "16:00",
              location: "Phòng B204",
              quote: quote2,
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    const sync2 = await core.syncConnection(userId, "gmail");
    expect(sync2.status).toBe("synced");
    expect(sync2.createdItemIds).toHaveLength(0);
    expect(sync2.pushSent).toBe(true);
    expect(pushSender.sent).toHaveLength(2);

    const view = await core.getScheduleView(userId);
    expect(view.draftItems).toHaveLength(1);
    expect(view.officialItems).toHaveLength(0);

    const updated = view.draftItems[0];
    expect(updated.id).toBe(itemId);
    expect(updated.status).toBe("pending_review");
    expect(updated.title).toBe("Học Mạng máy tính"); // Title wording preserved
    expect(updated.date).toBe("2027-01-07");
    expect(updated.startTime).toBe("14:00");
    expect(updated.endTime).toBe("16:00");
    expect(updated.location).toBe("Phòng B204");
    expect(updated.pendingUpdate).toBeUndefined();
    expect(updated.recentlyChangedFields).toEqual([
      "startTime",
      "endTime",
      "location",
    ]);
    expect(updated.draftChangeNote).toBe("Đã đổi giờ và địa điểm");
    expect(updated.citations).toHaveLength(2);
  });

  it("creates a pendingUpdate for an approved item without changing official fields until approved, and approving applies only fields in pendingUpdate", async () => {
    const quote1 =
      "Lớp Cấu trúc dữ liệu học 08:00-10:00 ngày 8/1 tại Phòng C101.";
    const quote2 =
      "Thông báo đổi giờ: lớp Cấu trúc dữ liệu ngày 8/1 chuyển sang 15:00-17:00.";

    const { core, aiReader, clock } = createHarness();
    const user = await core.startDemoSession();

    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Cấu trúc dữ liệu",
              course: "Cấu trúc dữ liệu",
              date: "2027-01-08",
              startTime: "08:00",
              endTime: "10:00",
              location: "Phòng C101",
              priority: "medium",
              quote: quote1,
            },
          ],
        },
      ],
    }));

    const first = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: quote1,
      sentAt: "2027-01-05T01:00:00.000Z",
    });
    const itemId = first.createdItems[0].id;

    // Student edits location before approving, then approves into official schedule
    clock.set("2027-01-05T02:00:00.000Z");
    const editRes = await core.editItem(user.id, itemId, {
      location: "Phòng C101 (tầng 1)",
    });
    expect(editRes.ok).toBe(true);

    const approveInitial = await core.approveItem(user.id, itemId);
    expect(approveInitial.ok).toBe(true);

    // Later notice changes ONLY startTime and endTime (does not mention location)
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "CTDL đổi giờ học",
              date: "2027-01-08",
              startTime: "15:00",
              endTime: "17:00",
              quote: quote2,
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    clock.set("2027-01-05T04:00:00.000Z");
    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: quote2,
      sentAt: "2027-01-05T03:30:00.000Z",
      sender: "Khoa CNTT",
    });

    const beforeApprove = await core.getScheduleView(user.id);
    // Official fields remain UNCHANGED before approval
    expect(beforeApprove.officialItems).toHaveLength(1);
    expect(beforeApprove.officialItems[0].startTime).toBe("08:00");
    expect(beforeApprove.officialItems[0].endTime).toBe("10:00");
    expect(beforeApprove.officialItems[0].location).toBe("Phòng C101 (tầng 1)");

    // Pending update appears in draftItems
    expect(beforeApprove.draftItems).toHaveLength(1);
    const pendingDraft = beforeApprove.draftItems[0];
    expect(pendingDraft.id).toBe(itemId);
    expect(pendingDraft.status).toBe("approved");
    expect(pendingDraft.pendingUpdate).toBeDefined();
    expect(pendingDraft.pendingUpdate?.startTime).toBe("15:00");
    expect(pendingDraft.pendingUpdate?.endTime).toBe("17:00");
    expect(pendingDraft.pendingUpdate?.date).toBeUndefined();
    expect(pendingDraft.pendingUpdate?.location).toBeUndefined();
    expect(pendingDraft.pendingUpdate?.changedFields).toEqual([
      "startTime",
      "endTime",
    ]);

    // Student approves the pending update
    const approveUpdate = await core.approveItem(user.id, itemId);
    expect(approveUpdate.ok).toBe(true);

    const afterApprove = await core.getScheduleView(user.id);
    expect(afterApprove.draftItems).toHaveLength(0);
    expect(afterApprove.officialItems).toHaveLength(1);
    const official = afterApprove.officialItems[0];
    expect(official.status).toBe("approved");
    expect(official.title).toBe("Cấu trúc dữ liệu");
    expect(official.date).toBe("2027-01-08");
    expect(official.startTime).toBe("15:00");
    expect(official.endTime).toBe("17:00");
    // Student-edited location preserved untouched!
    expect(official.location).toBe("Phòng C101 (tầng 1)");
    expect(official.pendingUpdate).toBeUndefined();
    expect(official.citations).toHaveLength(2);
  });

  it("dismissing a pendingUpdate (Giữ như cũ) keeps official schedule unchanged and prevents repeated identical notices from re-proposing, while allowing a genuinely new proposal", async () => {
    const quote1 = "Học Kỹ thuật phần mềm 09:00-11:00 ngày 8/1 tại Phòng B101.";
    const quote2 = "Đổi giờ Kỹ thuật phần mềm sang 13:30-15:30 ngày 8/1.";
    const quote2Repeat =
      "Nhắc lại: Kỹ thuật phần mềm học 13:30-15:30 ngày 8/1 (chuyển tiếp).";
    const quote3Different =
      "Thông báo mới nhất: Kỹ thuật phần mềm chuyển sang 16:00-18:00 ngày 8/1.";

    const { core, noticeSource, aiReader, pushSender, seedGmailUser } =
      createHarness({
        notices: [
          {
            source: "gmail",
            externalId: "gmail-se-1",
            sender: "Khoa CNTT",
            sentAt: "2027-01-05T01:00:00.000Z",
            text: quote1,
          },
        ],
      });

    const userId = await seedGmailUser();

    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-se-1",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Kỹ thuật phần mềm",
              date: "2027-01-08",
              startTime: "09:00",
              endTime: "11:00",
              location: "Phòng B101",
              quote: quote1,
            },
          ],
        },
      ],
    }));

    const sync1 = await core.syncConnection(userId, "gmail");
    const itemId = sync1.createdItemIds[0];
    await core.approveItem(userId, itemId);
    expect(pushSender.sent).toHaveLength(1);

    // Propose 13:30-15:30
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Kỹ thuật phần mềm",
              date: "2027-01-08",
              startTime: "13:30",
              endTime: "15:30",
              quote: quote2,
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    await core.ingestQuickPaste(userId, {
      source: "teams",
      text: quote2,
      sentAt: "2027-01-05T02:00:00.000Z",
    });

    expect((await core.getScheduleView(userId)).draftItems).toHaveLength(1);

    // Student dismisses update ("Giữ như cũ")
    const dismissRes = await core.dismissItem(userId, itemId);
    expect(dismissRes.ok).toBe(true);

    const afterDismiss = await core.getScheduleView(userId);
    expect(afterDismiss.draftItems).toHaveLength(0);
    expect(afterDismiss.ignoredItems).toHaveLength(0);
    expect(afterDismiss.officialItems).toHaveLength(1);
    expect(afterDismiss.officialItems[0].startTime).toBe("09:00");
    expect(afterDismiss.officialItems[0].endTime).toBe("11:00");
    expect(afterDismiss.officialItems[0].pendingUpdate).toBeUndefined();

    // Repeated notice with the SAME proposed 13:30-15:30 arrives via Gmail sync -> MUST NOT re-propose or push
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gmail-se-repeat",
        sender: "Ban cán sự",
        sentAt: "2027-01-05T03:00:00.000Z",
        text: quote2Repeat,
      },
    ]);
    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-se-repeat",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Kỹ thuật phần mềm",
              date: "2027-01-08",
              startTime: "13:30",
              endTime: "15:30",
              quote: quote2Repeat,
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    const repeatSync = await core.syncConnection(userId, "gmail");
    expect(repeatSync.pushSent).toBe(false);
    expect(pushSender.sent).toHaveLength(1);
    const afterRepeat = await core.getScheduleView(userId);
    expect(afterRepeat.draftItems).toHaveLength(0);
    expect(afterRepeat.officialItems[0].pendingUpdate).toBeUndefined();
    expect(afterRepeat.officialItems[0].startTime).toBe("09:00");

    // Genuinely DIFFERENT newer proposal (16:00-18:00) DOES create a new pendingUpdate
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gmail-se-new",
        sender: "Khoa CNTT",
        sentAt: "2027-01-05T04:00:00.000Z",
        text: quote3Different,
      },
    ]);
    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-se-new",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Kỹ thuật phần mềm",
              date: "2027-01-08",
              startTime: "16:00",
              endTime: "18:00",
              quote: quote3Different,
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    const newSync = await core.syncConnection(userId, "gmail");
    expect(newSync.pushSent).toBe(true);
    const afterNew = await core.getScheduleView(userId);
    expect(afterNew.draftItems).toHaveLength(1);
    expect(afterNew.draftItems[0].pendingUpdate?.startTime).toBe("16:00");
    expect(afterNew.draftItems[0].pendingUpdate?.endTime).toBe("18:00");
  });

  it("resolves out-of-order notices per field by sentAt, preserves unmentioned fields, and preserves user-edited fields unless a newer notice changes that exact field", async () => {
    const quoteLater =
      "Đổi lịch Trí tuệ nhân tạo: chuyển sang 15:00-17:00 ngày 9/1.";
    const quoteEarlier =
      "Thông báo cũ: Trí tuệ nhân tạo học 08:00-10:00 ngày 9/1 tại Phòng D201.";
    const quoteLocationAfterEdit =
      "Cập nhật phòng mới cho lớp Trí tuệ nhân tạo: chuyển sang Phòng E505.";

    const { core, aiReader, clock } = createHarness();
    const user = await core.startDemoSession();

    // 1. LATER-sent notice (05:00) arrives FIRST with time 15:00-17:00 and NO location
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Trí tuệ nhân tạo",
              date: "2027-01-09",
              startTime: "15:00",
              endTime: "17:00",
              quote: quoteLater,
            },
          ],
        },
      ],
    }));

    const first = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: quoteLater,
      sentAt: "2027-01-05T05:00:00.000Z",
    });
    const itemId = first.createdItems[0].id;

    // 2. EARLIER-sent notice (01:00) arrives SECOND (out of order!) with 08:00-10:00 and Phòng D201
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Trí tuệ nhân tạo",
              date: "2027-01-09",
              startTime: "08:00",
              endTime: "10:00",
              location: "Phòng D201",
              quote: quoteEarlier,
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: quoteEarlier,
      sentAt: "2027-01-05T01:00:00.000Z",
    });

    const afterOutOfOrder = await core.getScheduleView(user.id);
    const draft = afterOutOfOrder.draftItems[0];
    // Newer sentAt (05:00) wins for startTime & endTime; missing location filled by earlier notice (01:00)
    expect(draft.startTime).toBe("15:00");
    expect(draft.endTime).toBe("17:00");
    expect(draft.location).toBe("Phòng D201");
    expect(draft.draftChangeNote).toBeUndefined();

    // 3. Student edits location to "Phòng D201 - Cơ sở 2" at 06:00
    clock.set("2027-01-05T06:00:00.000Z");
    await core.editItem(user.id, itemId, {
      location: "Phòng D201 - Cơ sở 2",
    });

    // 4. Stale notice sent at 04:00 (BEFORE student edit at 06:00) tries to set location to "Phòng C100" -> REJECTED
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Trí tuệ nhân tạo",
              location: "Phòng C100",
              quote: "Phòng C100",
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Thông báo cũ: học ở Phòng C100.",
      sentAt: "2027-01-05T04:00:00.000Z",
    });

    const afterStale = await core.getScheduleView(user.id);
    expect(afterStale.draftItems[0].location).toBe("Phòng D201 - Cơ sở 2");
    expect(afterStale.draftItems[0].startTime).toBe("15:00");

    // 5. Newer notice sent at 07:00 (AFTER student edit at 06:00) changes ONLY location -> wins for location, keeps time
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Trí tuệ nhân tạo",
              location: "Phòng E505",
              quote: quoteLocationAfterEdit,
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: quoteLocationAfterEdit,
      sentAt: "2027-01-05T07:00:00.000Z",
    });

    const afterNewerLoc = await core.getScheduleView(user.id);
    expect(afterNewerLoc.draftItems[0].location).toBe("Phòng E505");
    expect(afterNewerLoc.draftItems[0].startTime).toBe("15:00");
    expect(afterNewerLoc.draftItems[0].endTime).toBe("17:00");
    expect(afterNewerLoc.draftItems[0].recentlyChangedFields).toEqual([
      "location",
    ]);
    expect(afterNewerLoc.draftItems[0].draftChangeNote).toBe(
      "Đã đổi địa điểm"
    );
  });

  it("handles cancellation directly on a pending_review draft and as a pendingUpdate on an approved item (approving marks isCancelled on official schedule)", async () => {
    const quoteDraft =
      "Buổi seminar An toàn mạng 09:00-11:00 ngày 8/1 tại Hội trường A.";
    const quoteDraftCancel =
      "Thông báo hủy buổi seminar An toàn mạng ngày 8/1.";
    const quoteOfficial =
      "Lớp Hệ điều hành học 14:00-16:00 ngày 8/1 tại Phòng B202.";
    const quoteOfficialCancel =
      "Báo nghỉ: lớp Hệ điều hành chiều 8/1 được hủy.";

    const { core, aiReader } = createHarness();
    const user = await core.startDemoSession();

    // --- Part A: Draft item receives cancellation ---
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Seminar An toàn mạng",
              date: "2027-01-08",
              startTime: "09:00",
              endTime: "11:00",
              location: "Hội trường A",
              quote: quoteDraft,
            },
          ],
        },
      ],
    }));
    const draftRes = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: quoteDraft,
      sentAt: "2027-01-05T01:00:00.000Z",
    });
    const draftId = draftRes.createdItems[0].id;

    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Seminar An toàn mạng",
              isCancelled: true,
              quote: quoteDraftCancel,
              matchedItemId: draftId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: quoteDraftCancel,
      sentAt: "2027-01-05T02:00:00.000Z",
    });

    const viewA = await core.getScheduleView(user.id);
    const cancelledDraft = viewA.draftItems.find((i) => i.id === draftId)!;
    expect(cancelledDraft.status).toBe("pending_review");
    expect(cancelledDraft.isCancelled).toBe(true);
    expect(cancelledDraft.pendingUpdate).toBeUndefined();
    expect(cancelledDraft.recentlyChangedFields).toContain("isCancelled");
    expect(cancelledDraft.draftChangeNote).toBe("Báo hủy");

    // --- Part B: Approved item receives cancellation ---
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Hệ điều hành",
              date: "2027-01-08",
              startTime: "14:00",
              endTime: "16:00",
              location: "Phòng B202",
              quote: quoteOfficial,
            },
          ],
        },
      ],
    }));
    const officialRes = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: quoteOfficial,
      sentAt: "2027-01-05T01:00:00.000Z",
    });
    const officialId = officialRes.createdItems[0].id;
    await core.approveItem(user.id, officialId);

    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Hệ điều hành",
              isCancelled: true,
              quote: quoteOfficialCancel,
              matchedItemId: officialId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: quoteOfficialCancel,
      sentAt: "2027-01-05T03:00:00.000Z",
    });

    const beforeApproveCancel = await core.getScheduleView(user.id);
    const officialBefore = beforeApproveCancel.officialItems.find(
      (i) => i.id === officialId
    )!;
    // Official stays NOT cancelled until approved
    expect(officialBefore.isCancelled).toBe(false);
    expect(officialBefore.pendingUpdate?.isCancelled).toBe(true);
    expect(officialBefore.pendingUpdate?.changedFields).toEqual(["isCancelled"]);
    expect(
      beforeApproveCancel.draftItems.some((i) => i.id === officialId)
    ).toBe(true);

    // Approve the cancellation -> official item stays on official schedule with isCancelled = true
    const approveCancelRes = await core.approveItem(user.id, officialId);
    expect(approveCancelRes.ok).toBe(true);

    const afterApproveCancel = await core.getScheduleView(user.id);
    expect(
      afterApproveCancel.draftItems.some((i) => i.id === officialId)
    ).toBe(false);
    const officialCancelled = afterApproveCancel.officialItems.find(
      (i) => i.id === officialId
    )!;
    expect(officialCancelled.status).toBe("approved");
    expect(officialCancelled.isCancelled).toBe(true);
    expect(officialCancelled.pendingUpdate).toBeUndefined();
    expect(afterApproveCancel.weekSummary.cancelledCount).toBe(1);
  });

  it("never resurfaces an ignored item into draftItems when an update or cancellation notice arrives", async () => {
    const quote1 = "Họp CLB Nhiếp ảnh 18:00-20:00 ngày 8/1 tại Sảnh C.";
    const quote2 = "Đổi lịch họp CLB Nhiếp ảnh sang 19:00-21:00 ngày 9/1.";
    const quote3 = "Hủy buổi họp CLB Nhiếp ảnh ngày 9/1.";

    const { core, noticeSource, aiReader, pushSender, seedGmailUser } =
      createHarness();
    const userId = await seedGmailUser();

    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Họp CLB Nhiếp ảnh",
              date: "2027-01-08",
              startTime: "18:00",
              endTime: "20:00",
              location: "Sảnh C",
              quote: quote1,
            },
          ],
        },
      ],
    }));

    const first = await core.ingestQuickPaste(userId, {
      source: "teams",
      text: quote1,
      sentAt: "2027-01-05T01:00:00.000Z",
    });
    const itemId = first.createdItems[0].id;
    await core.dismissItem(userId, itemId);

    // Time change + cancellation arrive via Gmail sync for the ignored item
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gmail-club-update",
        sender: "CLB Nhiếp ảnh",
        sentAt: "2027-01-05T02:00:00.000Z",
        text: quote2,
      },
      {
        source: "gmail",
        externalId: "gmail-club-cancel",
        sender: "CLB Nhiếp ảnh",
        sentAt: "2027-01-05T03:00:00.000Z",
        text: quote3,
      },
    ]);
    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-club-update",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Họp CLB Nhiếp ảnh",
              date: "2027-01-09",
              startTime: "19:00",
              endTime: "21:00",
              quote: quote2,
              matchedItemId: itemId,
            },
          ],
        },
        {
          externalId: "gmail-club-cancel",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Họp CLB Nhiếp ảnh",
              isCancelled: true,
              quote: quote3,
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    const syncRes = await core.syncConnection(userId, "gmail");
    expect(syncRes.pushSent).toBe(false);
    expect(pushSender.sent).toHaveLength(0);

    const view = await core.getScheduleView(userId);
    expect(view.draftItems).toHaveLength(0);
    expect(view.officialItems).toHaveLength(0);
    expect(view.ignoredItems).toHaveLength(1);
    expect(view.ignoredItems[0].id).toBe(itemId);
    expect(view.ignoredItems[0].status).toBe("ignored");
    expect(view.ignoredItems[0].pendingUpdate).toBeUndefined();
  });

  it("self-retracts pendingUpdate when latest notice reverts back to official schedule, enforces max one pendingUpdate, and sorts pendingUpdate by the earlier of old vs new time", async () => {
    const { core, aiReader } = createHarness({
      nowIso: "2027-01-05T02:00:00.000Z", // 09:00 VN on 5/1/2027
    });
    const user = await core.startDemoSession();

    // 1. Create and approve Event A: tomorrow morning 2027-01-06 08:00-10:00
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Giải tích 2",
              date: "2027-01-06",
              startTime: "08:00",
              endTime: "10:00",
              location: "Phòng A101",
              quote: "Giải tích 2 học 08:00-10:00 ngày 6/1 tại Phòng A101.",
            },
          ],
        },
      ],
    }));
    const evA = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Giải tích 2 học 08:00-10:00 ngày 6/1 tại Phòng A101.",
      sentAt: "2027-01-05T01:00:00.000Z",
    });
    const evAId = evA.createdItems[0].id;
    await core.approveItem(user.id, evAId);

    // 2. Create draft Event B: 2027-01-07 09:00-11:00 (between old A and moved A!)
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Xác suất thống kê",
              date: "2027-01-07",
              startTime: "09:00",
              endTime: "11:00",
              location: "Phòng B102",
              quote: "Xác suất thống kê học 09:00-11:00 ngày 7/1 tại Phòng B102.",
            },
          ],
        },
      ],
    }));
    const evB = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Xác suất thống kê học 09:00-11:00 ngày 7/1 tại Phòng B102.",
      sentAt: "2027-01-05T01:10:00.000Z",
    });
    const evBId = evB.createdItems[0].id;

    // 3. Move Event A from 6/1 08:00 to next week 12/1 14:00-16:00 (later!)
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Giải tích 2",
              date: "2027-01-12",
              startTime: "14:00",
              endTime: "16:00",
              quote: "Dời lớp Giải tích 2 từ sáng mai sang 14:00-16:00 ngày 12/1.",
              matchedItemId: evAId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: "Dời lớp Giải tích 2 từ sáng mai sang 14:00-16:00 ngày 12/1.",
      sentAt: "2027-01-05T02:00:00.000Z",
    });

    // 4. Another newer update moves Event A to 13/1 15:00-17:00 -> STILL max ONE pendingUpdate (replaced)
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Giải tích 2",
              date: "2027-01-13",
              startTime: "15:00",
              endTime: "17:00",
              quote: "Đính chính: lớp Giải tích 2 chuyển sang 15:00-17:00 ngày 13/1.",
              matchedItemId: evAId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: "Đính chính: lớp Giải tích 2 chuyển sang 15:00-17:00 ngày 13/1.",
      sentAt: "2027-01-05T03:00:00.000Z",
    });

    // Urgency sorting: Event A's earlier time is OLD time 6/1 08:00 < Event B 7/1 09:00,
    // so Event A MUST appear BEFORE Event B in draftItems!
    const viewWithUpdate = await core.getScheduleView(user.id);
    expect(viewWithUpdate.draftItems.map((i) => i.id)).toEqual([evAId, evBId]);
    expect(viewWithUpdate.draftItems[0].pendingUpdate?.date).toBe("2027-01-13");
    expect(viewWithUpdate.draftItems[0].pendingUpdate?.startTime).toBe("15:00");

    // 5. Latest notice reverts Event A back to official 6/1 08:00-10:00 -> self-retraction!
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Giải tích 2",
              date: "2027-01-06",
              startTime: "08:00",
              endTime: "10:00",
              quote: "Thông báo lại: lớp Giải tích 2 giữ nguyên 08:00-10:00 ngày 6/1.",
              matchedItemId: evAId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Thông báo lại: lớp Giải tích 2 giữ nguyên 08:00-10:00 ngày 6/1.",
      sentAt: "2027-01-05T04:00:00.000Z",
    });

    const viewAfterRetract = await core.getScheduleView(user.id);
    expect(viewAfterRetract.draftItems.map((i) => i.id)).toEqual([evBId]);
    const officialA = viewAfterRetract.officialItems.find(
      (i) => i.id === evAId
    )!;
    expect(officialA.pendingUpdate).toBeUndefined();
    expect(officialA.date).toBe("2027-01-06");
    expect(officialA.startTime).toBe("08:00");
    expect(officialA.endTime).toBe("10:00");

    // 6. Also verify urgency when NEW time is earlier than OLD time:
    // Approved Event C on 2027-01-10 14:00 moved EARLIER to 2027-01-06 10:00 -> sorts before Event B (7/1 09:00)!
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Kiến trúc máy tính",
              date: "2027-01-10",
              startTime: "14:00",
              endTime: "16:00",
              location: "Phòng C301",
              quote: "Kiến trúc máy tính học 14:00-16:00 ngày 10/1 tại Phòng C301.",
            },
          ],
        },
      ],
    }));
    const evC = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Kiến trúc máy tính học 14:00-16:00 ngày 10/1 tại Phòng C301.",
      sentAt: "2027-01-05T01:00:00.000Z",
    });
    const evCId = evC.createdItems[0].id;
    await core.approveItem(user.id, evCId);

    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Kiến trúc máy tính",
              date: "2027-01-06",
              startTime: "10:00",
              endTime: "12:00",
              quote: "Đẩy sớm Kiến trúc máy tính lên 10:00-12:00 ngày 6/1.",
              matchedItemId: evCId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Đẩy sớm Kiến trúc máy tính lên 10:00-12:00 ngày 6/1.",
      sentAt: "2027-01-05T05:00:00.000Z",
    });

    const viewEarlierNew = await core.getScheduleView(user.id);
    expect(viewEarlierNew.draftItems.map((i) => i.id)).toEqual([evCId, evBId]);
  });

  it("handles out-of-order notices and user edits per-field on an approved item, self-retracts cancellation when reinstated, and reconciles pendingUpdate when official item is edited", async () => {
    const { core, aiReader, clock } = createHarness();
    const user = await core.startDemoSession();

    // 1. Create and approve event: 08:00-10:00 at Phòng A101 (sent 01:00)
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Mạng máy tính nâng cao",
              date: "2027-01-08",
              startTime: "08:00",
              endTime: "10:00",
              location: "Phòng A101",
              quote: "Mạng máy tính nâng cao 08:00-10:00 ngày 8/1 tại Phòng A101.",
            },
          ],
        },
      ],
    }));
    const created = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Mạng máy tính nâng cao 08:00-10:00 ngày 8/1 tại Phòng A101.",
      sentAt: "2027-01-05T01:00:00.000Z",
    });
    const itemId = created.createdItems[0].id;
    await core.approveItem(user.id, itemId);

    // 2. Student edits location on approved item at 04:00
    clock.set("2027-01-05T04:00:00.000Z");
    await core.editItem(user.id, itemId, { location: "Phòng A101 - Tòa B" });

    // 3. Newer notice (06:00) arrives FIRST changing ONLY time to 15:00-17:00
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Mạng máy tính nâng cao",
              startTime: "15:00",
              endTime: "17:00",
              quote: "Đổi giờ sang 15:00-17:00.",
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: "Đổi giờ sang 15:00-17:00.",
      sentAt: "2027-01-05T06:00:00.000Z",
    });

    // 4. Older notice (03:00, BEFORE both 06:00 time update AND 04:00 user location edit) arrives SECOND
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Mạng máy tính nâng cao",
              startTime: "11:00",
              endTime: "13:00",
              location: "Phòng C202",
              quote: "Thông báo cũ 11:00-13:00 Phòng C202.",
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Thông báo cũ 11:00-13:00 Phòng C202.",
      sentAt: "2027-01-05T03:00:00.000Z",
    });

    const viewAfterOod = await core.getScheduleView(user.id);
    const pending = viewAfterOod.draftItems[0].pendingUpdate!;
    expect(pending.startTime).toBe("15:00");
    expect(pending.endTime).toBe("17:00");
    expect(pending.location).toBeUndefined(); // 03:00 <= 04:00 user edit -> user edit preserved!

    // 5. Notice at 07:00 (AFTER 04:00 user edit) changes location to Phòng D303 -> added to pendingUpdate!
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Mạng máy tính nâng cao",
              location: "Phòng D303",
              quote: "Đổi phòng sang Phòng D303.",
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: "Đổi phòng sang Phòng D303.",
      sentAt: "2027-01-05T07:00:00.000Z",
    });

    const viewWithLoc = await core.getScheduleView(user.id);
    expect(viewWithLoc.draftItems[0].pendingUpdate?.startTime).toBe("15:00");
    expect(viewWithLoc.draftItems[0].pendingUpdate?.endTime).toBe("17:00");
    expect(viewWithLoc.draftItems[0].pendingUpdate?.location).toBe("Phòng D303");

    // 6. Student manually edits official item at 08:00 to match 15:00-17:00 & Phòng D303 -> pendingUpdate retracts!
    clock.set("2027-01-05T08:00:00.000Z");
    const manualEdit = await core.editItem(user.id, itemId, {
      startTime: "15:00",
      endTime: "17:00",
      location: "Phòng D303",
    });
    expect(manualEdit.ok).toBe(true);
    const afterManualEdit = await core.getScheduleView(user.id);
    expect(afterManualEdit.draftItems).toHaveLength(0);
    expect(afterManualEdit.officialItems[0].pendingUpdate).toBeUndefined();

    // 7. Cancellation notice (09:00) followed by reinstatement notice (10:00) -> self-retraction clears isNew!
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Mạng máy tính nâng cao",
              isCancelled: true,
              quote: "Tạm hủy buổi học.",
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Tạm hủy buổi học.",
      sentAt: "2027-01-05T09:00:00.000Z",
    });
    expect((await core.getScheduleView(user.id)).draftItems).toHaveLength(1);

    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Mạng máy tính nâng cao",
              isCancelled: false,
              quote: "Đính chính: buổi học vẫn diễn ra bình thường.",
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Đính chính: buổi học vẫn diễn ra bình thường.",
      sentAt: "2027-01-05T10:00:00.000Z",
    });

    const afterReinstate = await core.getScheduleView(user.id);
    expect(afterReinstate.draftItems).toHaveLength(0);
    expect(afterReinstate.officialItems[0].pendingUpdate).toBeUndefined();
    expect(afterReinstate.officialItems[0].isCancelled).toBe(false);
    expect(afterReinstate.officialItems[0].isNew).toBe(false);
  });

  it("evaluates conflicts on pendingUpdate at the proposed new time (excluding itself) and clears conflicts when cancellation is approved (#10 + #12)", async () => {
    const { core, aiReader } = createHarness();
    const user = await core.startDemoSession();

    // 1. Approved Event A: 08:00-10:00 on 2027-01-08
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Mạng máy tính",
              date: "2027-01-08",
              startTime: "08:00",
              endTime: "10:00",
              location: "Phòng A101",
              quote: "Mạng máy tính 08:00-10:00 ngày 8/1.",
            },
          ],
        },
      ],
    }));
    const evA = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Mạng máy tính 08:00-10:00 ngày 8/1.",
      sentAt: "2027-01-05T01:00:00.000Z",
    });
    const evAId = evA.createdItems[0].id;
    await core.approveItem(user.id, evAId);

    // 2. Approved Event B: 14:00-16:00 on 2027-01-08 (no conflict initially)
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Cơ sở dữ liệu",
              date: "2027-01-08",
              startTime: "14:00",
              endTime: "16:00",
              location: "Phòng B202",
              quote: "Cơ sở dữ liệu 14:00-16:00 ngày 8/1.",
            },
          ],
        },
      ],
    }));
    const evB = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Cơ sở dữ liệu 14:00-16:00 ngày 8/1.",
      sentAt: "2027-01-05T01:05:00.000Z",
    });
    const evBId = evB.createdItems[0].id;
    await core.approveItem(user.id, evBId);

    // 3. PendingUpdate shifts Event A to 09:00-11:00 (overlaps its OWN old slot 08:00-10:00) -> NO self-conflict!
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Mạng máy tính",
              date: "2027-01-08",
              startTime: "09:00",
              endTime: "11:00",
              quote: "Dời Mạng máy tính sang 09:00-11:00 ngày 8/1.",
              matchedItemId: evAId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: "Dời Mạng máy tính sang 09:00-11:00 ngày 8/1.",
      sentAt: "2027-01-05T02:00:00.000Z",
    });

    const viewSelfShift = await core.getScheduleView(user.id);
    const evASelfShift = viewSelfShift.draftItems.find((i) => i.id === evAId)!;
    expect(evASelfShift.conflicts).toEqual([]);

    // 4. Newer PendingUpdate shifts Event A to 15:00-17:00 -> CONFLICTS with Event B (14:00-16:00)!
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Mạng máy tính",
              date: "2027-01-08",
              startTime: "15:00",
              endTime: "17:00",
              quote: "Đổi lại Mạng máy tính sang 15:00-17:00 ngày 8/1.",
              matchedItemId: evAId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: "Đổi lại Mạng máy tính sang 15:00-17:00 ngày 8/1.",
      sentAt: "2027-01-05T03:00:00.000Z",
    });

    const viewConflict = await core.getScheduleView(user.id);
    const evAConflict = viewConflict.draftItems.find((i) => i.id === evAId)!;
    const evBConflict = viewConflict.officialItems.find((i) => i.id === evBId)!;
    expect(evAConflict.conflicts).toHaveLength(1);
    expect(evAConflict.conflicts[0].itemId).toBe(evBId);
    expect(evBConflict.conflicts).toHaveLength(1);
    expect(evBConflict.conflicts[0].itemId).toBe(evAId);

    // 5. Approve Event A's conflicting update -> both remain conflicting on official schedule
    const approveConflict = await core.approveItem(user.id, evAId);
    expect(approveConflict.ok).toBe(true);
    if (approveConflict.ok) {
      expect(approveConflict.item.conflicts).toHaveLength(1);
      expect(approveConflict.item.conflicts[0].itemId).toBe(evBId);
    }

    // 6. Cancellation arrives for Event A -> student approves cancellation -> conflicts CLEARED on BOTH A and B!
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Mạng máy tính",
              isCancelled: true,
              quote: "Hủy buổi Mạng máy tính chiều 8/1.",
              matchedItemId: evAId,
            },
          ],
        },
      ],
    }));
    await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Hủy buổi Mạng máy tính chiều 8/1.",
      sentAt: "2027-01-05T04:00:00.000Z",
    });

    const approveCancel = await core.approveItem(user.id, evAId);
    expect(approveCancel.ok).toBe(true);
    if (approveCancel.ok) {
      expect(approveCancel.item.isCancelled).toBe(true);
      expect(approveCancel.item.conflicts).toEqual([]);
    }

    const viewAfterCancel = await core.getScheduleView(user.id);
    const evAFinal = viewAfterCancel.officialItems.find((i) => i.id === evAId)!;
    const evBFinal = viewAfterCancel.officialItems.find((i) => i.id === evBId)!;
    expect(evAFinal.isCancelled).toBe(true);
    expect(evAFinal.conflicts).toEqual([]);
    expect(evBFinal.conflicts).toEqual([]);
  });
});
