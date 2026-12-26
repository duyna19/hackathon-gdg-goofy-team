import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { unauthorizedItemResponse } from "@/adapters/item-route-helpers";
import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";
import type { ItemActionErrorCode } from "@/core/types";

export const dynamic = "force-dynamic";

const splitBodySchema = z.object({
  citationId: z.string().trim().min(1, "Thiếu mã trích dẫn cần tách."),
});

const ERROR_STATUS_MAP: Record<ItemActionErrorCode, number> = {
  not_found: 404,
  invalid_state: 409,
  not_approvable: 422,
  validation_error: 400,
};

export async function POST(
  request: NextRequest,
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu gửi lên không đúng định dạng JSON." },
      { status: 400 }
    );
  }

  const parsed = splitBodySchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      { error: firstIssue?.message ?? "Thiếu mã trích dẫn cần tách." },
      { status: 400 }
    );
  }

  const core = getServerCore();
  const result = await core.splitCitation(
    session.userId,
    id,
    parsed.data.citationId
  );

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        code: result.code,
      },
      { status: ERROR_STATUS_MAP[result.code] }
    );
  }

  const scheduleView = await core.getScheduleView(session.userId);
  return NextResponse.json({
    originalItem: result.originalItem,
    newItem: result.newItem,
    newItemId: result.newItem.id,
    scheduleView,
  });
}
