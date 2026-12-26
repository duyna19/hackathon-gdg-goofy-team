import {
  formatVietnamDayMonth,
  getVietnamDateString,
  getVietnamWeekRangeFromDateString,
  getVietnamWeekdayNameFromDateString,
  shiftVietnamDateString,
} from "./time";
import type { AiExtractedItem, RawNotice, SourcePlatform } from "./types";

/**
 * Dữ liệu mẫu: 12 thông báo giả lập kèm đáp án, dùng chung cho Xem thử, demo và
 * phép đo AI. Không có tên, email hay nội dung của người thật.
 * Mọi ngày tính theo \`anchor\`, nên mở hôm nào cũng đúng kịch bản.
 */

/** Đáp án cho một việc trong một thông báo. Các việc cùng \`itemKey\` là một mục lịch. */
export interface SampleExpectedItem extends AiExtractedItem {
  itemKey: string;
  quote: string;
}

export interface SampleNotice {
  notice: RawNotice;
  /** Rỗng nghĩa là thông báo phải bị lọc. */
  expected: SampleExpectedItem[];
}

export interface SampleOfficialItem {
  itemKey: string;
  notice: RawNotice;
  extracted: AiExtractedItem;
}

export interface SampleDataset {
  officialItems: SampleOfficialItem[];
  notices: SampleNotice[];
}

const FRIDAY_INDEX = 4; // Monday-based index inside a week

export function buildSampleDataset(anchor: Date): SampleDataset {
  const today = getVietnamDateString(anchor);
  const day = (offset: number) => shiftVietnamDateString(today, offset);
  const dm = (date: string) => formatVietnamDayMonth(date);
  const weekday = (date: string) =>
    getVietnamWeekdayNameFromDateString(date).toLowerCase();
  const at = (date: string, time: string) =>
    new Date(`${date}T${time}:00+07:00`).toISOString();
  const startOfToday = new Date(`${today}T00:00:00+07:00`).getTime();
  // Sent today, but never later than the moment the session starts.
  const earlierToday = (minutesAgo: number) =>
    new Date(
      Math.max(startOfToday, anchor.getTime() - minutesAgo * 60_000)
    ).toISOString();

  const makeNotice = (
    source: SourcePlatform,
    externalId: string,
    sender: string,
    sentAt: string,
    subject: string | undefined,
    text: string
  ): RawNotice => ({
    source,
    externalId,
    viaQuickPaste: source !== "gmail",
    sender,
    sentAt,
    ...(subject ? { subject } : {}),
    text,
  });

  const tomorrow = day(1);
  const volunteerDeadline = day(2);
  const recurringDate = day(2);
  const clubDate = day(3);
  const makeupDate = day(4);
  const labReportDate = day(5);
  const examDate = day(6);
  const nextWeekFriday = getVietnamWeekRangeFromDateString(
    shiftVietnamDateString(day(-2), 7)
  ).days[FRIDAY_INDEX];

  const networkQuote = `Buổi học Mạng máy tính ngày ${dm(tomorrow)}, 7h30 đến 9h30, phòng D301.`;
  const teamQuote = `Họp nhóm đồ án Công nghệ phần mềm ngày ${dm(tomorrow)}, từ 14h30 đến 16h00 tại phòng tự học T2.`;
  const seminarQuote = `Seminar Trí tuệ nhân tạo diễn ra ngày ${dm(makeupDate)}, 9h00 đến 11h00 tại hội trường A2.`;

  const officialItems: SampleOfficialItem[] = [
    {
      itemKey: "mang-may-tinh",
      notice: makeNotice(
        "gmail",
        "sample-da-duyet-1",
        "Giảng viên Mạng máy tính (giả lập)",
        at(day(-6), "09:00"),
        undefined,
        networkQuote
      ),
      extracted: {
        kind: "event",
        title: "Học Mạng máy tính",
        course: "Mạng máy tính",
        date: tomorrow,
        startTime: "07:30",
        endTime: "09:30",
        location: "Phòng D301",
        priority: "medium",
        quote: networkQuote,
      },
    },
    {
      itemKey: "hop-nhom-do-an",
      notice: makeNotice(
        "teams",
        "sample-da-duyet-2",
        "Nhóm đồ án 5 (giả lập)",
        at(day(-5), "20:00"),
        undefined,
        teamQuote
      ),
      extracted: {
        kind: "event",
        title: "Họp nhóm đồ án Công nghệ phần mềm",
        course: "Công nghệ phần mềm",
        date: tomorrow,
        startTime: "14:30",
        endTime: "16:00",
        location: "Phòng tự học T2",
        priority: "medium",
        quote: teamQuote,
      },
    },
    {
      itemKey: "seminar-ai",
      notice: makeNotice(
        "gmail",
        "sample-da-duyet-3",
        "Khoa Công nghệ thông tin (giả lập)",
        at(day(-4), "10:00"),
        undefined,
        seminarQuote
      ),
      extracted: {
        kind: "event",
        title: "Seminar Trí tuệ nhân tạo",
        date: makeupDate,
        startTime: "09:00",
        endTime: "11:00",
        location: "Hội trường A2",
        priority: "low",
        quote: seminarQuote,
      },
    },
  ];

  const assignmentQuote =
    "Bài tập lớn môn Cấu trúc dữ liệu nộp trên hệ thống trước 23h59 thứ Sáu tuần sau.";
  const labQuote = `Các bạn nộp báo cáo thực hành Cơ sở dữ liệu trước ngày ${dm(labReportDate)}.`;
  const slideQuote =
    "Mỗi nhóm nộp slide thuyết trình môn Kỹ năng mềm trong tuần sau nhé.";
  const makeupQuote = `Lớp Giải tích 2 học bù vào ${weekday(makeupDate)}, ngày ${dm(makeupDate)}, từ 13h00 đến 15h00 tại phòng B204.`;
  const makeupTeamsQuote = `Nhắc cả lớp: ngày ${dm(makeupDate)} học bù Giải tích 2 lúc 13h00 ở phòng B204.`;
  const clubQuote = `Câu lạc bộ Tình nguyện họp chuẩn bị chiến dịch từ 18h00 đến 19h30 ngày ${dm(clubDate)} tại phòng A101.`;
  const volunteerQuote = `Hạn đăng ký tình nguyện viên là 17h00 ngày ${dm(volunteerDeadline)}.`;
  const englishQuote = `Lớp Tiếng Anh giao tiếp học vào 18h00 đến 20h00 ${weekday(recurringDate)} hằng tuần tại phòng C302.`;
  const examQuote = `Buổi thi giữa kỳ Vật lý đại cương bắt đầu lúc 8h00 ngày ${dm(examDate)}.`;
  const cancelQuote = `Seminar Trí tuệ nhân tạo ngày ${dm(makeupDate)} bị hủy do diễn giả bận công tác.`;
  const moveQuote = `Buổi học Mạng máy tính ngày ${dm(tomorrow)} dời từ 7h30 sang 14h00 đến 16h00 cùng ngày.`;

  const notices: SampleNotice[] = [
    {
      notice: makeNotice(
        "gmail",
        "sample-01",
        "Giảng viên Cấu trúc dữ liệu (giả lập)",
        at(day(-2), "08:15"),
        "Bài tập lớn Cấu trúc dữ liệu",
        `Chào các em,\n${assignmentQuote} Bài nộp trễ sẽ không được chấm.`
      ),
      expected: [
        {
          itemKey: "bai-tap-lon",
          kind: "deadline",
          title: "Nộp bài tập lớn Cấu trúc dữ liệu",
          course: "Cấu trúc dữ liệu",
          date: nextWeekFriday,
          startTime: "23:59",
          priority: "high",
          quote: assignmentQuote,
        },
      ],
    },
    {
      notice: makeNotice(
        "gmail",
        "sample-02",
        "Thư viện trường (giả lập)",
        at(day(-2), "10:00"),
        "Tài liệu số mới",
        "Thư viện vừa bổ sung nhiều giáo trình điện tử. Sinh viên có thể đọc trực tuyến bằng tài khoản sẵn có, không cần đăng ký thêm."
      ),
      expected: [],
    },
    {
      notice: makeNotice(
        "gmail",
        "sample-03",
        "Phòng Công tác sinh viên (giả lập)",
        at(day(-2), "17:30"),
        "Cảm ơn sinh viên tham gia ngày hội",
        `Cảm ơn các bạn đã tham gia Ngày hội việc làm ngày ${dm(day(-3))}. Hình ảnh của chương trình đã được đăng trên trang của trường.`
      ),
      expected: [],
    },
    {
      notice: makeNotice(
        "gmail",
        "sample-04",
        "Trợ giảng Cơ sở dữ liệu (giả lập)",
        at(day(-1), "08:00"),
        "Báo cáo thực hành",
        `${labQuote} Nộp file PDF theo mẫu đã gửi.`
      ),
      expected: [
        {
          itemKey: "bao-cao-csdl",
          kind: "deadline",
          title: "Nộp báo cáo thực hành Cơ sở dữ liệu",
          course: "Cơ sở dữ liệu",
          date: labReportDate,
          priority: "medium",
          quote: labQuote,
        },
      ],
    },
    {
      notice: makeNotice(
        "teams",
        "sample-05",
        "Lớp Kỹ năng mềm (giả lập)",
        at(day(-1), "09:20"),
        undefined,
        `${slideQuote} Slide tối đa 10 trang.`
      ),
      expected: [
        {
          itemKey: "slide-ky-nang-mem",
          kind: "deadline",
          title: "Nộp slide thuyết trình Kỹ năng mềm",
          course: "Kỹ năng mềm",
          priority: "medium",
          quote: slideQuote,
        },
      ],
    },
    {
      notice: makeNotice(
        "gmail",
        "sample-06",
        "Giảng viên Giải tích 2 (giả lập)",
        at(day(-1), "10:45"),
        "Lịch học bù",
        `Thông báo: ${makeupQuote} Các em mang theo đề cương chương 3.`
      ),
      expected: [
        {
          itemKey: "hoc-bu-giai-tich",
          kind: "event",
          title: "Học bù Giải tích 2",
          course: "Giải tích 2",
          date: makeupDate,
          startTime: "13:00",
          endTime: "15:00",
          location: "Phòng B204",
          priority: "medium",
          quote: makeupQuote,
        },
      ],
    },
    {
      notice: makeNotice(
        "teams",
        "sample-07",
        "Lớp Giải tích 2 (giả lập)",
        at(day(-1), "12:10"),
        undefined,
        makeupTeamsQuote
      ),
      expected: [
        {
          itemKey: "hoc-bu-giai-tich",
          kind: "event",
          title: "Học bù Giải tích 2",
          course: "Giải tích 2",
          date: makeupDate,
          startTime: "13:00",
          location: "Phòng B204",
          priority: "medium",
          quote: makeupTeamsQuote,
        },
      ],
    },
    {
      notice: makeNotice(
        "outlook",
        "sample-08",
        "Câu lạc bộ Tình nguyện (giả lập)",
        at(day(-1), "14:00"),
        undefined,
        `${clubQuote} ${volunteerQuote}`
      ),
      expected: [
        {
          itemKey: "hop-clb",
          kind: "event",
          title: "Họp chuẩn bị chiến dịch CLB Tình nguyện",
          date: clubDate,
          startTime: "18:00",
          endTime: "19:30",
          location: "Phòng A101",
          priority: "low",
          quote: clubQuote,
        },
        {
          itemKey: "dang-ky-tinh-nguyen",
          kind: "deadline",
          title: "Đăng ký tình nguyện viên",
          date: volunteerDeadline,
          startTime: "17:00",
          priority: "medium",
          quote: volunteerQuote,
        },
      ],
    },
    {
      notice: makeNotice(
        "outlook",
        "sample-09",
        "Trung tâm Ngoại ngữ (giả lập)",
        at(day(-1), "16:00"),
        undefined,
        `${englishQuote} Học viên đến trước 10 phút.`
      ),
      expected: [
        {
          itemKey: "tieng-anh",
          kind: "event",
          title: "Học Tiếng Anh giao tiếp",
          course: "Tiếng Anh giao tiếp",
          date: recurringDate,
          startTime: "18:00",
          endTime: "20:00",
          location: "Phòng C302",
          priority: "medium",
          isRecurring: true,
          quote: englishQuote,
        },
      ],
    },
    {
      notice: makeNotice(
        "gmail",
        "sample-10",
        "Phòng Khảo thí (giả lập)",
        at(day(-1), "17:00"),
        "Lịch thi giữa kỳ",
        `${examQuote} Phòng thi sẽ được thông báo sau.`
      ),
      expected: [
        {
          itemKey: "thi-vat-ly",
          kind: "event",
          title: "Thi giữa kỳ Vật lý đại cương",
          course: "Vật lý đại cương",
          date: examDate,
          startTime: "08:00",
          priority: "high",
          quote: examQuote,
        },
      ],
    },
    {
      notice: makeNotice(
        "gmail",
        "sample-11",
        "Khoa Công nghệ thông tin (giả lập)",
        earlierToday(20),
        "Thông báo về seminar",
        `${cancelQuote} Ban tổ chức xin lỗi vì sự bất tiện này.`
      ),
      expected: [
        {
          itemKey: "seminar-ai",
          kind: "event",
          title: "Seminar Trí tuệ nhân tạo",
          isCancelled: true,
          priority: "high",
          quote: cancelQuote,
        },
      ],
    },
    {
      notice: makeNotice(
        "gmail",
        "sample-12",
        "Giảng viên Mạng máy tính (giả lập)",
        earlierToday(10),
        "Đổi giờ học",
        `${moveQuote} Phòng học giữ nguyên.`
      ),
      expected: [
        {
          itemKey: "mang-may-tinh",
          kind: "event",
          title: "Học Mạng máy tính",
          course: "Mạng máy tính",
          startTime: "14:00",
          endTime: "16:00",
          priority: "high",
          quote: moveQuote,
        },
      ],
    },
  ];

  return { officialItems, notices };
}
