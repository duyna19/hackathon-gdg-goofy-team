import type {
  EditScheduleItemPatch,
  ScheduleItemView,
  ScheduleView,
} from "@/core/types";

export type ClientItemActionResult =
  | {
      ok: true;
      item: ScheduleItemView;
      scheduleView: ScheduleView;
    }
  | {
      ok: false;
      error: string;
    };

async function parseItemActionResponse(
  response: Response,
  fallbackError: string
): Promise<ClientItemActionResult> {
  const data = (await response.json().catch(() => null)) as {
    item?: ScheduleItemView;
    scheduleView?: ScheduleView;
    error?: string;
  } | null;

  if (!response.ok || !data?.item || !data?.scheduleView) {
    return {
      ok: false,
      error: data?.error ?? fallbackError,
    };
  }

  return {
    ok: true,
    item: data.item,
    scheduleView: data.scheduleView,
  };
}

export async function approveItemApi(
  itemId: string
): Promise<ClientItemActionResult> {
  try {
    const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/approve`, {
      method: "POST",
    });
    return parseItemActionResponse(res, "Không thể duyệt mục lịch lúc này.");
  } catch {
    return {
      ok: false,
      error: "Lỗi kết nối máy chủ khi duyệt mục lịch.",
    };
  }
}

export async function editItemApi(
  itemId: string,
  patch: EditScheduleItemPatch
): Promise<ClientItemActionResult> {
  try {
    const res = await fetch(`/api/items/${encodeURIComponent(itemId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    return parseItemActionResponse(res, "Không thể lưu thay đổi lúc này.");
  } catch {
    return {
      ok: false,
      error: "Lỗi kết nối máy chủ khi lưu chỉnh sửa.",
    };
  }
}

export async function dismissItemApi(
  itemId: string
): Promise<ClientItemActionResult> {
  try {
    const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/dismiss`, {
      method: "POST",
    });
    return parseItemActionResponse(res, "Không thể bỏ qua mục lịch lúc này.");
  } catch {
    return {
      ok: false,
      error: "Lỗi kết nối máy chủ khi bỏ qua mục lịch.",
    };
  }
}

export async function removeOfficialItemApi(
  itemId: string
): Promise<ClientItemActionResult> {
  try {
    const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/remove`, {
      method: "POST",
    });
    return parseItemActionResponse(
      res,
      "Không thể gỡ mục lịch khỏi Lịch chính thức lúc này."
    );
  } catch {
    return {
      ok: false,
      error: "Lỗi kết nối máy chủ khi gỡ mục lịch.",
    };
  }
}

export async function restoreItemApi(
  itemId: string
): Promise<ClientItemActionResult> {
  try {
    const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/restore`, {
      method: "POST",
    });
    return parseItemActionResponse(res, "Không thể khôi phục mục lịch lúc này.");
  } catch {
    return {
      ok: false,
      error: "Lỗi kết nối máy chủ khi khôi phục mục lịch.",
    };
  }
}

export type ClientSplitCitationResult =
  | {
      ok: true;
      originalItem: ScheduleItemView;
      newItem: ScheduleItemView;
      newItemId: string;
      scheduleView: ScheduleView;
    }
  | {
      ok: false;
      error: string;
    };

export async function splitCitationApi(
  itemId: string,
  citationId: string
): Promise<ClientSplitCitationResult> {
  try {
    const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/split`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ citationId }),
    });

    const data = (await res.json().catch(() => null)) as {
      originalItem?: ScheduleItemView;
      newItem?: ScheduleItemView;
      newItemId?: string;
      scheduleView?: ScheduleView;
      error?: string;
    } | null;

    if (
      !res.ok ||
      !data?.originalItem ||
      !data?.newItem ||
      !data?.newItemId ||
      !data?.scheduleView
    ) {
      return {
        ok: false,
        error: data?.error ?? "Không thể tách trích dẫn lúc này.",
      };
    }

    return {
      ok: true,
      originalItem: data.originalItem,
      newItem: data.newItem,
      newItemId: data.newItemId,
      scheduleView: data.scheduleView,
    };
  } catch {
    return {
      ok: false,
      error: "Lỗi kết nối máy chủ khi tách trích dẫn.",
    };
  }
}

export async function markItemSeenApi(
  itemId: string
): Promise<ClientItemActionResult> {
  try {
    const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/seen`, {
      method: "POST",
    });
    return parseItemActionResponse(
      res,
      "Không thể cập nhật trạng thái đã xem lúc này."
    );
  } catch {
    return {
      ok: false,
      error: "Lỗi kết nối máy chủ khi cập nhật trạng thái đã xem.",
    };
  }
}
