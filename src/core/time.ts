const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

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
