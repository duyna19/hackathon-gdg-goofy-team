import { NextResponse } from "next/server";
import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";

export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      {
        ok: false,
        error: "Chưa có phiên làm việc. Vui lòng kết nối Gmail ở màn đầu.",
      },
      { status: 401 }
    );
  }

  const core = getServerCore();
  const result = await core.disconnectSource(session.userId, "gmail");
  const sourcesView = await core.getSourcesView(session.userId);

  return NextResponse.json(
    {
      ok: result.ok,
      result,
      sourcesView,
      ...(result.error ? { error: result.error } : {}),
    },
    { status: result.ok ? 200 : 502 }
  );
}
