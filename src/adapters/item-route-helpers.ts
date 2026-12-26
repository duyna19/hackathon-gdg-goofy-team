import { NextResponse } from "next/server";
import type { ItemActionErrorCode, ItemActionResult } from "@/core/types";
import type { UniFlowCore } from "@/core/engine";

const ERROR_STATUS_MAP: Record<ItemActionErrorCode, number> = {
  not_found: 404,
  invalid_state: 409,
  not_approvable: 422,
  validation_error: 400,
};

export async function respondWithItemAction(
  core: UniFlowCore,
  userId: string,
  result: ItemActionResult
): Promise<NextResponse> {
  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        code: result.code,
        ...(result.missingFields ? { missingFields: result.missingFields } : {}),
      },
      { status: ERROR_STATUS_MAP[result.code] }
    );
  }

  const scheduleView = await core.getScheduleView(userId);
  return NextResponse.json({
    item: result.item,
    scheduleView,
  });
}

export function unauthorizedItemResponse(): NextResponse {
  return NextResponse.json(
    {
      error:
        "Chưa có phiên làm việc. Vui lòng kết nối hoặc bấm Xem thử ở màn đầu.",
    },
    { status: 401 }
  );
}
