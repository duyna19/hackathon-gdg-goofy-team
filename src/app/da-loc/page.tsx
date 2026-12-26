import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";
import { FilteredNoticesWorkspace } from "@/components/FilteredNoticesWorkspace";
import { LandingView } from "@/components/LandingView";

export const dynamic = "force-dynamic";

export default async function FilteredNoticesPage() {
  const session = await getServerSession();
  if (!session) {
    return <LandingView redirectTo="/da-loc" />;
  }

  const core = getServerCore();
  const filteredView = await core.getFilteredNoticesView(session.userId);

  return (
    <FilteredNoticesWorkspace
      initialFilteredView={filteredView}
      isDemo={session.isDemo}
    />
  );
}
