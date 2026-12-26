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

  async function seedGmailUser(userId = "student-1") {
    await store.upsertUser({
      id: userId,
      email: "sv@example.edu.vn",
      name: "Sinh viên A",
      isDemo: false,
      demoAiCalls: 0,
      createdAt: clock.now().toISOString(),
    });
    await store.upsertConnection({
      id: `conn-gmail-${userId}`,
      userId,
      source: "gmail",
      accountEmail: "sv@example.edu.vn",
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

  return { core, store, clock, noticeSource, aiReader, pushSender, seedGmailUser };
}

describe("UniFlowCore duplicate merging and splitting (Ticket #11)", () => {
  it("merges notices from two sources (Gmail sync + Teams quick paste) about the same event into one item with two citations", async () => {
    const gmailQuote =
      "Buổi học bù Mạng máy tính diễn ra 14:00-16:00 ngày 7/1 tại phòng B204.";
    const teamsQuote =
      "Nhắc cả lớp chiều 7/1 lúc 14:00-16:00 học bù Mạng máy tính ở phòng B204 nhé.";

    const { core, noticeSource, aiReader, pushSender, seedGmailUser } =
      createHarness({
        notices: [
          {
            source: "gmail",
            externalId: "gmail-msg-1",
            sender: "Phòng Đào tạo",
            sentAt: "2027-01-05T01:00:00.000Z",
            text: `Kính gửi sinh viên, ${gmailQuote}`,
            webUrl: "https://mail.google.com/mail/u/0/#inbox/gmail-msg-1",
          },
        ],
      });

    const userId = await seedGmailUser();

    aiReader.setHandler(({ notices }) => ({
      results: notices.map((n) => ({
        externalId: n.externalId,
        hasSchedule: true,
        items: [
          {
            kind: "event",
            title: "Học bù Mạng máy tính",
            course: "Mạng máy tính",
            date: "2027-01-07",
            startTime: "14:00",
            endTime: "16:00",
            location: "Phòng B204",
            priority: "medium",
            quote: gmailQuote,
          },
        ],
      })),
    }));

    const syncRes = await core.syncConnection(userId, "gmail");
    expect(syncRes.status).toBe("synced");
    expect(syncRes.createdItemIds).toHaveLength(1);
    const existingItemId = syncRes.createdItemIds[0];

    // Second notice arrives via Teams quick paste referencing the existing Gmail item
    aiReader.setHandler(({ notices, existingItems }) => {
      expect(existingItems.some((item) => item.id === existingItemId)).toBe(true);
      return {
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Học bù Mạng máy tính",
                course: "Mạng máy tính",
                date: "2027-01-07",
                startTime: "14:00",
                endTime: "16:00",
                location: "Phòng B204",
                priority: "medium",
                quote: teamsQuote,
                matchedItemId: existingItemId,
              },
            ],
          },
        ],
      };
    });

    const pasteRes = await core.ingestQuickPaste(userId, {
      source: "teams",
      text: `Chào lớp! ${teamsQuote}`,
      sentAt: "2027-01-05T01:30:00.000Z",
      sender: "TS. Trần Bình",
    });

    expect(pasteRes.status).toBe("duplicate");
    expect(pasteRes.createdItems).toHaveLength(0);
    expect(pushSender.sent).toHaveLength(1); // Only initial Gmail sync sent push

    const view = await core.getScheduleView(userId);
    expect(view.draftItems).toHaveLength(1);
    const merged = view.draftItems[0];
    expect(merged.id).toBe(existingItemId);
    expect(merged.citations).toHaveLength(2);
    expect(merged.citations.map((c) => c.source)).toEqual(["gmail", "teams"]);
    expect(merged.citations[0]).toMatchObject({
      source: "gmail",
      viaQuickPaste: false,
      sender: "Phòng Đào tạo",
      quote: gmailQuote,
    });
    expect(merged.citations[1]).toMatchObject({
      source: "teams",
      viaQuickPaste: true,
      sender: "TS. Trần Bình",
      quote: teamsQuote,
    });

    // Also verify batchGroupKey merges two notices inside the same sync batch
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gmail-msg-2",
        sender: "Khoa CNTT",
        sentAt: "2027-01-05T01:40:00.000Z",
        text: "Seminar Bảo mật diễn ra 09:00-11:00 ngày 8/1 tại Hội trường A.",
      },
      {
        source: "gmail",
        externalId: "gmail-msg-3",
        sender: "CLB An toàn thông tin",
        sentAt: "2027-01-05T01:50:00.000Z",
        text: "Mời các bạn tham dự Seminar Bảo mật 09:00-11:00 ngày 8/1 ở Hội trường A.",
      },
    ]);

    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-msg-2",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Seminar Bảo mật",
              date: "2027-01-08",
              startTime: "09:00",
              endTime: "11:00",
              location: "Hội trường A",
              quote: "Seminar Bảo mật diễn ra 09:00-11:00 ngày 8/1 tại Hội trường A.",
              batchGroupKey: "seminar-bao-mat-8-1",
            },
          ],
        },
        {
          externalId: "gmail-msg-3",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Seminar An toàn thông tin",
              date: "2027-01-08",
              startTime: "09:00",
              endTime: "11:00",
              location: "Hội trường A",
              quote:
                "Mời các bạn tham dự Seminar Bảo mật 09:00-11:00 ngày 8/1 ở Hội trường A.",
              batchGroupKey: "seminar-bao-mat-8-1",
            },
          ],
        },
      ],
    }));

    const batchSync = await core.syncConnection(userId, "gmail");
    expect(batchSync.status).toBe("synced");
    expect(batchSync.createdItemIds).toHaveLength(1);

    const viewAfterBatch = await core.getScheduleView(userId);
    expect(viewAfterBatch.draftItems).toHaveLength(2);
    const seminar = viewAfterBatch.draftItems.find(
      (i) => i.id === batchSync.createdItemIds[0]
    );
    expect(seminar?.citations).toHaveLength(2);
    expect(seminar?.citations.map((c) => c.externalId)).toEqual([
      "gmail-msg-2",
      "gmail-msg-3",
    ]);
  });

  it("adds citation to an approved item without requiring re-approval or sending push", async () => {
    const gmailQuote = "Thi giữa kỳ Cơ sở dữ liệu 08:00-10:00 ngày 9/1 tại Phòng C201.";
    const outlookQuote = "Nhắc lịch thi giữa kỳ CSDL lúc 08:00-10:00 ngày 9/1 phòng C201.";

    const { core, noticeSource, aiReader, pushSender, seedGmailUser } =
      createHarness({
        notices: [
          {
            source: "gmail",
            externalId: "gmail-exam-1",
            sender: "Khoa CNTT",
            sentAt: "2027-01-05T01:00:00.000Z",
            text: gmailQuote,
          },
        ],
      });

    const userId = await seedGmailUser();

    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-exam-1",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Thi giữa kỳ Cơ sở dữ liệu",
              course: "Cơ sở dữ liệu",
              date: "2027-01-09",
              startTime: "08:00",
              endTime: "10:00",
              location: "Phòng C201",
              priority: "high",
              quote: gmailQuote,
            },
          ],
        },
      ],
    }));

    const initialSync = await core.syncConnection(userId, "gmail");
    const itemId = initialSync.createdItemIds[0];
    expect(pushSender.sent).toHaveLength(1);

    // Approve the item into Official Schedule
    const approveRes = await core.approveItem(userId, itemId);
    expect(approveRes.ok).toBe(true);

    // Duplicate arrives via Outlook quick paste
    aiReader.setHandler(({ notices, existingItems }) => {
      const target = existingItems.find((i) => i.id === itemId);
      expect(target?.status).toBe("approved");
      return {
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Thi giữa kỳ CSDL",
                date: "2027-01-09",
                startTime: "08:00",
                endTime: "10:00",
                location: "Phòng C201",
                quote: outlookQuote,
                matchedItemId: itemId,
              },
            ],
          },
        ],
      };
    });

    const pasteRes = await core.ingestQuickPaste(userId, {
      source: "outlook",
      text: outlookQuote,
      sentAt: "2027-01-05T02:30:00.000Z",
      sender: "Ban cán sự lớp",
    });

    expect(pasteRes.status).toBe("duplicate");
    expect(pasteRes.createdItems).toHaveLength(0);

    // Also test duplicate arriving via Gmail sync (must NOT send push or resurface)
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gmail-exam-reminder",
        sender: "Giảng viên CSDL",
        sentAt: "2027-01-05T03:00:00.000Z",
        text: "Các em nhớ có mặt đúng 08:00-10:00 ngày 9/1 tại Phòng C201 thi giữa kỳ nhé.",
      },
    ]);
    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-exam-reminder",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Nhắc thi giữa kỳ CSDL",
              date: "2027-01-09",
              startTime: "08:00",
              endTime: "10:00",
              location: "Phòng C201",
              quote:
                "Các em nhớ có mặt đúng 08:00-10:00 ngày 9/1 tại Phòng C201 thi giữa kỳ nhé.",
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    const reminderSync = await core.syncConnection(userId, "gmail");
    expect(reminderSync.status).toBe("synced");
    expect(reminderSync.createdItemIds).toHaveLength(0);
    expect(reminderSync.pushSent).toBe(false);
    expect(pushSender.sent).toHaveLength(1); // Still only the initial sync push

    const view = await core.getScheduleView(userId);
    expect(view.draftItems).toHaveLength(0); // Never requires re-approval
    expect(view.officialItems).toHaveLength(1);
    const official = view.officialItems[0];
    expect(official.id).toBe(itemId);
    expect(official.status).toBe("approved");
    expect(official.title).toBe("Thi giữa kỳ Cơ sở dữ liệu"); // Original approved title preserved
    expect(official.isNew).toBe(false);
    expect(official.pendingUpdate).toBeUndefined();
    expect(official.citations).toHaveLength(3);
    expect(official.citations.map((c) => c.source)).toEqual([
      "gmail",
      "outlook",
      "gmail",
    ]);
  });

  it("keeps an ignored item ignored and never resurfaces it when a duplicate notice arrives", async () => {
    const firstQuote = "Workshop Hướng nghiệp 18:00-20:00 ngày 8/1 tại Hội trường B.";
    const secondQuote = "Nhắc lịch Workshop Hướng nghiệp 18:00-20:00 ngày 8/1 ở Hội trường B.";

    const { core, aiReader, pushSender, noticeSource, seedGmailUser } =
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
              title: "Workshop Hướng nghiệp",
              date: "2027-01-08",
              startTime: "18:00",
              endTime: "20:00",
              location: "Hội trường B",
              quote: firstQuote,
            },
          ],
        },
      ],
    }));

    const first = await core.ingestQuickPaste(userId, {
      source: "teams",
      text: firstQuote,
      sentAt: "2027-01-05T01:00:00.000Z",
    });
    const itemId = first.createdItems[0].id;

    // User dismisses the item
    const dismissed = await core.dismissItem(userId, itemId);
    expect(dismissed.ok).toBe(true);

    // Duplicate arrives via Gmail sync — existingItems MUST include the ignored item
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gmail-workshop-dup",
        sender: "CLB Sinh viên",
        sentAt: "2027-01-05T02:00:00.000Z",
        text: secondQuote,
      },
    ]);

    aiReader.setHandler(({ existingItems }) => {
      const ignoredTarget = existingItems.find((i) => i.id === itemId);
      expect(ignoredTarget?.status).toBe("ignored");
      return {
        results: [
          {
            externalId: "gmail-workshop-dup",
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Workshop nghề nghiệp sinh viên",
                date: "2027-01-08",
                startTime: "18:00",
                endTime: "20:00",
                location: "Hội trường B",
                quote: secondQuote,
                matchedItemId: itemId,
              },
            ],
          },
        ],
      };
    });

    const syncRes = await core.syncConnection(userId, "gmail");
    expect(syncRes.status).toBe("synced");
    expect(syncRes.createdItemIds).toHaveLength(0);
    expect(syncRes.pushSent).toBe(false);
    expect(pushSender.sent).toHaveLength(0);

    const view = await core.getScheduleView(userId);
    expect(view.draftItems).toHaveLength(0);
    expect(view.officialItems).toHaveLength(0);
    expect(view.ignoredItems).toHaveLength(1);
    expect(view.ignoredItems[0].id).toBe(itemId);
    expect(view.ignoredItems[0].status).toBe("ignored");
    expect(view.ignoredItems[0].citations).toHaveLength(2);
  });

  it("fills missing fields (location, endTime, course, date) on a pending draft item and recomputes reviewReasons and canApprove", async () => {
    const firstQuote = "Buổi học bù Giải tích sẽ diễn ra lúc 14:00 (chưa rõ ngày, giờ kết thúc và phòng).";
    const secondQuote = "Cập nhật: lớp Giải tích học bù 14:00-16:00 ngày 8/1 tại Phòng D102.";

    const { core, aiReader } = createHarness();
    const user = await core.startDemoSession();

    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Học bù Giải tích",
              startTime: "14:00",
              quote: firstQuote,
            },
          ],
        },
      ],
    }));

    const first = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: firstQuote,
      sentAt: "2027-01-05T01:00:00.000Z",
    });

    expect(first.status).toBe("extracted");
    const draft = first.createdItems[0];
    expect(draft.canApprove).toBe(false);
    expect(draft.missingFields).toEqual(["date"]);
    expect(draft.needsReview).toBe(true);
    expect(draft.reviewReasons).toContain("missing_date");
    expect(draft.reviewReasons).toContain("missing_end_time");
    expect(draft.reviewReasons).toContain("missing_location");

    // Second notice from Outlook fills in date, endTime, location, and course (with different title wording)
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Lớp Giải tích 1 học bù", // different title wording
              course: "Giải tích 1",
              date: "2027-01-08",
              startTime: "14:00",
              endTime: "16:00",
              location: "Phòng D102",
              quote: secondQuote,
              matchedItemId: draft.id,
            },
          ],
        },
      ],
    }));

    const second = await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: secondQuote,
      sentAt: "2027-01-05T02:00:00.000Z",
      sender: "Khoa Toán - Tin",
    });

    expect(second.status).toBe("duplicate");
    expect(second.createdItems).toHaveLength(0);

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(1);
    const updated = view.draftItems[0];
    expect(updated.id).toBe(draft.id);
    expect(updated.title).toBe("Học bù Giải tích"); // Title wording difference is NOT treated as a change
    expect(updated.course).toBe("Giải tích 1");
    expect(updated.date).toBe("2027-01-08");
    expect(updated.startTime).toBe("14:00");
    expect(updated.endTime).toBe("16:00");
    expect(updated.location).toBe("Phòng D102");
    expect(updated.canApprove).toBe(true);
    expect(updated.missingFields).toEqual([]);
    expect(updated.needsReview).toBe(false);
    expect(updated.reviewReasons).toEqual([]);
    expect(updated.citations).toHaveLength(2);
    expect(updated.draftChangeNote).toBeUndefined();
  });

  it("does not treat different title wording alone as a schedule change", async () => {
    const { core, aiReader } = createHarness();
    const user = await core.startDemoSession();

    const quote1 = "Nộp bài tập lớn Hệ điều hành trước 23:59 ngày 10/1.";
    const quote2 = "Nhắc hạn nộp BTL môn HĐH vào 23:59 ngày 10/1.";

    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "deadline",
              title: "Nộp bài tập lớn Hệ điều hành",
              course: "Hệ điều hành",
              date: "2027-01-10",
              startTime: "23:59",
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

    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "deadline",
              title: "Hạn cuối BTL HĐH nhóm",
              course: "HĐH",
              date: "2027-01-10",
              startTime: "23:59",
              quote: quote2,
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    const second = await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: quote2,
      sentAt: "2027-01-05T02:00:00.000Z",
    });

    expect(second.status).toBe("duplicate");
    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(1);
    const item = view.draftItems[0];
    expect(item.title).toBe("Nộp bài tập lớn Hệ điều hành");
    expect(item.course).toBe("Hệ điều hành");
    expect(item.draftChangeNote).toBeUndefined();
    expect(item.pendingUpdate).toBeUndefined();
    expect(item.citations).toHaveLength(2);
  });

  it("splits a wrongly-merged citation into a new draft item and prevents re-merging when the same notice is ingested again with the old matchedItemId", async () => {
    const privateFooter1 = "Ghi chú riêng tư 1: mã nội bộ SECRET-AAA-111.";
    const privateFooter2 = "Ghi chú riêng tư 2: mã nội bộ SECRET-BBB-222.";
    const quote1 = "Lớp Toán rời rạc nhóm 1 học 08:00-10:00 ngày 7/1 tại phòng A101.";
    const quote2 = "Lớp Toán rời rạc nhóm 2 học 14:00-16:00 ngày 7/1 tại phòng B205.";
    const notice2Text = `Chào nhóm 2! ${quote2} ${privateFooter2}`;

    const { core, store, aiReader } = createHarness();
    const user = await core.startDemoSession();

    // 1. Ingest Notice 1 (Teams) -> creates itemA
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Toán rời rạc - Nhóm 1",
              course: "Toán rời rạc",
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

    const first = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: `Chào nhóm 1! ${quote1} ${privateFooter1}`,
      sentAt: "2027-01-05T01:00:00.000Z",
      sender: "TS. Lê An",
    });
    const itemAId = first.createdItems[0].id;

    // 2. Ingest Notice 2 (Outlook) -> AI wrongly merges it into itemA
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Toán rời rạc - Nhóm 2",
              course: "Toán rời rạc",
              date: "2027-01-07",
              startTime: "14:00",
              endTime: "16:00",
              location: "Phòng B205",
              priority: "high",
              quote: quote2,
              matchedItemId: itemAId,
            },
          ],
        },
      ],
    }));

    const mergedPaste = await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: notice2Text,
      sentAt: "2027-01-05T01:30:00.000Z",
      sender: "ThS. Phạm Bình",
    });
    expect(mergedPaste.status).toBe("duplicate");

    const beforeSplit = await core.getScheduleView(user.id);
    expect(beforeSplit.draftItems).toHaveLength(1);
    expect(beforeSplit.draftItems[0].citations).toHaveLength(2);
    const citation2 = beforeSplit.draftItems[0].citations[1];
    expect(citation2.id).toBeTruthy();

    // 3. User clicks "Tách" on citation2
    const splitRes = await core.splitCitation(
      user.id,
      itemAId,
      citation2.id ?? citation2.noticeKey
    );
    expect(splitRes.ok).toBe(true);
    if (!splitRes.ok) return;

    expect(splitRes.originalItem.id).toBe(itemAId);
    expect(splitRes.originalItem.citations).toHaveLength(1);
    expect(splitRes.originalItem.citations[0].quote).toBe(quote1);

    const itemBId = splitRes.newItem.id;
    expect(itemBId).not.toBe(itemAId);
    expect(splitRes.newItem.status).toBe("pending_review");
    expect(splitRes.newItem.title).toBe("Toán rời rạc - Nhóm 2");
    expect(splitRes.newItem.date).toBe("2027-01-07");
    expect(splitRes.newItem.startTime).toBe("14:00");
    expect(splitRes.newItem.endTime).toBe("16:00");
    expect(splitRes.newItem.location).toBe("Phòng B205");
    expect(splitRes.newItem.priority).toBe("high");
    expect(splitRes.newItem.citations).toHaveLength(1);
    expect(splitRes.newItem.citations[0]).toMatchObject({
      source: "outlook",
      sender: "ThS. Phạm Bình",
      quote: quote2,
    });

    const afterSplit = await core.getScheduleView(user.id);
    expect(afterSplit.draftItems).toHaveLength(2);

    // Privacy invariant: neither items nor splitBlocks ever persist raw unquoted text
    const serialized = JSON.stringify({
      items: await store.listItems(user.id),
      splitBlocks: await store.listSplitBlocks(user.id),
    });
    expect(serialized).not.toContain("SECRET-AAA-111");
    expect(serialized).not.toContain("SECRET-BBB-222");

    // 4. Re-ingest the exact same Notice 2 — AI STILL wrongly suggests matchedItemId = itemAId!
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Toán rời rạc - Nhóm 2",
              course: "Toán rời rạc",
              date: "2027-01-07",
              startTime: "14:00",
              endTime: "16:00",
              location: "Phòng B205",
              priority: "high",
              quote: quote2,
              matchedItemId: itemAId, // AI repeats its mistake!
            },
          ],
        },
      ],
    }));

    const reingest = await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: notice2Text,
      sentAt: "2027-01-05T02:00:00.000Z",
      sender: "ThS. Phạm Bình",
    });
    expect(reingest.status).toBe("duplicate");

    // Must STILL be TWO separate items (NEVER merged back into itemA, and NEVER duplicated into 3 items!)
    const afterReingest = await core.getScheduleView(user.id);
    expect(afterReingest.draftItems).toHaveLength(2);
    const itemA = afterReingest.draftItems.find((i) => i.id === itemAId)!;
    const itemB = afterReingest.draftItems.find((i) => i.id === itemBId)!;
    expect(itemA.citations).toHaveLength(1);
    expect(itemA.citations[0].quote).toBe(quote1);
    expect(itemB.citations).toHaveLength(1);
    expect(itemB.citations[0].quote).toBe(quote2);
  });

  it("reverts draft fields that were only filled by the split citation and validates split preconditions", async () => {
    const quote1 = "Họp nhóm đồ án lúc 15:00 ngày 8/1.";
    const quote2 = "Họp nhóm khác lúc 15:00-17:00 ngày 8/1 tại Phòng C303.";

    const { core, aiReader } = createHarness();
    const user = await core.startDemoSession();

    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Họp nhóm đồ án",
              date: "2027-01-08",
              startTime: "15:00",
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
    const singleCitationKey = first.createdItems[0].citations[0].noticeKey;

    // Cannot split when item has only 1 citation
    const singleSplit = await core.splitCitation(user.id, itemId, singleCitationKey);
    expect(singleSplit.ok).toBe(false);
    if (!singleSplit.ok) {
      expect(singleSplit.code).toBe("invalid_state");
    }

    // Wrongly merge citation 2 which fills endTime & location
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Họp nhóm CLB",
              date: "2027-01-08",
              startTime: "15:00",
              endTime: "17:00",
              location: "Phòng C303",
              quote: quote2,
              matchedItemId: itemId,
            },
          ],
        },
      ],
    }));

    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: quote2,
      sentAt: "2027-01-05T01:30:00.000Z",
    });

    const mergedView = await core.getScheduleView(user.id);
    expect(mergedView.draftItems[0].location).toBe("Phòng C303");
    expect(mergedView.draftItems[0].endTime).toBe("17:00");
    const cit2Key = mergedView.draftItems[0].citations[1].noticeKey;

    // Split by noticeKey
    const splitRes = await core.splitCitation(user.id, itemId, cit2Key);
    expect(splitRes.ok).toBe(true);
    if (!splitRes.ok) return;

    // Original item reverts missing fields that only came from citation 2
    expect(splitRes.originalItem.location).toBeUndefined();
    expect(splitRes.originalItem.endTime).toBeUndefined();
    expect(splitRes.originalItem.reviewReasons).toContain("missing_location");
    expect(splitRes.originalItem.reviewReasons).toContain("missing_end_time");

    // New item has citation 2's full details
    expect(splitRes.newItem.title).toBe("Họp nhóm CLB");
    expect(splitRes.newItem.endTime).toBe("17:00");
    expect(splitRes.newItem.location).toBe("Phòng C303");
    expect(splitRes.newItem.needsReview).toBe(false);

    // Unknown item / citation return not_found
    const missingItem = await core.splitCitation(user.id, "nope", cit2Key);
    expect(missingItem.ok).toBe(false);
    if (!missingItem.ok) expect(missingItem.code).toBe("not_found");

    const missingCit = await core.splitCitation(user.id, itemId, "nope");
    expect(missingCit.ok).toBe(false);
    if (!missingCit.ok) expect(missingCit.code).toBe("not_found");
  });

  it("supports splitting a citation out of an approved item and blocks re-merging during subsequent Gmail sync", async () => {
    const quote1 = "Seminar Trí tuệ nhân tạo 09:00-11:00 ngày 9/1 tại Phòng A101.";
    const quote2 = "Seminar Khoa học dữ liệu 14:00-16:00 ngày 9/1 tại Phòng B202.";

    const { core, noticeSource, aiReader, seedGmailUser } = createHarness({
      notices: [
        {
          source: "gmail",
          externalId: "gmail-ai-1",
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
          externalId: "gmail-ai-1",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Seminar Trí tuệ nhân tạo",
              date: "2027-01-09",
              startTime: "09:00",
              endTime: "11:00",
              location: "Phòng A101",
              quote: quote1,
            },
          ],
        },
      ],
    }));

    const sync1 = await core.syncConnection(userId, "gmail");
    const approvedId = sync1.createdItemIds[0];
    await core.approveItem(userId, approvedId);

    // Wrongly merge a Gmail notice into the approved item
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gmail-ds-1",
        sender: "CLB Dữ liệu",
        sentAt: "2027-01-05T02:00:00.000Z",
        text: quote2,
      },
    ]);
    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-ds-1",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Seminar Khoa học dữ liệu",
              date: "2027-01-09",
              startTime: "14:00",
              endTime: "16:00",
              location: "Phòng B202",
              quote: quote2,
              matchedItemId: approvedId,
            },
          ],
        },
      ],
    }));

    await core.syncConnection(userId, "gmail");
    const mergedOfficial = (await core.getScheduleView(userId)).officialItems[0];
    expect(mergedOfficial.citations).toHaveLength(2);

    // Split the second citation out of the approved item
    const split = await core.splitCitation(
      userId,
      approvedId,
      mergedOfficial.citations[1].id!
    );
    expect(split.ok).toBe(true);
    if (!split.ok) return;

    expect(split.originalItem.status).toBe("approved");
    expect(split.originalItem.citations).toHaveLength(1);
    expect(split.newItem.status).toBe("pending_review");
    expect(split.newItem.title).toBe("Seminar Khoa học dữ liệu");

    // A forwarded copy of quote2 arrives via Gmail with a new externalId,
    // and AI again wrongly suggests matchedItemId = approvedId
    noticeSource.setNotices([
      {
        source: "gmail",
        externalId: "gmail-ds-1-fwd",
        sender: "CLB Dữ liệu",
        sentAt: "2027-01-05T03:00:00.000Z",
        text: quote2,
      },
    ]);
    aiReader.setHandler(() => ({
      results: [
        {
          externalId: "gmail-ds-1-fwd",
          hasSchedule: true,
          items: [
            {
              kind: "event",
              title: "Seminar Khoa học dữ liệu",
              date: "2027-01-09",
              startTime: "14:00",
              endTime: "16:00",
              location: "Phòng B202",
              quote: quote2,
              matchedItemId: approvedId,
            },
          ],
        },
      ],
    }));

    await core.syncConnection(userId, "gmail");

    const finalView = await core.getScheduleView(userId);
    expect(finalView.officialItems).toHaveLength(1);
    expect(finalView.officialItems[0].id).toBe(approvedId);
    expect(finalView.officialItems[0].citations).toHaveLength(1);
    expect(finalView.draftItems).toHaveLength(1);
    expect(finalView.draftItems[0].id).toBe(split.newItem.id);
    expect(finalView.draftItems[0].citations).toHaveLength(1);
  });
});
