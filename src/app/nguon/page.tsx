import { getServerCore, getVapidPublicKey } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";
import { LandingView } from "@/components/LandingView";
import { SourcesWorkspace } from "@/components/SourcesWorkspace";

export const dynamic = "force-dynamic";

export default async function SourcesPage() {
  const session = await getServerSession();
  if (!session) {
    return <LandingView redirectTo="/nguon" />;
  }

  const core = getServerCore();
  const [health, sourcesView] = await Promise.all([
    core.checkHealth(),
    core.getSourcesView(session.userId),
  ]);

  return (
    <SourcesWorkspace
      initialSourcesView={sourcesView}
      isDemo={session.isDemo}
      health={health}
      vapidPublicKey={getVapidPublicKey()}
    />
  );
}
