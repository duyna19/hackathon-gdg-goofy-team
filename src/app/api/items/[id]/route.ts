import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  respondWithItemAction,
  unauthorizedItemResponse,
} from "@/adapters/item-route-helpers";
import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";

export const dynamic = "force-dynamic";

const editItemBodySchema = z.object({
  title: z.string().max(300).optional(),
  course: z.string().max(200).nullable().optional(),
  kind: z.enum(["event", "deadline"]).optional(),
  date: z.string().max(20).nullable().optional(),
  startTime: z.string().max(10).nullable().optional(),
  endTime: z.string().max(10).nullable().optional(),
  location: z.string().max(300).nullable().optional(),
  priority: z.enum(["high", "medium", "low"]).optional(),
});

export async function PATCH(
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

  const parsed = editItemBodySchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      { error: firstIssue?.message ?? "Dữ liệu chỉnh sửa không hợp lệ." },
      { status: 400 }
    );
  }

  const core = getServerCore();
  const result = await core.editItem(session.userId, id, parsed.data);
  return respondWithItemAction(core, session.userId, result);
}
