const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

const VIETNAM_WEEKDAYS = [
  "Chủ nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
] as const;

const VIETNAM_SHORT_WEEKDAYS = [
  "CN",
  "T2",
  "T3",
  "T4",
  "T5",
  "T6",
  "T7",
] as const;

function toVietnamShiftedDate(date: Date): Date {
  return new Date(date.getTime() + VIETNAM_OFFSET_MS);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Returns YYYY-MM-DD in Asia/Ho_Chi_Minh (UTC+7). */
export function getVietnamDateString(date: Date): string {
  const vn = toVietnamShiftedDate(date);
  return `${vn.getUTCFullYear()}-${pad2(vn.getUTCMonth() + 1)}-${pad2(vn.getUTCDate())}`;
}

/** Returns HH:mm in Asia/Ho_Chi_Minh (UTC+7). */
export function getVietnamTimeString(date: Date): string {
  const vn = toVietnamShiftedDate(date);
  return `${pad2(vn.getUTCHours())}:${pad2(vn.getUTCMinutes())}`;
}

/** Returns Vietnamese weekday name in Asia/Ho_Chi_Minh (UTC+7). */
export function getVietnamWeekdayName(date: Date): string {
  const vn = toVietnamShiftedDate(date);
  return VIETNAM_WEEKDAYS[vn.getUTCDay()] ?? "Thứ Hai";
}

/** Returns YYYY-MM-DDTHH:mm in Asia/Ho_Chi_Minh for <input type="datetime-local">. */
export function formatVietnamDateTimeLocal(date: Date): string {
  return `${getVietnamDateString(date)}T${getVietnamTimeString(date)}`;
}

/** Format an ISO-8601 timestamp as "HH:mm, D/M/YYYY" in Vietnam time. */
export function formatVietnamTimestamp(isoStr: string): string {
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  const datePart = formatVietnamDayMonth(getVietnamDateString(date), true);
  return `${getVietnamTimeString(date)}, ${datePart}`;
}

/** Returns Monday–Sunday YYYY-MM-DD bounds containing `date` in Vietnam time. */
export function getVietnamWeekRange(date: Date): {
  weekStart: string;
  weekEnd: string;
  days: string[];
} {
  const vn = toVietnamShiftedDate(date);
  const dayOfWeek = vn.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const mondayUtc = Date.UTC(
    vn.getUTCFullYear(),
    vn.getUTCMonth(),
    vn.getUTCDate() + diffToMonday
  );

  const days: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(mondayUtc + i * 24 * 60 * 60 * 1000);
    days.push(
      `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
    );
  }

  return {
    weekStart: days[0],
    weekEnd: days[6],
    days,
  };
}

function parseDateParts(dateStr: string): [number, number, number] | null {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3) return null;
  const [y, m, d] = parts;
  if (!y || !m || !d) return null;
  return [y, m, d];
}

/** Shifts a YYYY-MM-DD calendar date by `deltaDays` days. */
export function shiftVietnamDateString(
  dateStr: string,
  deltaDays: number
): string {
  const parts = parseDateParts(dateStr);
  if (!parts) return dateStr;
  const [y, m, d] = parts;
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

/** Returns Monday–Sunday YYYY-MM-DD bounds containing a YYYY-MM-DD date string. */
export function getVietnamWeekRangeFromDateString(dateStr: string): {
  weekStart: string;
  weekEnd: string;
  days: string[];
} {
  const parts = parseDateParts(dateStr);
  if (!parts) {
    return getVietnamWeekRange(new Date());
  }
  const [y, m, d] = parts;
  const anchorUtc = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = anchorUtc.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mondayUtc = Date.UTC(y, m - 1, d + diffToMonday);

  const days: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const cur = new Date(mondayUtc + i * 24 * 60 * 60 * 1000);
    days.push(
      `${cur.getUTCFullYear()}-${pad2(cur.getUTCMonth() + 1)}-${pad2(cur.getUTCDate())}`
    );
  }
  return {
    weekStart: days[0],
    weekEnd: days[6],
    days,
  };
}

/** Returns Vietnamese full weekday name for a YYYY-MM-DD date string. */
export function getVietnamWeekdayNameFromDateString(dateStr: string): string {
  const parts = parseDateParts(dateStr);
  if (!parts) return "Thứ Hai";
  const [y, m, d] = parts;
  const dayIdx = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return VIETNAM_WEEKDAYS[dayIdx] ?? "Thứ Hai";
}

/** Returns Vietnamese short weekday label ("T2".."CN") for a YYYY-MM-DD date string. */
export function getVietnamShortWeekdayFromDateString(dateStr: string): string {
  const parts = parseDateParts(dateStr);
  if (!parts) return "T2";
  const [y, m, d] = parts;
  const dayIdx = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return VIETNAM_SHORT_WEEKDAYS[dayIdx] ?? "T2";
}

/** Parses HH:mm to minutes since midnight (0..1439). */
export function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/** Format YYYY-MM-DD as D/M or D/M/YYYY. */
export function formatVietnamDayMonth(
  dateStr: string,
  includeYear = false
): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  return includeYear ? `${day}/${month}/${year}` : `${day}/${month}`;
}

/** Format Monday–Sunday range as "4/1 – 10/1/2027". */
export function formatVietnamWeekLabel(
  weekStart: string,
  weekEnd: string
): string {
  return `${formatVietnamDayMonth(weekStart)} – ${formatVietnamDayMonth(weekEnd, true)}`;
}

/** Compare whether a schedule item is already in the past relative to Vietnam time `now`. */
export function isSchedulePast(
  input: {
    kind: "event" | "deadline";
    date?: string;
    startTime?: string;
    endTime?: string;
  },
  now: Date
): boolean {
  if (!input.date) return false;
  const todayVn = getVietnamDateString(now);
  if (input.date < todayVn) return true;
  if (input.date > todayVn) return false;

  const nowTimeVn = getVietnamTimeString(now);
  if (input.kind === "deadline") {
    // Spec: date-only deadline is only past once the day finishes.
    if (!input.startTime) return false;
    return input.startTime < nowTimeVn;
  }

  const endOrStart = input.endTime ?? input.startTime;
  if (!endOrStart) return false;
  return endOrStart < nowTimeVn;
}
