import { NextRequest, NextResponse } from "next/server";
import {
  respondWithItemAction,
  unauthorizedItemResponse,
} from "@/adapters/item-route-helpers";
import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return unauthorizedItemResponse();
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json(
      { error: "Thiếu mã mục lịch." },
      { status: 400 }
    );
  }

  const core = getServerCore();
  const result = await core.removeOfficialItem(session.userId, id);
  return respondWithItemAction(core, session.userId, result);
}
