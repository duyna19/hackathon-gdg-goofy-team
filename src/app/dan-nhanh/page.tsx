import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";
import { LandingView } from "@/components/LandingView";
import { QuickPasteWorkspace } from "@/components/QuickPasteWorkspace";
import { formatVietnamDateTimeLocal } from "@/core/time";

export const dynamic = "force-dynamic";

export default async function QuickPastePage() {
  const session = await getServerSession();
  if (!session) {
    return <LandingView redirectTo="/dan-nhanh" />;
  }

  const core = getServerCore();
  const scheduleView = await core.getScheduleView(session.userId);
  const now = new Date(scheduleView.serverNowIso);

  return (
    <QuickPasteWorkspace
      initialDraftItems={scheduleView.draftItems}
      initialIgnoredItems={scheduleView.ignoredItems}
      initialVietnamDateTimeLocal={formatVietnamDateTimeLocal(now)}
      isDemo={session.isDemo}
      demoAiLimit={session.demoAiLimit}
      initialRemainingDemoAiCalls={session.remainingDemoAiCalls}
    />
  );
}
