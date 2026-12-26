import { NextResponse } from "next/server";
import { getServerCore } from "@/adapters/runtime";

export const dynamic = "force-dynamic";

export async function GET() {
  const core = getServerCore();
  const health = await core.checkHealth();
  return NextResponse.json(health, { status: health.ok ? 200 : 503 });
}
