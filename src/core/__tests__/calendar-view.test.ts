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
  const clock = new FakeClock(nowIso); // 09:00 VN on Tue 5/1/2027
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
      sender: "TS. Trần Văn B",
    });

    expect(res.status).toBe("extracted");
    return res.createdItems;
  }

  return { core, buildCore, store, clock, seedDraftItems };
}

describe("UniFlowCore calendar view & official item lifecycle (Ticket #9)", () => {
  it("removes an approved item from Lịch chính thức into Đã bỏ qua (Gỡ), and restores it back to Lịch nháp (Khôi phục)", async () => {
    const { core, buildCore, clock, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [event] = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Thực hành Công nghệ phần mềm",
          date: "2027-01-06",
          startTime: "14:00",
          endTime: "16:00",
          location: "Phòng Lab 3",
          quote: "Thực hành Công nghệ phần mềm 14:00-16:00 ngày 6/1 tại Phòng Lab 3.",
        },
      ],
      "Thực hành Công nghệ phần mềm 14:00-16:00 ngày 6/1 tại Phòng Lab 3."
    );

    const approved = await core.approveItem(user.id, event.id);
    expect(approved.ok).toBe(true);

    // Gỡ: approved -> ignored
    clock.advanceMs(60_000);
    const removed = await core.removeOfficialItem(user.id, event.id);
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.item.status).toBe("ignored");

    // Persists across simulated reload
    const viewAfterRemove = await buildCore().getScheduleView(user.id);
    expect(viewAfterRemove.officialItems).toHaveLength(0);
    expect(viewAfterRemove.draftItems).toHaveLength(0);
    expect(viewAfterRemove.ignoredItems).toHaveLength(1);
    expect(viewAfterRemove.ignoredItems[0].id).toBe(event.id);
    expect(viewAfterRemove.weekSummary.officialCount).toBe(0);

    // Khôi phục: ignored -> pending_review (Lịch nháp)
    clock.advanceMs(60_000);
    const restored = await buildCore().restoreItem(user.id, event.id);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.item.status).toBe("pending_review");

    const viewAfterRestore = await buildCore().getScheduleView(user.id);
    expect(viewAfterRestore.officialItems).toHaveLength(0);
    expect(viewAfterRestore.ignoredItems).toHaveLength(0);
    expect(viewAfterRestore.draftItems).toHaveLength(1);
    expect(viewAfterRestore.draftItems[0].id).toBe(event.id);
    expect(viewAfterRestore.weekSummary.pendingCount).toBe(1);

    // Rejects removeOfficialItem on non-approved or missing items
    const removeDraft = await core.removeOfficialItem(user.id, event.id);
    expect(removeDraft.ok).toBe(false);
    if (!removeDraft.ok) {
      expect(removeDraft.code).toBe("invalid_state");
    }

    const removeMissing = await core.removeOfficialItem(user.id, "missing-id");
    expect(removeMissing.ok).toBe(false);
    if (!removeMissing.ok) {
      expect(removeMissing.code).toBe("not_found");
    }
  });

  it("places a date-only deadline at the top of its day ('Trước D/M') and marks it isPast only after 23:59:59 Vietnam time", async () => {
    // 09:00 VN on Tue 5/1/2027
    const { core, clock, seedDraftItems } = createTestHarness(
      "2027-01-05T02:00:00.000Z"
    );
    const user = await core.startDemoSession();

    const [deadline] = await seedDraftItems(
      user.id,
      [
        {
          kind: "deadline",
          title: "Nộp đề cương đồ án",
          date: "2027-01-05",
          quote: "Nộp đề cương đồ án trong ngày 5/1.",
        },
      ],
      "Nộp đề cương đồ án trong ngày 5/1."
    );

    expect(deadline.kind).toBe("deadline");
    expect(deadline.displayTime).toBe("Trước 5/1");
    expect(deadline.startTime).toBeUndefined();
    expect(deadline.isPast).toBe(false);

    const approved = await core.approveItem(user.id, deadline.id);
    expect(approved.ok).toBe(true);

    // 23:59:59 VN on 5/1/2027 (16:59:59 UTC) — still same day, MUST NOT be past
    clock.set(new Date("2027-01-05T16:59:59.000Z"));
    const viewLateSameDay = await core.getScheduleView(user.id);
    expect(viewLateSameDay.officialItems).toHaveLength(1);
    expect(viewLateSameDay.officialItems[0].displayTime).toBe("Trước 5/1");
    expect(viewLateSameDay.officialItems[0].isPast).toBe(false);
    expect(viewLateSameDay.weekSummary.officialCount).toBe(1);
    expect(viewLateSameDay.weekSummary.pastCount).toBe(0);

    // 00:00:00 VN on 6/1/2027 (17:00:00 UTC on 5/1) — next day, MUST now be past
    clock.set(new Date("2027-01-05T17:00:00.000Z"));
    const viewNextDay = await core.getScheduleView(user.id);
    expect(viewNextDay.officialItems).toHaveLength(1);
    expect(viewNextDay.officialItems[0].isPast).toBe(true);
    expect(viewNextDay.weekSummary.officialCount).toBe(0);
    expect(viewNextDay.weekSummary.pastCount).toBe(1);
  });

  it("ensures officialItems contains ONLY approved items and computes weekSummary accurately for any viewed week", async () => {
    // 09:00 VN on Tue 5/1/2027 (week 4/1 – 10/1/2027)
    const { core, clock, seedDraftItems } = createTestHarness(
      "2027-01-05T02:00:00.000Z"
    );
    const user = await core.startDemoSession();

    const items = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Buổi học sáng thứ Ba",
          date: "2027-01-05",
          startTime: "09:30",
          endTime: "11:00",
          location: "A101",
          quote: "Buổi học sáng thứ Ba 09:30-11:00.",
        },
        {
          kind: "event",
          title: "Seminar chiều thứ Tư",
          date: "2027-01-06",
          startTime: "14:00",
          endTime: "16:00",
          location: "B202",
          quote: "Seminar chiều thứ Tư 14:00-16:00.",
        },
        {
          kind: "event",
          title: "Buổi học đã bị báo hủy",
          date: "2027-01-07",
          startTime: "08:00",
          endTime: "10:00",
          isCancelled: true,
          quote: "Buổi học thứ Năm bị báo hủy.",
        },
        {
          kind: "event",
          title: "Mục nháp chờ duyệt tuần này",
          date: "2027-01-08",
          startTime: "15:00",
          endTime: "17:00",
          quote: "Mục nháp chờ duyệt thứ Sáu.",
        },
        {
          kind: "deadline",
          title: "Deadline bị bỏ qua",
          date: "2027-01-09",
          quote: "Deadline thứ Bảy.",
        },
        {
          kind: "event",
          title: "Thi cuối kỳ tuần sau",
          date: "2027-01-13",
          startTime: "08:00",
          endTime: "10:00",
          location: "Hội trường C",
          quote: "Thi cuối kỳ ngày 13/1.",
        },
      ],
      "Buổi học sáng thứ Ba 09:30-11:00. Seminar chiều thứ Tư 14:00-16:00. Buổi học thứ Năm bị báo hủy. Mục nháp chờ duyệt thứ Sáu. Deadline thứ Bảy. Thi cuối kỳ ngày 13/1."
    );

    const byTitle = (t: string) => items.find((i) => i.title === t)!;

    // Approve 3 items in current week (1 will become past, 1 future official, 1 cancelled) + 1 in next week
    await core.approveItem(user.id, byTitle("Buổi học sáng thứ Ba").id);
    await core.approveItem(user.id, byTitle("Seminar chiều thứ Tư").id);
    await core.approveItem(user.id, byTitle("Buổi học đã bị báo hủy").id);
    await core.approveItem(user.id, byTitle("Thi cuối kỳ tuần sau").id);

    // Dismiss 1 item so it is ignored
    await core.dismissItem(user.id, byTitle("Deadline bị bỏ qua").id);

    // Advance to 12:00 VN on Tue 5/1/2027 so "Buổi học sáng thứ Ba" (09:30-11:00) is now past
    clock.set(new Date("2027-01-05T05:00:00.000Z"));

    const currentWeekView = await core.getScheduleView(user.id);
    expect(currentWeekView.officialItems.every((i) => i.status === "approved")).toBe(
      true
    );
    expect(currentWeekView.officialItems.map((i) => i.title)).toEqual([
      "Buổi học sáng thứ Ba",
      "Seminar chiều thứ Tư",
      "Buổi học đã bị báo hủy",
      "Thi cuối kỳ tuần sau",
    ]);
    expect(currentWeekView.draftItems.map((i) => i.title)).toEqual([
      "Mục nháp chờ duyệt tuần này",
    ]);
    expect(currentWeekView.ignoredItems.map((i) => i.title)).toEqual([
      "Deadline bị bỏ qua",
    ]);

    expect(currentWeekView.weekSummary).toEqual({
      weekStart: "2027-01-04",
      weekEnd: "2027-01-10",
      pastCount: 1,
      officialCount: 1,
      pendingCount: 1,
      cancelledCount: 1,
    });

    // Query summary for next week (11/1 – 17/1/2027)
    const nextWeekView = await core.getScheduleView(user.id, {
      weekDate: "2027-01-13",
    });
    expect(nextWeekView.weekSummary).toEqual({
      weekStart: "2027-01-11",
      weekEnd: "2027-01-17",
      pastCount: 0,
      officialCount: 1,
      pendingCount: 0,
      cancelledCount: 0,
    });
  });

  it("edits an approved item cleanly while preserving approved status and enforcing time validation", async () => {
    const { core, buildCore, clock, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [event] = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Lý thuyết Đồ thị",
          date: "2027-01-06",
          startTime: "07:00",
          endTime: "09:00",
          location: "Phòng A201",
          quote: "Lý thuyết Đồ thị 07:00-09:00 ngày 6/1 tại Phòng A201.",
        },
      ],
      "Lý thuyết Đồ thị 07:00-09:00 ngày 6/1 tại Phòng A201."
    );

    await core.approveItem(user.id, event.id);

    // Rejects endTime <= startTime on approved item
    const invalidTime = await core.editItem(user.id, event.id, {
      startTime: "10:00",
      endTime: "09:30",
    });
    expect(invalidTime.ok).toBe(false);
    if (!invalidTime.ok) {
      expect(invalidTime.code).toBe("validation_error");
    }

    // Rejects clearing date on approved item
    const missingDate = await core.editItem(user.id, event.id, {
      date: null,
    });
    expect(missingDate.ok).toBe(false);
    if (!missingDate.ok) {
      expect(missingDate.code).toBe("validation_error");
    }

    // Valid edit keeps status = approved and updates fields immediately
    clock.advanceMs(60_000);
    const edited = await core.editItem(user.id, event.id, {
      title: "Lý thuyết Đồ thị (đổi phòng)",
      startTime: "08:00",
      endTime: "10:30",
      location: "Phòng B405",
      priority: "high",
    });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.item.status).toBe("approved");
    expect(edited.item.displayTime).toBe("08:00–10:30, 6/1");

    const reloaded = await buildCore().getScheduleView(user.id);
    expect(reloaded.officialItems).toHaveLength(1);
    expect(reloaded.officialItems[0]).toMatchObject({
      id: event.id,
      status: "approved",
      title: "Lý thuyết Đồ thị (đổi phòng)",
      startTime: "08:00",
      endTime: "10:30",
      location: "Phòng B405",
      priority: "high",
    });
  });
});
