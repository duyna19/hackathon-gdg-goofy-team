import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";

export const dynamic = "force-dynamic";

const quickPasteBodySchema = z.object({
  source: z.enum(["teams", "outlook"]),
  text: z
    .string()
    .trim()
    .min(1, "Vui lòng dán nội dung thông báo.")
    .max(20_000, "Nội dung thông báo quá dài (tối đa 20.000 ký tự)."),
  sentAt: z.string().trim().optional(),
  sender: z.string().trim().max(200).optional(),
});

export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      {
        error:
          "Chưa có phiên làm việc. Vui lòng bấm Xem thử ở màn đầu trước khi dán thông báo.",
      },
      { status: 401 }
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

  const parsed = quickPasteBodySchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      { error: firstIssue?.message ?? "Dữ liệu đầu vào không hợp lệ." },
      { status: 400 }
    );
  }

  const core = getServerCore();
  const result = await core.ingestQuickPaste(session.userId, parsed.data);
  const [scheduleView, updatedSession] = await Promise.all([
    core.getScheduleView(session.userId),
    getServerSession(),
  ]);

  const httpStatus =
    result.status === "quota_exceeded"
      ? 429
      : result.status === "ai_error"
        ? 502
        : 200;

  return NextResponse.json(
    {
      result,
      scheduleView,
      session: updatedSession ?? session,
    },
    { status: httpStatus }
  );
}
