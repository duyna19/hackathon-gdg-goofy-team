import { describe, expect, it } from "vitest";
import { createUniFlowCore } from "@/core/engine";
import { MemoryStore } from "@/adapters/memory-store";
import {
  FakeAiReader,
  FakeClock,
  FakeNoticeSource,
  FakePushSender,
} from "@/adapters/fakes";

function createTestCore(options?: {
  nowIso?: string;
  aiHandler?: ConstructorParameters<typeof FakeAiReader>[0];
  demoAiLimit?: number;
}) {
  const store = new MemoryStore({ schemaVersion: "0001" });
  const clock = new FakeClock(options?.nowIso ?? "2027-01-05T02:00:00.000Z"); // 09:00 VN on 5/1/2027
  const aiReader = new FakeAiReader(options?.aiHandler);
  const pushSender = new FakePushSender();
  const core = createUniFlowCore(
    {
      noticeSource: new FakeNoticeSource(),
      aiReader,
      store,
      pushSender,
      clock,
    },
    { demoAiLimit: options?.demoAiLimit ?? 10 }
  );

  return { core, store, clock, aiReader, pushSender };
}

describe("UniFlowCore quick paste ingestion (Ticket #6)", () => {
  it("extracts one notice mentioning two items into two draft schedule items with verified citations and notice metadata", async () => {
    const noticeText =
      "Chào cả lớp, nhớ lịch tuần này: Buổi seminar AI diễn ra 14:00-16:00 ngày 7/1 tại phòng B204. Ngoài ra hạn nộp báo cáo Lab 2 là trước 8/1 nhé. Chúc mọi người học tốt!";

    const { core, pushSender } = createTestCore({
      aiHandler: ({ notices }) => ({
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Seminar AI",
                course: "Nhập môn AI",
                date: "2027-01-07",
                startTime: "14:00",
                endTime: "16:00",
                location: "Phòng B204",
                priority: "high",
                quote: "Buổi seminar AI diễn ra 14:00-16:00 ngày 7/1 tại phòng B204.",
              },
              {
                kind: "deadline",
                title: "Nộp báo cáo Lab 2",
                course: "Nhập môn AI",
                date: "2027-01-08",
                priority: "medium",
                quote: "hạn nộp báo cáo Lab 2 là trước 8/1 nhé.",
              },
            ],
          },
        ],
      }),
    });

    const user = await core.startDemoSession();
    expect(user.isDemo).toBe(true);

    const result = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: noticeText,
      sentAt: "2027-01-05T01:30:00.000Z",
      sender: "TS. Trần Minh",
    });

    expect(result.status).toBe("extracted");
    expect(result.createdItems).toHaveLength(2);
    expect(result.filteredPastCount).toBe(0);
    expect(pushSender.sent).toHaveLength(0); // Quick paste never sends push

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(2);

    const [first, second] = view.draftItems;
    expect(first.title).toBe("Seminar AI");
    expect(first.kind).toBe("event");
    expect(first.date).toBe("2027-01-07");
    expect(first.startTime).toBe("14:00");
    expect(first.endTime).toBe("16:00");
    expect(first.location).toBe("Phòng B204");
    expect(first.citations[0]).toMatchObject({
      source: "teams",
      viaQuickPaste: true,
      sender: "TS. Trần Minh",
      sentAt: "2027-01-05T01:30:00.000Z",
      quote: "Buổi seminar AI diễn ra 14:00-16:00 ngày 7/1 tại phòng B204.",
    });

    expect(second.title).toBe("Nộp báo cáo Lab 2");
    expect(second.kind).toBe("deadline");
    expect(second.date).toBe("2027-01-08");
    expect(second.startTime).toBeUndefined();
    expect(second.citations[0]?.quote).toBe(
      "hạn nộp báo cáo Lab 2 là trước 8/1 nhé."
    );
  });

  it("filters a non-schedule notice storing only id, source, and sentAt with zero content persisted", async () => {
    const privateContent =
      "Thông báo quảng cáo khuyến mãi trà sữa giảm 50% mã BÍMẬT-999123 không liên quan lịch học.";
    const { core, store } = createTestCore({
      aiHandler: ({ notices }) => ({
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: false,
            items: [],
          },
        ],
      }),
    });

    const user = await core.startDemoSession();
    const sentAt = "2027-01-05T01:45:00.000Z";

    const result = await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: privateContent,
      sentAt,
      sender: "Hội quán Sinh viên",
    });

    expect(result.status).toBe("filtered_no_schedule");
    expect(result.createdItems).toHaveLength(0);
    expect(result.message).toMatch(/không có lịch/i);

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(0);
    expect(view.filteredCount).toBe(1);

    const filtered = await store.listFilteredNotices(user.id);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toMatchObject({
      source: "outlook",
      sentAt,
      reason: "no_schedule",
    });
    expect(filtered[0].externalId).toBeTruthy();

    // Privacy invariant: zero content, subject, or sender persisted in filtered notice
    const serialized = JSON.stringify({
      items: await store.listItems(user.id),
      filtered,
    });
    expect(serialized).not.toContain("trà sữa");
    expect(serialized).not.toContain("BÍMẬT-999123");
    expect(serialized).not.toContain("Hội quán Sinh viên");
  });

  it("persists zero notice text outside the verified verbatim citation", async () => {
    const privateGreeting = "Chào em Duy, điểm giữa kỳ môn Mạng của em là 9.5 nhé.";
    const quoteLine = "Buổi bảo vệ đồ án diễn ra 09:00-11:00 ngày 9/1 tại phòng C301.";
    const privateFooter = "Liên hệ SĐT cá nhân 0912-345-678 nếu cần trao đổi riêng.";
    const fullBody = `${privateGreeting}\n${quoteLine}\n${privateFooter}`;

    const { core, store } = createTestCore({
      aiHandler: ({ notices }) => ({
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Bảo vệ đồ án",
                date: "2027-01-09",
                startTime: "09:00",
                endTime: "11:00",
                location: "Phòng C301",
                quote: quoteLine,
              },
            ],
          },
        ],
      }),
    });

    const user = await core.startDemoSession();
    await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: fullBody,
      sentAt: "2027-01-05T02:00:00.000Z",
    });

    const serializedStore = JSON.stringify({
      items: await store.listItems(user.id),
      filtered: await store.listFilteredNotices(user.id),
    });

    expect(serializedStore).toContain(quoteLine);
    expect(serializedStore).not.toContain(privateGreeting);
    expect(serializedStore).not.toContain("9.5");
    expect(serializedStore).not.toContain(privateFooter);
    expect(serializedStore).not.toContain("0912-345-678");
  });

  it("filters out notices mentioning only past events and stores only metadata in filteredNotices", async () => {
    // Clock is 2027-01-05 09:00 Vietnam time
    const { core, store } = createTestCore({
      nowIso: "2027-01-05T02:00:00.000Z",
      aiHandler: ({ notices }) => ({
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Họp lớp đầu năm",
                date: "2027-01-04",
                startTime: "14:00",
                endTime: "16:00",
                quote: "Họp lớp ngày 4/1 lúc 14:00-16:00.",
              },
              {
                kind: "event",
                title: "Điểm danh sáng nay",
                date: "2027-01-05",
                startTime: "07:00",
                endTime: "08:30",
                quote: "Điểm danh lúc 07:00-08:30 sáng 5/1.",
              },
            ],
          },
        ],
      }),
    });

    const user = await core.startDemoSession();
    const result = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Họp lớp ngày 4/1 lúc 14:00-16:00. Điểm danh lúc 07:00-08:30 sáng 5/1. Nội dung riêng tư XYZ.",
      sentAt: "2027-01-03T01:00:00.000Z",
    });

    expect(result.status).toBe("filtered_past_only");
    expect(result.createdItems).toHaveLength(0);
    expect(result.filteredPastCount).toBe(2);
    expect(result.message).toMatch(/đã qua/i);

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems).toHaveLength(0);
    expect(view.filteredCount).toBe(1);

    const filtered = await store.listFilteredNotices(user.id);
    expect(filtered[0]).toMatchObject({
      source: "teams",
      sentAt: "2027-01-03T01:00:00.000Z",
      reason: "past_event",
    });
    expect(JSON.stringify(filtered)).not.toContain("XYZ");
  });

  it("keeps a date-only deadline due today while dropping past events from the same notice", async () => {
    // Clock is 2027-01-05 15:00 Vietnam time
    const { core } = createTestCore({
      nowIso: "2027-01-05T08:00:00.000Z",
      aiHandler: ({ notices }) => ({
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Họp sáng đã qua",
                date: "2027-01-05",
                startTime: "08:00",
                endTime: "10:00",
                quote: "Họp sáng 08:00-10:00 ngày 5/1.",
              },
              {
                kind: "deadline",
                title: "Nộp bài tập hôm nay",
                date: "2027-01-05",
                quote: "Nộp bài tập trong ngày 5/1.",
              },
            ],
          },
        ],
      }),
    });

    const user = await core.startDemoSession();
    const result = await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: "Họp sáng 08:00-10:00 ngày 5/1. Nộp bài tập trong ngày 5/1.",
      sentAt: "2027-01-04T02:00:00.000Z",
    });

    expect(result.status).toBe("extracted");
    expect(result.createdItems).toHaveLength(1);
    expect(result.createdItems[0].title).toBe("Nộp bài tập hôm nay");
    expect(result.filteredPastCount).toBe(1);
  });

  it("drops non-verbatim quotes and flags Cần xem lại", async () => {
    const { core } = createTestCore({
      aiHandler: ({ notices }) => ({
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Họp CLB Robotics",
                date: "2027-01-08",
                startTime: "18:00",
                endTime: "20:00",
                location: "Phòng Lab Robotics",
                quote: "CLB họp lúc 6 giờ tối thứ Sáu ở phòng Lab", // paraphrased, NOT verbatim
              },
            ],
          },
        ],
      }),
    });

    const user = await core.startDemoSession();
    const result = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Nhắc lịch: 18h-20h ngày 8/1 mọi người có mặt ở Phòng Lab Robotics nhé.",
      sentAt: "2027-01-05T02:00:00.000Z",
    });

    expect(result.status).toBe("extracted");
    expect(result.createdItems).toHaveLength(1);
    const item = result.createdItems[0];
    expect(item.citations[0]?.quote).toBeUndefined();
    expect(item.reviewReasons).toContain("quote_unverified");
    expect(item.needsReview).toBe(true);
  });

  it("creates only the nearest upcoming event for a recurring notice and flags Cần xem lại + Lịch lặp", async () => {
    const noticeText =
      "Lịch sinh hoạt CLB Tiếng Anh hàng tuần vào 19:00-20:30 thứ Tư tại phòng A102, bắt đầu từ tuần này.";
    const { core } = createTestCore({
      nowIso: "2027-01-05T02:00:00.000Z", // Tuesday 5/1/2027
      aiHandler: ({ notices }) => ({
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              // Even if AI returns multiple occurrences of the same recurring event, code keeps only nearest upcoming
              {
                kind: "event",
                title: "Sinh hoạt CLB Tiếng Anh",
                date: "2027-01-13",
                startTime: "19:00",
                endTime: "20:30",
                location: "Phòng A102",
                isRecurring: true,
                quote:
                  "Lịch sinh hoạt CLB Tiếng Anh hàng tuần vào 19:00-20:30 thứ Tư tại phòng A102",
              },
              {
                kind: "event",
                title: "Sinh hoạt CLB Tiếng Anh",
                date: "2027-01-06",
                startTime: "19:00",
                endTime: "20:30",
                location: "Phòng A102",
                isRecurring: true,
                quote:
                  "Lịch sinh hoạt CLB Tiếng Anh hàng tuần vào 19:00-20:30 thứ Tư tại phòng A102",
              },
            ],
          },
        ],
      }),
    });

    const user = await core.startDemoSession();
    const result = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: noticeText,
      sentAt: "2027-01-05T01:00:00.000Z",
    });

    expect(result.status).toBe("extracted");
    expect(result.createdItems).toHaveLength(1);
    const item = result.createdItems[0];
    expect(item.date).toBe("2027-01-06");
    expect(item.isRecurring).toBe(true);
    expect(item.reviewReasons).toContain("recurring_next_only");
    expect(item.needsReview).toBe(true);
  });

  it("orders draft schedule with undated items first, followed by earliest urgency ascending", async () => {
    const { core } = createTestCore({
      nowIso: "2027-01-05T02:00:00.000Z", // 09:00 VN on 5/1
      aiHandler: ({ notices }) => ({
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Thi cuối kỳ (10/1 08:00)",
                date: "2027-01-10",
                startTime: "08:00",
                endTime: "10:00",
                quote: "Thi cuối kỳ 10/1",
              },
              {
                kind: "event",
                title: "Họp nhóm chiều mai (6/1 14:00)",
                date: "2027-01-06",
                startTime: "14:00",
                endTime: "15:30",
                quote: "Họp nhóm 6/1 14:00",
              },
              {
                kind: "deadline",
                title: "Nộp tiểu luận tuần sau (Chưa có ngày)",
                quote: "Nộp tiểu luận trong tuần sau",
              },
              {
                kind: "event",
                title: "Học bù sáng mai (6/1 08:00)",
                date: "2027-01-06",
                startTime: "08:00",
                endTime: "10:00",
                quote: "Học bù 6/1 08:00",
              },
              {
                kind: "deadline",
                title: "Đăng ký đề tài (Trước 6/1)",
                date: "2027-01-06",
                quote: "Đăng ký đề tài trước 6/1",
              },
            ],
          },
        ],
      }),
    });

    const user = await core.startDemoSession();
    await core.ingestQuickPaste(user.id, {
      source: "outlook",
      text: "Thi cuối kỳ 10/1. Họp nhóm 6/1 14:00. Nộp tiểu luận trong tuần sau. Học bù 6/1 08:00. Đăng ký đề tài trước 6/1.",
      sentAt: "2027-01-05T01:00:00.000Z",
    });

    const view = await core.getScheduleView(user.id);
    expect(view.draftItems.map((i) => i.title)).toEqual([
      "Nộp tiểu luận tuần sau (Chưa có ngày)",
      "Đăng ký đề tài (Trước 6/1)",
      "Học bù sáng mai (6/1 08:00)",
      "Họp nhóm chiều mai (6/1 14:00)",
      "Thi cuối kỳ (10/1 08:00)",
    ]);
    expect(view.draftItems[0].canApprove).toBe(false);
    expect(view.draftItems[0].missingFields).toEqual(["date"]);
    expect(view.draftItems[1].canApprove).toBe(true);
  });

  it("handles AI runtime error without storing anything so the user can retry", async () => {
    const { core, store } = createTestCore({
      aiHandler: () => {
        throw new Error("Gemini API 503 Unavailable");
      },
    });

    const user = await core.startDemoSession();
    const result = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Lớp học bù ngày mai 14:00-16:00 phòng C101.",
      sentAt: "2027-01-05T02:00:00.000Z",
    });

    expect(result.status).toBe("ai_error");
    expect(result.createdItems).toHaveLength(0);
    expect(result.error).toContain("503");

    expect(await store.listItems(user.id)).toEqual([]);
    expect(await store.listFilteredNotices(user.id)).toEqual([]);
  });

  it("rejects invalid AI schema, impossible calendar dates, and endTime <= startTime without persisting", async () => {
    const invalidPayloads: unknown[] = [
      // Missing results array
      { bad: true },
      // Impossible calendar date (Feb 30)
      (externalId: string) => ({
        results: [
          {
            externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Thi giữa kỳ",
                date: "2027-02-30",
                startTime: "09:00",
                endTime: "11:00",
                quote: "Thi giữa kỳ",
              },
            ],
          },
        ],
      }),
      // endTime <= startTime
      (externalId: string) => ({
        results: [
          {
            externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Seminar",
                date: "2027-01-08",
                startTime: "16:00",
                endTime: "14:00",
                quote: "Seminar",
              },
            ],
          },
        ],
      }),
      // Invalid HH:mm time
      (externalId: string) => ({
        results: [
          {
            externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Seminar",
                date: "2027-01-08",
                startTime: "25:99",
                quote: "Seminar",
              },
            ],
          },
        ],
      }),
    ];

    for (const payload of invalidPayloads) {
      const { core, store } = createTestCore({
        aiHandler: ({ notices }) =>
          (typeof payload === "function"
            ? payload(notices[0].externalId)
            : payload) as never,
      });

      const user = await core.startDemoSession();
      const result = await core.ingestQuickPaste(user.id, {
        source: "outlook",
        text: "Thi giữa kỳ. Seminar.",
        sentAt: "2027-01-05T02:00:00.000Z",
      });

      expect(result.status).toBe("ai_error");
      expect(result.createdItems).toHaveLength(0);
      expect(await store.listItems(user.id)).toEqual([]);
      expect(await store.listFilteredNotices(user.id)).toEqual([]);
    }
  });

  it("enforces per-session AI call limits and isolates demo sessions from each other", async () => {
    const { core, aiReader } = createTestCore({
      demoAiLimit: 2,
      aiHandler: ({ notices }) => ({
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              {
                kind: "deadline",
                title: "Nộp bài",
                date: "2027-01-09",
                quote: "Nộp bài ngày 9/1",
              },
            ],
          },
        ],
      }),
    });

    const userA = await core.startDemoSession();
    const userB = await core.startDemoSession();
    expect(userA.id).not.toBe(userB.id);

    const r1 = await core.ingestQuickPaste(userA.id, {
      source: "teams",
      text: "Nộp bài ngày 9/1",
    });
    expect(r1.status).toBe("extracted");
    expect(r1.remainingDemoAiCalls).toBe(1);

    const r2 = await core.ingestQuickPaste(userA.id, {
      source: "teams",
      text: "Nộp bài ngày 9/1",
    });
    expect(r2.status).toBe("extracted");
    expect(r2.remainingDemoAiCalls).toBe(0);

    // 3rd call for userA is blocked before invoking AI
    const r3 = await core.ingestQuickPaste(userA.id, {
      source: "teams",
      text: "Nộp bài ngày 9/1",
    });
    expect(r3.status).toBe("quota_exceeded");
    expect(r3.remainingDemoAiCalls).toBe(0);
    expect(aiReader.calls).toHaveLength(2);

    // userB still has its own fresh quota and does not see userA's items
    const viewBInitial = await core.getScheduleView(userB.id);
    expect(viewBInitial.draftItems).toHaveLength(0);

    const rB1 = await core.ingestQuickPaste(userB.id, {
      source: "outlook",
      text: "Nộp bài ngày 9/1",
    });
    expect(rB1.status).toBe("extracted");
    expect(rB1.remainingDemoAiCalls).toBe(1);
    expect(aiReader.calls).toHaveLength(3);

    const viewA = await core.getScheduleView(userA.id);
    const viewB = await core.getScheduleView(userB.id);
    expect(viewA.draftItems).toHaveLength(2);
    expect(viewB.draftItems).toHaveLength(1);
  });

  it("always takes source, sender, and sentAt from the notice (defaulting sentAt to clock) and never fabricates missing fields", async () => {
    const { core } = createTestCore({
      nowIso: "2027-01-05T03:15:00.000Z", // 10:15 VN
      aiHandler: ({ notices }) => ({
        results: [
          {
            externalId: notices[0].externalId,
            hasSchedule: true,
            items: [
              {
                kind: "event",
                title: "Họp nhóm đồ án",
                date: "2027-01-06",
                startTime: "15:00",
                quote: "Chiều mai 15:00 họp nhóm đồ án nhé.",
                // Spoofed fields that must be ignored by code
                source: "gmail",
                sender: "Giả mạo",
                sentAt: "2020-01-01T00:00:00.000Z",
              } as never,
            ],
          },
        ],
      }),
    });

    const user = await core.startDemoSession();
    const result = await core.ingestQuickPaste(user.id, {
      source: "teams",
      text: "Chiều mai 15:00 họp nhóm đồ án nhé.",
      sender: "Nguyễn Minh",
    });

    expect(result.status).toBe("extracted");
    const item = result.createdItems[0];
    expect(item.endTime).toBeUndefined();
    expect(item.location).toBeUndefined();
    expect(item.canApprove).toBe(true);
    expect(item.needsReview).toBe(true);
    expect(item.reviewReasons).toContain("missing_end_time");
    expect(item.reviewReasons).toContain("missing_location");
    expect(item.citations[0]).toMatchObject({
      source: "teams",
      sender: "Nguyễn Minh",
      sentAt: "2027-01-05T03:15:00.000Z",
      viaQuickPaste: true,
    });
  });
});
