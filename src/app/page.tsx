import { getServerCore } from "@/adapters/runtime";
import { CalendarShell } from "@/components/CalendarShell";
import {
  formatVietnamWeekLabel,
  getVietnamTimeString,
  getVietnamWeekRange,
} from "@/core/time";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const core = getServerCore();
  const [health, scheduleView] = await Promise.all([
    core.checkHealth(),
    core.getScheduleView("preview"),
  ]);

  const now = new Date(scheduleView.serverNowIso);
  const { weekStart, weekEnd, days } = getVietnamWeekRange(now);

  return (
    <CalendarShell
      vietnamDate={scheduleView.vietnamDate}
      vietnamTime={getVietnamTimeString(now)}
      weekDays={days}
      weekLabel={formatVietnamWeekLabel(weekStart, weekEnd)}
      weekSummary={scheduleView.weekSummary}
      draftCount={scheduleView.draftItems.length}
      health={health}
    />
  );
}
