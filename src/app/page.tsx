import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";
import { CalendarShell } from "@/components/CalendarShell";
import { LandingView } from "@/components/LandingView";
import {
  formatVietnamWeekLabel,
  getVietnamTimeString,
  getVietnamWeekRange,
} from "@/core/time";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getServerSession();
  if (!session) {
    return <LandingView />;
  }

  const core = getServerCore();
  const [health, scheduleView] = await Promise.all([
    core.checkHealth(),
    core.getScheduleView(session.userId),
  ]);

  const now = new Date(scheduleView.serverNowIso);
  const { weekStart, weekEnd, days } = getVietnamWeekRange(now);

  return (
    <CalendarShell
      serverNowIso={scheduleView.serverNowIso}
      vietnamDate={scheduleView.vietnamDate}
      vietnamTime={getVietnamTimeString(now)}
      weekDays={days}
      weekLabel={formatVietnamWeekLabel(weekStart, weekEnd)}
      weekSummary={scheduleView.weekSummary}
      draftItems={scheduleView.draftItems}
      officialItems={scheduleView.officialItems}
      ignoredItems={scheduleView.ignoredItems}
      isDemo={session.isDemo}
      health={health}
    />
  );
}
