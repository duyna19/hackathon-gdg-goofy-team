import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getServerCore, getVapidPublicKey } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";
import { isAllowedPushEndpoint } from "@/adapters/web-push-sender";

export const dynamic = "force-dynamic";

const subscribeSchema = z.object({
  endpoint: z
    .string()
    .max(2_000)
    .refine(isAllowedPushEndpoint, "Trình duyệt này dùng dịch vụ push chưa được hỗ trợ."),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});

const unsubscribeSchema = z.object({ endpoint: z.string().min(1).max(2_000) });

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return errorResponse("Chưa có phiên làm việc.", 401);
  if (!getVapidPublicKey()) {
    return errorResponse("Máy chủ chưa cấu hình push.", 503);
  }

  const parsed = subscribeSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return errorResponse(
      parsed.error.issues[0]?.message ?? "Dữ liệu đăng ký push không hợp lệ.",
      400
    );
  }

  const result = await getServerCore().registerPushSubscription(
    session.userId,
    { endpoint: parsed.data.endpoint, ...parsed.data.keys }
  );
  if (!result.ok) {
    return errorResponse(result.error, result.code === "not_found" ? 404 : 403);
  }
  return NextResponse.json({ deviceCount: result.deviceCount });
}

export async function DELETE(request: NextRequest) {
  const session = await getServerSession();
  if (!session) return errorResponse("Chưa có phiên làm việc.", 401);

  const parsed = unsubscribeSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) return errorResponse("Thiếu thiết bị cần tắt push.", 400);

  const result = await getServerCore().unregisterPushSubscription(
    session.userId,
    parsed.data.endpoint
  );
  return NextResponse.json({ deviceCount: result.ok ? result.deviceCount : 0 });
}
