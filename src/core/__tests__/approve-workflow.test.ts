import { describe, expect, it } from "vitest";
import { createUniFlowCore } from "@/core/engine";
import { MemoryStore } from "@/adapters/memory-store";
import {
  FakeAiReader,
  FakeClock,
  FakeNoticeSource,
  FakePushSender,
} from "@/adapters/fakes";
import type { AiExtractedItem } from "@/core/types";

function createTestHarness(nowIso = "2027-01-05T02:00:00.000Z") {
  const store = new MemoryStore({ schemaVersion: "0001" });
  const clock = new FakeClock(nowIso); // 09:00 VN on 5/1/2027
  const aiReader = new FakeAiReader();
  const pushSender = new FakePushSender();
  const noticeSource = new FakeNoticeSource();

  const buildCore = () =>
    createUniFlowCore({
      noticeSource,
      aiReader,
      store,
      pushSender,
      clock,
    });

  const core = buildCore();

  async function seedDraftItems(
    userId: string,
    items: AiExtractedItem[],
    noticeText = "Thông báo lịch học và deadline từ giảng viên."
  ) {
    aiReader.setHandler(({ notices }) => ({
      results: [
        {
          externalId: notices[0].externalId,
          hasSchedule: true,
          items,
        },
      ],
    }));

    const res = await core.ingestQuickPaste(userId, {
      source: "teams",
      text: noticeText,
      sentAt: "2027-01-05T01:00:00.000Z",
      sender: "TS. Nguyễn Văn A",
    });

    expect(res.status).toBe("extracted");
    return res.createdItems;
  }

  return { core, buildCore, store, clock, seedDraftItems };
}

describe("UniFlowCore approval eligibility & approveItem (Ticket #8)", () => {
  it("allows immediate approval for a deadline with date and time", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [deadline] = await seedDraftItems(
      user.id,
      [
        {
          kind: "deadline",
          title: "Nộp báo cáo giữa kỳ",
          date: "2027-01-06",
          startTime: "23:59",
          quote: "Nộp báo cáo giữa kỳ trước 23:59 ngày 6/1.",
        },
      ],
      "Nộp báo cáo giữa kỳ trước 23:59 ngày 6/1."
    );

    expect(deadline.canApprove).toBe(true);
    expect(deadline.missingFields).toEqual([]);
    expect(deadline.missingReason).toBeUndefined();
    expect(deadline.displayTime).toBe("23:59, 6/1");

    const approved = await core.approveItem(user.id, deadline.id);
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    expect(approved.item.status).toBe("approved");
    expect(approved.item.isNew).toBe(false);

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(0);
    expect(view.officialItems).toHaveLength(1);
    expect(view.officialItems[0].id).toBe(deadline.id);
    expect(view.officialItems[0].status).toBe("approved");
  });

  it("formats a date-only deadline as 'Trước D/M' and allows immediate approval", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [deadline] = await seedDraftItems(
      user.id,
      [
        {
          kind: "deadline",
          title: "Đăng ký đề tài",
          date: "2027-01-05",
          quote: "Đăng ký đề tài trong ngày 5/1.",
        },
      ],
      "Đăng ký đề tài trong ngày 5/1."
    );

    expect(deadline.canApprove).toBe(true);
    expect(deadline.missingFields).toEqual([]);
    expect(deadline.missingReason).toBeUndefined();
    expect(deadline.displayTime).toBe("Trước 5/1");

    const approved = await core.approveItem(user.id, deadline.id);
    expect(approved.ok).toBe(true);

    const view = await core.getScheduleView(user.id);
    expect(view.officialItems).toHaveLength(1);
    expect(view.officialItems[0].displayTime).toBe("Trước 5/1");
  });

  it("blocks approval for a deadline with no specific date and explains what is missing", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [undatedDeadline] = await seedDraftItems(
      user.id,
      [
        {
          kind: "deadline",
          title: "Nộp tiểu luận tuần sau",
          quote: "Nhớ nộp tiểu luận trong tuần sau nhé.",
        },
      ],
      "Nhớ nộp tiểu luận trong tuần sau nhé."
    );

    expect(undatedDeadline.canApprove).toBe(false);
    expect(undatedDeadline.missingFields).toEqual(["date"]);
    expect(undatedDeadline.missingReason).toMatch(/ngày/i);
    expect(undatedDeadline.needsReview).toBe(true);

    const attempt = await core.approveItem(user.id, undatedDeadline.id);
    expect(attempt.ok).toBe(false);
    if (attempt.ok) return;
    expect(attempt.code).toBe("not_approvable");
    expect(attempt.missingFields).toEqual(["date"]);
    expect(attempt.error).toMatch(/ngày/i);

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(1);
    expect(view.officialItems).toHaveLength(0);
  });

  it("allows immediate approval for an event with date and startTime, flagging 'Cần xem lại' when endTime or location is missing", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [eventMissingEndAndLoc, eventComplete] = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Họp nhóm đồ án",
          date: "2027-01-06",
          startTime: "15:00",
          quote: "Chiều 6/1 lúc 15:00 họp nhóm đồ án.",
        },
        {
          kind: "event",
          title: "Thi giữa kỳ Mạng",
          date: "2027-01-07",
          startTime: "08:00",
          endTime: "10:00",
          location: "Phòng A302",
          quote: "Thi giữa kỳ Mạng 08:00-10:00 ngày 7/1 tại Phòng A302.",
        },
      ],
      "Chiều 6/1 lúc 15:00 họp nhóm đồ án. Thi giữa kỳ Mạng 08:00-10:00 ngày 7/1 tại Phòng A302."
    );

    // Event missing endTime and location: approvable + needsReview
    expect(eventMissingEndAndLoc.canApprove).toBe(true);
    expect(eventMissingEndAndLoc.missingFields).toEqual([]);
    expect(eventMissingEndAndLoc.missingReason).toBeUndefined();
    expect(eventMissingEndAndLoc.needsReview).toBe(true);
    expect(eventMissingEndAndLoc.reviewReasons).toContain("missing_end_time");
    expect(eventMissingEndAndLoc.reviewReasons).toContain("missing_location");

    // Complete event: approvable + does not need review
    expect(eventComplete.canApprove).toBe(true);
    expect(eventComplete.needsReview).toBe(false);

    const res1 = await core.approveItem(user.id, eventMissingEndAndLoc.id);
    const res2 = await core.approveItem(user.id, eventComplete.id);
    expect(res1.ok).toBe(true);
    expect(res2.ok).toBe(true);

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(0);
    expect(view.officialItems).toHaveLength(2);
  });

  it("blocks approval for an event missing date or startTime and explains exactly what is missing", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const created = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Buổi ôn tập chưa có ngày",
          startTime: "09:00",
          quote: "Buổi ôn tập lúc 09:00 sẽ thông báo ngày sau.",
        },
        {
          kind: "event",
          title: "Seminar chưa có giờ",
          date: "2027-01-08",
          quote: "Seminar diễn ra vào ngày 8/1.",
        },
        {
          kind: "event",
          title: "Họp CLB thiếu cả ngày lẫn giờ",
          quote: "CLB sẽ họp trong tuần tới.",
        },
      ],
      "Buổi ôn tập lúc 09:00 sẽ thông báo ngày sau. Seminar diễn ra vào ngày 8/1. CLB sẽ họp trong tuần tới."
    );

    const noDate = created.find((i) => i.title === "Buổi ôn tập chưa có ngày")!;
    const noTime = created.find((i) => i.title === "Seminar chưa có giờ")!;
    const noBoth = created.find(
      (i) => i.title === "Họp CLB thiếu cả ngày lẫn giờ"
    )!;

    expect(noDate.canApprove).toBe(false);
    expect(noDate.missingFields).toEqual(["date"]);
    expect(noDate.missingReason).toMatch(/ngày/i);

    expect(noTime.canApprove).toBe(false);
    expect(noTime.missingFields).toEqual(["startTime"]);
    expect(noTime.missingReason).toMatch(/giờ bắt đầu/i);

    expect(noBoth.canApprove).toBe(false);
    expect(noBoth.missingFields).toEqual(["date", "startTime"]);
    expect(noBoth.missingReason).toMatch(/ngày/i);
    expect(noBoth.missingReason).toMatch(/giờ bắt đầu/i);

    for (const item of [noDate, noTime, noBoth]) {
      const res = await core.approveItem(user.id, item.id);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe("not_approvable");
      }
    }

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(3);
    expect(view.officialItems).toHaveLength(0);
  });
});

describe("UniFlowCore editItem & user edit preservation (Ticket #8)", () => {
  it("unlocks an undated deadline after choosing a date, edits all fields including priority, records userEditedFields & fieldTimestamps, and preserves edits upon approval", async () => {
    const { core, clock, seedDraftItems } = createTestHarness(
      "2027-01-05T02:00:00.000Z"
    );
    const user = await core.startDemoSession();

    const [undated] = await seedDraftItems(
      user.id,
      [
        {
          kind: "deadline",
          title: "Nộp báo cáo tuần sau",
          priority: "low",
          quote: "Nộp báo cáo trong tuần sau.",
        },
      ],
      "Nộp báo cáo trong tuần sau."
    );

    expect(undated.canApprove).toBe(false);

    // Advance clock to distinguish user edit timestamp from ingestion timestamp
    clock.advanceMs(5 * 60 * 1000);
    const editTimeIso = clock.now().toISOString();

    const edited = await core.editItem(user.id, undated.id, {
      title: "Nộp báo cáo đồ án (bản cuối)",
      course: "Công nghệ phần mềm",
      kind: "event",
      date: "2027-01-09",
      startTime: "14:00",
      endTime: "15:30",
      location: "Phòng B305",
      priority: "high",
    });

    expect(edited.ok).toBe(true);
    if (!edited.ok) return;

    expect(edited.item.canApprove).toBe(true);
    expect(edited.item.missingFields).toEqual([]);
    expect(edited.item.missingReason).toBeUndefined();
    expect(edited.item.needsReview).toBe(false);
    expect(edited.item.title).toBe("Nộp báo cáo đồ án (bản cuối)");
    expect(edited.item.course).toBe("Công nghệ phần mềm");
    expect(edited.item.kind).toBe("event");
    expect(edited.item.date).toBe("2027-01-09");
    expect(edited.item.startTime).toBe("14:00");
    expect(edited.item.endTime).toBe("15:30");
    expect(edited.item.location).toBe("Phòng B305");
    expect(edited.item.priority).toBe("high");
    expect(edited.item.displayTime).toBe("14:00–15:30, 9/1");

    // Records userEditedFields and per-field timestamps for downstream #12
    expect(edited.item.userEditedFields).toEqual([
      "title",
      "course",
      "kind",
      "date",
      "startTime",
      "endTime",
      "location",
      "priority",
    ]);
    expect(edited.item.fieldTimestamps.date).toEqual({
      at: editTimeIso,
      by: "user",
    });
    expect(edited.item.fieldTimestamps.startTime).toEqual({
      at: editTimeIso,
      by: "user",
    });
    expect(edited.item.fieldTimestamps.endTime).toEqual({
      at: editTimeIso,
      by: "user",
    });
    expect(edited.item.fieldTimestamps.location).toEqual({
      at: editTimeIso,
      by: "user",
    });
    expect(edited.item.fieldTimestamps.priority).toEqual({
      at: editTimeIso,
      by: "user",
    });

    // Approve preserves every edited value & user edit metadata
    clock.advanceMs(60 * 1000);
    const approved = await core.approveItem(user.id, undated.id);
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(0);
    expect(view.officialItems).toHaveLength(1);
    const official = view.officialItems[0];
    expect(official).toMatchObject({
      id: undated.id,
      status: "approved",
      title: "Nộp báo cáo đồ án (bản cuối)",
      course: "Công nghệ phần mềm",
      kind: "event",
      date: "2027-01-09",
      startTime: "14:00",
      endTime: "15:30",
      location: "Phòng B305",
      priority: "high",
    });
    expect(official.userEditedFields).toContain("date");
    expect(official.userEditedFields).toContain("priority");
    expect(official.fieldTimestamps.location).toEqual({
      at: editTimeIso,
      by: "user",
    });
  });

  it("only records fields that actually changed so untouched AI fields stay notice-sourced", async () => {
    const { core, clock, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [event] = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Thực hành Hệ điều hành",
          date: "2027-01-08",
          startTime: "13:00",
          endTime: "15:00",
          priority: "medium",
          quote: "Thực hành Hệ điều hành 13:00-15:00 ngày 8/1.",
        },
      ],
      "Thực hành Hệ điều hành 13:00-15:00 ngày 8/1."
    );

    clock.advanceMs(60_000);
    const edited = await core.editItem(user.id, event.id, {
      title: "Thực hành Hệ điều hành", // unchanged
      date: "2027-01-08", // unchanged
      startTime: "13:00", // unchanged
      endTime: "15:00", // unchanged
      location: "Phòng Lab 2", // newly filled by user
      priority: "high", // changed by user
    });

    expect(edited.ok).toBe(true);
    if (!edited.ok) return;

    expect(edited.item.userEditedFields).toEqual(["location", "priority"]);
    expect(edited.item.fieldTimestamps.date?.by).toBe("notice");
    expect(edited.item.fieldTimestamps.startTime?.by).toBe("notice");
    expect(edited.item.fieldTimestamps.location?.by).toBe("user");
    expect(edited.item.fieldTimestamps.priority?.by).toBe("user");
    expect(edited.item.needsReview).toBe(false);
  });

  it("rejects editItem when endTime <= startTime, endTime without startTime, invalid date/time, or blank title", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [event] = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Buổi học bù",
          date: "2027-01-08",
          startTime: "14:00",
          endTime: "16:00",
          location: "A101",
          quote: "Buổi học bù 14:00-16:00 ngày 8/1 tại A101.",
        },
      ],
      "Buổi học bù 14:00-16:00 ngày 8/1 tại A101."
    );

    // endTime equal to startTime
    const sameTime = await core.editItem(user.id, event.id, {
      startTime: "14:00",
      endTime: "14:00",
    });
    expect(sameTime.ok).toBe(false);
    if (!sameTime.ok) {
      expect(sameTime.code).toBe("validation_error");
      expect(sameTime.error).toMatch(/sau giờ bắt đầu/i);
    }

    // endTime before startTime
    const reverseTime = await core.editItem(user.id, event.id, {
      startTime: "16:00",
      endTime: "15:00",
    });
    expect(reverseTime.ok).toBe(false);
    if (!reverseTime.ok) {
      expect(reverseTime.code).toBe("validation_error");
    }

    // endTime without startTime
    const noStart = await core.editItem(user.id, event.id, {
      startTime: null,
      endTime: "16:00",
    });
    expect(noStart.ok).toBe(false);
    if (!noStart.ok) {
      expect(noStart.code).toBe("validation_error");
    }

    // Invalid calendar date
    const badDate = await core.editItem(user.id, event.id, {
      date: "2027-02-30",
    });
    expect(badDate.ok).toBe(false);
    if (!badDate.ok) {
      expect(badDate.code).toBe("validation_error");
    }

    // Invalid time format
    const badTime = await core.editItem(user.id, event.id, {
      startTime: "25:00",
    });
    expect(badTime.ok).toBe(false);
    if (!badTime.ok) {
      expect(badTime.code).toBe("validation_error");
    }

    // Empty title
    const blankTitle = await core.editItem(user.id, event.id, {
      title: "   ",
    });
    expect(blankTitle.ok).toBe(false);
    if (!blankTitle.ok) {
      expect(blankTitle.code).toBe("validation_error");
    }

    // Verify original item remained untouched after all rejected edits
    const view = await core.getScheduleView(user.id);
    expect(view.draftItems[0]).toMatchObject({
      title: "Buổi học bù",
      date: "2027-01-08",
      startTime: "14:00",
      endTime: "16:00",
    });
  });

  it("switches an event to a deadline cleanly (clearing endTime and event-only review reasons)", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [event] = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Nộp slide thuyết trình",
          date: "2027-01-07",
          quote: "Nộp slide thuyết trình ngày 7/1.",
        },
      ],
      "Nộp slide thuyết trình ngày 7/1."
    );

    expect(event.canApprove).toBe(false);
    expect(event.missingFields).toEqual(["startTime"]);

    const switched = await core.editItem(user.id, event.id, {
      kind: "deadline",
    });
    expect(switched.ok).toBe(true);
    if (!switched.ok) return;

    expect(switched.item.kind).toBe("deadline");
    expect(switched.item.canApprove).toBe(true);
    expect(switched.item.missingFields).toEqual([]);
    expect(switched.item.displayTime).toBe("Trước 7/1");
    expect(switched.item.reviewReasons).not.toContain("missing_start_time");
    expect(switched.item.reviewReasons).not.toContain("missing_location");
  });
});

describe("UniFlowCore dismissItem, restoreItem & reload persistence (Ticket #8)", () => {
  it("moves a draft item to ignored on dismiss and returns it to pending_review on restore", async () => {
    const { core, buildCore, clock, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [draft] = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Workshop Kỹ năng mềm",
          date: "2027-01-07",
          startTime: "15:00",
          endTime: "17:00",
          location: "Hội trường A",
          quote: "Workshop Kỹ năng mềm 15:00-17:00 ngày 7/1 tại Hội trường A.",
        },
      ],
      "Workshop Kỹ năng mềm 15:00-17:00 ngày 7/1 tại Hội trường A."
    );

    // Dismiss: pending_review -> ignored
    clock.advanceMs(30_000);
    const dismissed = await core.dismissItem(user.id, draft.id);
    expect(dismissed.ok).toBe(true);
    if (!dismissed.ok) return;
    expect(dismissed.item.status).toBe("ignored");

    // Verify in getScheduleView (including across simulated reload)
    const reloadedCoreAfterDismiss = buildCore();
    const viewAfterDismiss = await reloadedCoreAfterDismiss.getScheduleView(
      user.id
    );
    expect(viewAfterDismiss.draftItems).toHaveLength(0);
    expect(viewAfterDismiss.officialItems).toHaveLength(0);
    expect(viewAfterDismiss.ignoredItems).toHaveLength(1);
    expect(viewAfterDismiss.ignoredItems[0].id).toBe(draft.id);
    expect(viewAfterDismiss.weekSummary.pendingCount).toBe(0);

    // Approving an ignored item must fail until restored
    const approveIgnored = await reloadedCoreAfterDismiss.approveItem(
      user.id,
      draft.id
    );
    expect(approveIgnored.ok).toBe(false);
    if (!approveIgnored.ok) {
      expect(approveIgnored.code).toBe("invalid_state");
    }

    // Restore: ignored -> pending_review
    clock.advanceMs(30_000);
    const restored = await reloadedCoreAfterDismiss.restoreItem(
      user.id,
      draft.id
    );
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.item.status).toBe("pending_review");

    // Verify restored item persists across reload and can be approved
    const reloadedCoreAfterRestore = buildCore();
    const viewAfterRestore = await reloadedCoreAfterRestore.getScheduleView(
      user.id
    );
    expect(viewAfterRestore.draftItems).toHaveLength(1);
    expect(viewAfterRestore.draftItems[0].id).toBe(draft.id);
    expect(viewAfterRestore.ignoredItems).toHaveLength(0);
    expect(viewAfterRestore.weekSummary.pendingCount).toBe(1);

    const approved = await reloadedCoreAfterRestore.approveItem(
      user.id,
      draft.id
    );
    expect(approved.ok).toBe(true);

    const finalView = await buildCore().getScheduleView(user.id);
    expect(finalView.draftItems).toHaveLength(0);
    expect(finalView.officialItems).toHaveLength(1);
    expect(finalView.weekSummary.officialCount).toBe(1);
    expect(finalView.weekSummary.pendingCount).toBe(0);
  });

  it("rejects invalid state transitions and missing item IDs cleanly", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [draft] = await seedDraftItems(
      user.id,
      [
        {
          kind: "deadline",
          title: "Nộp bài tập tuần 2",
          date: "2027-01-08",
          quote: "Nộp bài tập tuần 2 trước 8/1.",
        },
      ],
      "Nộp bài tập tuần 2 trước 8/1."
    );

    // Cannot restore a pending_review item
    const restorePending = await core.restoreItem(user.id, draft.id);
    expect(restorePending.ok).toBe(false);
    if (!restorePending.ok) {
      expect(restorePending.code).toBe("invalid_state");
    }

    // Approve it, then dismissItem must reject approved item
    await core.approveItem(user.id, draft.id);
    const dismissApproved = await core.dismissItem(user.id, draft.id);
    expect(dismissApproved.ok).toBe(false);
    if (!dismissApproved.ok) {
      expect(dismissApproved.code).toBe("invalid_state");
    }

    // Unknown item returns not_found for all actions
    for (const action of [
      () => core.approveItem(user.id, "non-existent"),
      () => core.editItem(user.id, "non-existent", { title: "Mới" }),
      () => core.dismissItem(user.id, "non-existent"),
      () => core.restoreItem(user.id, "non-existent"),
    ]) {
      const res = await action();
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe("not_found");
      }
    }
  });
});
