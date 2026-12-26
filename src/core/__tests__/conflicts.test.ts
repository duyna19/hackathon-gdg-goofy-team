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

  const core = createUniFlowCore({
    noticeSource,
    aiReader,
    store,
    pushSender,
    clock,
  });

  async function seedDraftItems(
    userId: string,
    items: AiExtractedItem[],
    noticeText = "Thông báo lịch học và hoạt động sinh viên."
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
      sender: "Phòng Đào tạo",
    });

    expect(res.status).toBe("extracted");
    return res.createdItems;
  }

  return { core, store, clock, aiReader, seedDraftItems };
}

describe("UniFlowCore conflict detection — Cảnh báo xung đột (Ticket #10)", () => {
  it("reports symmetric conflicts for overlapping events, ignores back-to-back events, and never flags deadlines", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const created = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Thực hành Hệ điều hành",
          date: "2027-01-06",
          startTime: "13:00",
          endTime: "15:00",
          location: "Phòng Lab 1",
          quote: "Thực hành Hệ điều hành 13:00-15:00 ngày 6/1.",
        },
        {
          kind: "event",
          title: "Họp nhóm Đồ án",
          date: "2027-01-06",
          startTime: "14:00",
          endTime: "16:00",
          location: "Thư viện",
          quote: "Họp nhóm Đồ án 14:00-16:00 ngày 6/1.",
        },
        {
          kind: "event",
          title: "Seminar Trí tuệ nhân tạo",
          date: "2027-01-06",
          startTime: "15:00",
          endTime: "17:00",
          location: "Hội trường B",
          quote: "Seminar Trí tuệ nhân tạo 15:00-17:00 ngày 6/1.",
        },
        {
          kind: "deadline",
          title: "Nộp bài tập Hệ điều hành",
          date: "2027-01-06",
          startTime: "14:30",
          quote: "Nộp bài tập Hệ điều hành lúc 14:30 ngày 6/1.",
        },
        {
          kind: "deadline",
          title: "Nộp báo cáo ngày 6/1",
          date: "2027-01-06",
          quote: "Nộp báo cáo trong ngày 6/1.",
        },
      ],
      "Thực hành Hệ điều hành 13:00-15:00 ngày 6/1. Họp nhóm Đồ án 14:00-16:00 ngày 6/1. Seminar Trí tuệ nhân tạo 15:00-17:00 ngày 6/1. Nộp bài tập Hệ điều hành lúc 14:30 ngày 6/1. Nộp báo cáo trong ngày 6/1."
    );

    const byTitle = (t: string) => created.find((i) => i.title === t)!;
    const osLab = byTitle("Thực hành Hệ điều hành");
    const teamMeeting = byTitle("Họp nhóm Đồ án");
    const aiSeminar = byTitle("Seminar Trí tuệ nhân tạo");
    const timedDeadline = byTitle("Nộp bài tập Hệ điều hành");
    const dateOnlyDeadline = byTitle("Nộp báo cáo ngày 6/1");

    const view = await core.getScheduleView(user.id);
    const viewById = new Map(view.draftItems.map((i) => [i.id, i]));

    // 13:00-15:00 overlaps 14:00-16:00, but NOT back-to-back 15:00-17:00
    expect(viewById.get(osLab.id)?.conflicts).toEqual([
      {
        itemId: teamMeeting.id,
        title: "Họp nhóm Đồ án",
        date: "2027-01-06",
        startTime: "14:00",
        endTime: "16:00",
        status: "pending_review",
        timeRange: "14:00–16:00",
        displayTime: "14:00–16:00, 6/1",
      },
    ]);

    // 14:00-16:00 overlaps BOTH 13:00-15:00 and 15:00-17:00
    expect(viewById.get(teamMeeting.id)?.conflicts).toEqual([
      {
        itemId: osLab.id,
        title: "Thực hành Hệ điều hành",
        date: "2027-01-06",
        startTime: "13:00",
        endTime: "15:00",
        status: "pending_review",
        timeRange: "13:00–15:00",
        displayTime: "13:00–15:00, 6/1",
      },
      {
        itemId: aiSeminar.id,
        title: "Seminar Trí tuệ nhân tạo",
        date: "2027-01-06",
        startTime: "15:00",
        endTime: "17:00",
        status: "pending_review",
        timeRange: "15:00–17:00",
        displayTime: "15:00–17:00, 6/1",
      },
    ]);

    // 15:00-17:00 overlaps 14:00-16:00, NOT back-to-back 13:00-15:00
    expect(viewById.get(aiSeminar.id)?.conflicts).toEqual([
      {
        itemId: teamMeeting.id,
        title: "Họp nhóm Đồ án",
        date: "2027-01-06",
        startTime: "14:00",
        endTime: "16:00",
        status: "pending_review",
        timeRange: "14:00–16:00",
        displayTime: "14:00–16:00, 6/1",
      },
    ]);

    // Deadlines NEVER conflict
    expect(viewById.get(timedDeadline.id)?.conflicts).toEqual([]);
    expect(viewById.get(dateOnlyDeadline.id)?.conflicts).toEqual([]);
  });

  it("handles events missing endTime accurately at all boundaries (before, start, inside, end, and both missing endTime)", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const created = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Giải tích 2",
          date: "2027-01-06",
          startTime: "10:00",
          endTime: "12:00",
          location: "A101",
          quote: "Giải tích 2 từ 10:00 đến 12:00 ngày 6/1.",
        },
        {
          kind: "event",
          title: "Tư vấn học tập lúc 09:00",
          date: "2027-01-06",
          startTime: "09:00",
          quote: "Tư vấn học tập lúc 09:00 ngày 6/1.",
        },
        {
          kind: "event",
          title: "Khai mạc hội thảo lúc 10:00",
          date: "2027-01-06",
          startTime: "10:00",
          quote: "Khai mạc hội thảo lúc 10:00 ngày 6/1.",
        },
        {
          kind: "event",
          title: "Gặp cố vấn lúc 11:00",
          date: "2027-01-06",
          startTime: "11:00",
          quote: "Gặp cố vấn lúc 11:00 ngày 6/1.",
        },
        {
          kind: "event",
          title: "Ăn trưa CLB lúc 12:00",
          date: "2027-01-06",
          startTime: "12:00",
          quote: "Ăn trưa CLB lúc 12:00 ngày 6/1.",
        },
        {
          kind: "event",
          title: "Check-in sự kiện A lúc 15:00",
          date: "2027-01-06",
          startTime: "15:00",
          quote: "Check-in sự kiện A lúc 15:00 ngày 6/1.",
        },
        {
          kind: "event",
          title: "Check-in sự kiện B lúc 15:00",
          date: "2027-01-06",
          startTime: "15:00",
          quote: "Check-in sự kiện B lúc 15:00 ngày 6/1.",
        },
        {
          kind: "event",
          title: "Check-in sự kiện C lúc 15:30",
          date: "2027-01-06",
          startTime: "15:30",
          quote: "Check-in sự kiện C lúc 15:30 ngày 6/1.",
        },
      ],
      "Giải tích 2 từ 10:00 đến 12:00 ngày 6/1. Tư vấn học tập lúc 09:00 ngày 6/1. Khai mạc hội thảo lúc 10:00 ngày 6/1. Gặp cố vấn lúc 11:00 ngày 6/1. Ăn trưa CLB lúc 12:00 ngày 6/1. Check-in sự kiện A lúc 15:00 ngày 6/1. Check-in sự kiện B lúc 15:00 ngày 6/1. Check-in sự kiện C lúc 15:30 ngày 6/1."
    );

    const byTitle = (t: string) => created.find((i) => i.title === t)!;
    const calculus = byTitle("Giải tích 2");
    const beforeMissingEnd = byTitle("Tư vấn học tập lúc 09:00");
    const atStartMissingEnd = byTitle("Khai mạc hội thảo lúc 10:00");
    const insideMissingEnd = byTitle("Gặp cố vấn lúc 11:00");
    const atEndMissingEnd = byTitle("Ăn trưa CLB lúc 12:00");
    const openA = byTitle("Check-in sự kiện A lúc 15:00");
    const openB = byTitle("Check-in sự kiện B lúc 15:00");
    const openC = byTitle("Check-in sự kiện C lúc 15:30");

    const view = await core.getScheduleView(user.id);
    const byId = new Map(view.draftItems.map((i) => [i.id, i]));

    // 09:00 (before) and 12:00 (exact end / back-to-back) MUST NOT conflict
    expect(byId.get(beforeMissingEnd.id)?.conflicts).toEqual([]);
    expect(byId.get(atEndMissingEnd.id)?.conflicts).toEqual([]);

    // 10:00 (start) and 11:00 (strictly inside) MUST conflict symmetrically with 10:00-12:00
    expect(byId.get(atStartMissingEnd.id)?.conflicts).toEqual([
      {
        itemId: calculus.id,
        title: "Giải tích 2",
        date: "2027-01-06",
        startTime: "10:00",
        endTime: "12:00",
        status: "pending_review",
        timeRange: "10:00–12:00",
        displayTime: "10:00–12:00, 6/1",
      },
    ]);

    expect(byId.get(insideMissingEnd.id)?.conflicts).toEqual([
      {
        itemId: calculus.id,
        title: "Giải tích 2",
        date: "2027-01-06",
        startTime: "10:00",
        endTime: "12:00",
        status: "pending_review",
        timeRange: "10:00–12:00",
        displayTime: "10:00–12:00, 6/1",
      },
    ]);

    // And 10:00-12:00 symmetrically reports BOTH 10:00 and 11:00 missing-end events
    expect(byId.get(calculus.id)?.conflicts).toEqual([
      {
        itemId: atStartMissingEnd.id,
        title: "Khai mạc hội thảo lúc 10:00",
        date: "2027-01-06",
        startTime: "10:00",
        status: "pending_review",
        timeRange: "10:00 – ?",
        displayTime: "10:00 – ?, 6/1",
      },
      {
        itemId: insideMissingEnd.id,
        title: "Gặp cố vấn lúc 11:00",
        date: "2027-01-06",
        startTime: "11:00",
        status: "pending_review",
        timeRange: "11:00 – ?",
        displayTime: "11:00 – ?, 6/1",
      },
    ]);

    // Two events both missing endTime conflict ONLY when they share the exact same startTime
    expect(byId.get(openA.id)?.conflicts).toEqual([
      {
        itemId: openB.id,
        title: "Check-in sự kiện B lúc 15:00",
        date: "2027-01-06",
        startTime: "15:00",
        status: "pending_review",
        timeRange: "15:00 – ?",
        displayTime: "15:00 – ?, 6/1",
      },
    ]);
    expect(byId.get(openB.id)?.conflicts).toEqual([
      {
        itemId: openA.id,
        title: "Check-in sự kiện A lúc 15:00",
        date: "2027-01-06",
        startTime: "15:00",
        status: "pending_review",
        timeRange: "15:00 – ?",
        displayTime: "15:00 – ?, 6/1",
      },
    ]);
    expect(byId.get(openC.id)?.conflicts).toEqual([]);
  });

  it("detects draft-vs-official conflicts, allows approving conflicting drafts while keeping conflict warning on Lịch chính thức, and clears conflicts on edit/dismiss/remove", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const [officialEvent] = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Lập trình Web",
          date: "2027-01-07",
          startTime: "08:00",
          endTime: "10:00",
          location: "Phòng C201",
          quote: "Lập trình Web 08:00-10:00 ngày 7/1 tại Phòng C201.",
        },
      ],
      "Lập trình Web 08:00-10:00 ngày 7/1 tại Phòng C201."
    );

    const approvedA = await core.approveItem(user.id, officialEvent.id);
    expect(approvedA.ok).toBe(true);

    // Ingest an overlapping draft event + an unrelated event on another day
    const [conflictingDraft, otherDayDraft] = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Thi nói Tiếng Anh",
          date: "2027-01-07",
          startTime: "09:00",
          endTime: "11:00",
          location: "Phòng D105",
          quote: "Thi nói Tiếng Anh 09:00-11:00 ngày 7/1 tại Phòng D105.",
        },
        {
          kind: "event",
          title: "Sinh hoạt lớp",
          date: "2027-01-08",
          startTime: "09:00",
          endTime: "11:00",
          quote: "Sinh hoạt lớp 09:00-11:00 ngày 8/1.",
        },
      ],
      "Thi nói Tiếng Anh 09:00-11:00 ngày 7/1 tại Phòng D105. Sinh hoạt lớp 09:00-11:00 ngày 8/1."
    );

    // ingestQuickPaste result already carries accurate conflicts
    expect(conflictingDraft.conflicts).toHaveLength(1);
    expect(conflictingDraft.conflicts[0]).toMatchObject({
      itemId: officialEvent.id,
      title: "Lập trình Web",
      status: "approved",
      timeRange: "08:00–10:00",
    });
    expect(otherDayDraft.conflicts).toEqual([]);

    // Draft vs Official symmetric visibility in getScheduleView
    const draftVsOfficialView = await core.getScheduleView(user.id);
    expect(
      draftVsOfficialView.officialItems.find((i) => i.id === officialEvent.id)
        ?.conflicts
    ).toEqual([
      {
        itemId: conflictingDraft.id,
        title: "Thi nói Tiếng Anh",
        date: "2027-01-07",
        startTime: "09:00",
        endTime: "11:00",
        status: "pending_review",
        timeRange: "09:00–11:00",
        displayTime: "09:00–11:00, 7/1",
      },
    ]);

    // User CAN STILL approve a conflicting draft; conflict warning stays on Lịch chính thức!
    const approvedB = await core.approveItem(user.id, conflictingDraft.id);
    expect(approvedB.ok).toBe(true);
    if (!approvedB.ok) return;
    expect(approvedB.item.status).toBe("approved");
    expect(approvedB.item.conflicts).toHaveLength(1);
    expect(approvedB.item.conflicts[0]).toMatchObject({
      itemId: officialEvent.id,
      title: "Lập trình Web",
      status: "approved",
    });

    const bothOfficialView = await core.getScheduleView(user.id);
    const officialA = bothOfficialView.officialItems.find(
      (i) => i.id === officialEvent.id
    )!;
    const officialB = bothOfficialView.officialItems.find(
      (i) => i.id === conflictingDraft.id
    )!;
    expect(officialA.conflicts[0]).toMatchObject({
      itemId: officialB.id,
      status: "approved",
    });
    expect(officialB.conflicts[0]).toMatchObject({
      itemId: officialA.id,
      status: "approved",
    });

    // Editing time to non-overlapping automatically clears the conflict on BOTH items
    const movedB = await core.editItem(user.id, officialB.id, {
      startTime: "10:00",
      endTime: "12:00",
    });
    expect(movedB.ok).toBe(true);
    if (!movedB.ok) return;
    expect(movedB.item.conflicts).toEqual([]);

    const afterEditView = await core.getScheduleView(user.id);
    expect(
      afterEditView.officialItems.find((i) => i.id === officialA.id)?.conflicts
    ).toEqual([]);
    expect(
      afterEditView.officialItems.find((i) => i.id === officialB.id)?.conflicts
    ).toEqual([]);

    // Move back into overlap, then remove (Gỡ) officialB -> conflict clears automatically
    await core.editItem(user.id, officialB.id, {
      startTime: "08:30",
      endTime: "10:30",
    });
    const removedB = await core.removeOfficialItem(user.id, officialB.id);
    expect(removedB.ok).toBe(true);
    if (!removedB.ok) return;
    expect(removedB.item.conflicts).toEqual([]);

    const afterRemoveView = await core.getScheduleView(user.id);
    expect(
      afterRemoveView.officialItems.find((i) => i.id === officialA.id)?.conflicts
    ).toEqual([]);
    expect(
      afterRemoveView.ignoredItems.find((i) => i.id === officialB.id)?.conflicts
    ).toEqual([]);

    // Restore back to Lịch nháp -> conflict returns; Dismiss (Bỏ qua) -> conflict clears again
    const restoredB = await core.restoreItem(user.id, officialB.id);
    expect(restoredB.ok).toBe(true);
    if (!restoredB.ok) return;
    expect(restoredB.item.conflicts).toHaveLength(1);

    const dismissedB = await core.dismissItem(user.id, officialB.id);
    expect(dismissedB.ok).toBe(true);

    const afterDismissView = await core.getScheduleView(user.id);
    expect(
      afterDismissView.officialItems.find((i) => i.id === officialA.id)
        ?.conflicts
    ).toEqual([]);
  });

  it("excludes cancelled events from conflicts and evaluates pendingUpdate at its proposed new time (excluding self)", async () => {
    const { core, store, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const created = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Cơ sở dữ liệu",
          date: "2027-01-08",
          startTime: "08:00",
          endTime: "10:00",
          quote: "Cơ sở dữ liệu 08:00-10:00 ngày 8/1.",
        },
        {
          kind: "event",
          title: "Mạng máy tính",
          date: "2027-01-08",
          startTime: "13:00",
          endTime: "15:00",
          quote: "Mạng máy tính 13:00-15:00 ngày 8/1.",
        },
        {
          kind: "event",
          title: "Buổi học đã hủy",
          date: "2027-01-08",
          startTime: "08:30",
          endTime: "10:30",
          isCancelled: true,
          quote: "Buổi học đã hủy 08:30-10:30 ngày 8/1.",
        },
      ],
      "Cơ sở dữ liệu 08:00-10:00 ngày 8/1. Mạng máy tính 13:00-15:00 ngày 8/1. Buổi học đã hủy 08:30-10:30 ngày 8/1."
    );

    const eventA = created.find((i) => i.title === "Cơ sở dữ liệu")!;
    const eventB = created.find((i) => i.title === "Mạng máy tính")!;
    const cancelledEvent = created.find((i) => i.title === "Buổi học đã hủy")!;

    await core.approveItem(user.id, eventA.id);
    await core.approveItem(user.id, eventB.id);
    await core.approveItem(user.id, cancelledEvent.id);

    // Cancelled event overlaps 08:00-10:00, yet MUST NOT cause a conflict
    const initialView = await core.getScheduleView(user.id);
    expect(
      initialView.officialItems.find((i) => i.id === eventA.id)?.conflicts
    ).toEqual([]);
    expect(
      initialView.officialItems.find((i) => i.id === cancelledEvent.id)
        ?.conflicts
    ).toEqual([]);

    // Forward-compatibility with Ticket #12:
    // Simulate a pendingUpdate shifting eventB (13:00-15:00) to 09:00-11:00 (overlapping eventA)
    const storedB = await store.getItem(user.id, eventB.id);
    expect(storedB).not.toBeNull();
    await store.saveItems(user.id, [
      {
        ...storedB!,
        pendingUpdate: {
          startTime: "09:00",
          endTime: "11:00",
          detectedAt: "2027-01-05T02:10:00.000Z",
          sourceNoticeKey: "gmail:update-1",
        },
      },
    ]);

    const updateConflictView = await core.getScheduleView(user.id);
    const updatedB = updateConflictView.draftItems.find(
      (i) => i.id === eventB.id
    )!;
    const officialA = updateConflictView.officialItems.find(
      (i) => i.id === eventA.id
    )!;

    // eventB conflicts with eventA at its proposed time, NEVER with itself
    expect(updatedB.conflicts).toEqual([
      {
        itemId: eventA.id,
        title: "Cơ sở dữ liệu",
        date: "2027-01-08",
        startTime: "08:00",
        endTime: "10:00",
        status: "approved",
        timeRange: "08:00–10:00",
        displayTime: "08:00–10:00, 8/1",
      },
    ]);
    expect(officialA.conflicts).toEqual([
      {
        itemId: eventB.id,
        title: "Mạng máy tính",
        date: "2027-01-08",
        startTime: "09:00",
        endTime: "11:00",
        status: "approved",
        timeRange: "09:00–11:00",
        displayTime: "09:00–11:00, 8/1",
      },
    ]);

    // When pendingUpdate is shifted only slightly (e.g. 13:30-15:30), it MUST NOT conflict with its own old slot (13:00-15:00)
    await store.saveItems(user.id, [
      {
        ...storedB!,
        pendingUpdate: {
          startTime: "13:30",
          endTime: "15:30",
          detectedAt: "2027-01-05T02:15:00.000Z",
          sourceNoticeKey: "gmail:update-2",
        },
      },
    ]);

    const selfShiftView = await core.getScheduleView(user.id);
    expect(
      selfShiftView.draftItems.find((i) => i.id === eventB.id)?.conflicts
    ).toEqual([]);

    // When pendingUpdate is a cancellation, it MUST NOT conflict with anything
    const storedA = await store.getItem(user.id, eventA.id);
    await store.saveItems(user.id, [
      {
        ...storedB!,
        startTime: "08:30",
        endTime: "10:30",
        pendingUpdate: {
          isCancelled: true,
          detectedAt: "2027-01-05T02:20:00.000Z",
          sourceNoticeKey: "gmail:cancel-1",
        },
      },
      storedA!,
    ]);

    const cancelUpdateView = await core.getScheduleView(user.id);
    expect(
      cancelUpdateView.officialItems.find((i) => i.id === eventA.id)?.conflicts
    ).toEqual([]);
    expect(
      cancelUpdateView.draftItems.find((i) => i.id === eventB.id)?.conflicts
    ).toEqual([]);
  });

  it("ignores undated events and events missing startTime during conflict detection", async () => {
    const { core, seedDraftItems } = createTestHarness();
    const user = await core.startDemoSession();

    const created = await seedDraftItems(
      user.id,
      [
        {
          kind: "event",
          title: "Học bù Đại số",
          date: "2027-01-09",
          startTime: "08:00",
          endTime: "10:00",
          quote: "Học bù Đại số 08:00-10:00 ngày 9/1.",
        },
        {
          kind: "event",
          title: "Họp đoàn viên (chưa rõ giờ)",
          date: "2027-01-09",
          quote: "Họp đoàn viên ngày 9/1.",
        },
        {
          kind: "event",
          title: "Hội thảo chưa có ngày",
          quote: "Hội thảo sẽ thông báo ngày sau.",
        },
      ],
      "Học bù Đại số 08:00-10:00 ngày 9/1. Họp đoàn viên ngày 9/1. Hội thảo sẽ thông báo ngày sau."
    );

    const view = await core.getScheduleView(user.id);
    for (const item of created) {
      expect(
        view.draftItems.find((i) => i.id === item.id)?.conflicts
      ).toEqual([]);
    }
  });
});
