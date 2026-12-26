import { NextResponse } from "next/server";
import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Chưa có phiên làm việc. Vui lòng bấm Xem thử ở màn đầu." },
      { status: 401 }
    );
  }

  const core = getServerCore();
  const scheduleView = await core.getScheduleView(session.userId);

  return NextResponse.json({
    scheduleView,
    session,
  });
}
