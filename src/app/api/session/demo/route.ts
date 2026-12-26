import { NextResponse } from "next/server";
import { getDemoAiLimit, getServerCore } from "@/adapters/runtime";
import { setSessionCookie } from "@/adapters/session";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const core = getServerCore();
    const user = await core.startDemoSession();
    await setSessionCookie(user);
    const demoAiLimit = getDemoAiLimit();

    return NextResponse.json(
      {
        userId: user.id,
        isDemo: user.isDemo,
        demoAiCalls: user.demoAiCalls,
        demoAiLimit,
        remainingDemoAiCalls: demoAiLimit,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Không thể tạo phiên xem thử: ${message}` },
      { status: 500 }
    );
  }
}
