import type { NextRequest } from "next/server";
import { handleCronSyncRequest } from "@/adapters/cron-auth";
import { getServerCore } from "@/adapters/runtime";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleCronSyncRequest(request, {
    expectedSecret: process.env.CRON_SECRET,
    core: getServerCore(),
  });
}
