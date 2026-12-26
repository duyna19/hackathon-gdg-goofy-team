import { NextResponse } from "next/server";
import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";

export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      {
        status: "error",
        error: "Chưa có phiên làm việc. Vui lòng kết nối Gmail ở màn đầu.",
      },
      { status: 401 }
    );
  }

  if (session.isDemo) {
    return NextResponse.json(
      {
        status: "error",
        error:
          "Phiên Xem thử chưa kết nối Gmail. Hãy kết nối Gmail để dùng Đồng bộ ngay.",
      },
      { status: 400 }
    );
  }

  const core = getServerCore();
  const syncResult = await core.syncConnection(session.userId, "gmail");
  const scheduleView = await core.getScheduleView(session.userId);
  const gmailConn = scheduleView.connections.find((c) => c.source === "gmail");

  const status =
    syncResult.status === "synced"
      ? "done"
      : syncResult.status === "skipped_locked"
        ? "running"
        : "error";

  const httpStatus =
    syncResult.status === "synced" || syncResult.status === "skipped_locked"
      ? 200
      : syncResult.status === "not_found"
        ? 404
        : 502;

  return NextResponse.json(
    {
      status,
      counts: {
        fetched: syncResult.fetchedCount,
        created: syncResult.createdItemIds.length,
        filtered: syncResult.filteredCount,
      },
      lastSyncedAt: syncResult.lastSyncedAt ?? gmailConn?.lastSyncedAt,
      connectionStatus: gmailConn?.status,
      error:
        syncResult.status === "not_found"
          ? "Chưa có kết nối Gmail đang hoạt động."
          : syncResult.error,
      syncResult,
      scheduleView,
    },
    { status: httpStatus }
  );
}
