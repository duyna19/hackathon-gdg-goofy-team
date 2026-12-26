import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { UniFlowCore } from "@/core/engine";

const BEARER_PREFIX = "Bearer ";

/**
 * Verifies `Authorization: Bearer <CRON_SECRET>` using constant-time comparison.
 * Fails closed (returns false) whenever expectedSecret is unset or blank.
 */
export function verifyCronAuthorization(
  authorizationHeader: string | null,
  expectedSecret: string | undefined
): boolean {
  const secret = expectedSecret?.trim();
  if (!secret || !expectedSecret || secret.length === 0) {
    return false;
  }

  if (!authorizationHeader || !authorizationHeader.startsWith(BEARER_PREFIX)) {
    return false;
  }

  const provided = authorizationHeader.slice(BEARER_PREFIX.length);
  if (provided.length === 0) {
    return false;
  }

  const providedDigest = createHash("sha256").update(provided, "utf8").digest();
  const expectedDigest = createHash("sha256")
    .update(expectedSecret, "utf8")
    .digest();

  return timingSafeEqual(providedDigest, expectedDigest);
}

export async function handleCronSyncRequest(
  request: NextRequest,
  deps: {
    expectedSecret: string | undefined;
    core: UniFlowCore;
  }
): Promise<NextResponse> {
  const authHeader = request.headers.get("authorization");
  if (!verifyCronAuthorization(authHeader, deps.expectedSecret)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Không có quyền gọi đồng bộ nền.",
      },
      { status: 401 }
    );
  }

  try {
    const summary = await deps.core.syncAllConnections();
    return NextResponse.json(
      {
        ok: true,
        summary,
      },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
