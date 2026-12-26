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

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string; item?: string | string[] }>;
}) {
  const [{ auth_error: authError, item }, session] = await Promise.all([
    searchParams,
    getServerSession(),
  ]);

  if (!session) {
    return <LandingView authError={authError} />;
  }

  const core = getServerCore();
  const [health, scheduleView, sampleLoaded] = await Promise.all([
    core.checkHealth(),
    core.getScheduleView(session.userId),
    session.isDemo ? core.isSampleDataLoaded(session.userId) : true,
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
      connections={scheduleView.connections}
      isDemo={session.isDemo}
      health={health}
      initialItemId={typeof item === "string" ? item : undefined}
      sampleLoaded={sampleLoaded}
    />
  );
}
