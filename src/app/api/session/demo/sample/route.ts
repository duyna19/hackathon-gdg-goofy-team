import { NextResponse } from "next/server";
import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";

export const dynamic = "force-dynamic";
// One AI call reads the whole sample set, which can take a while on the free tier.
export const maxDuration = 60;

export async function POST() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Phiên Xem thử không còn. Hãy tải lại trang để bắt đầu lại." },
      { status: 401 }
    );
  }

  const core = getServerCore();
  const result = await core.loadSampleData(session.userId);
  const scheduleView = await core.getScheduleView(session.userId);
  const status =
    result.status === "quota_exceeded"
      ? 429
      : result.status === "ai_error"
        ? 502
        : result.status === "not_demo"
          ? 403
          : 200;
  return NextResponse.json({ result, scheduleView }, { status });
}
