"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatVietnamTimestamp } from "@/core/time";
import type { PublicConnectionSummary, ScheduleView } from "@/core/types";

export interface SyncBarProps {
  connection?: PublicConnectionSummary;
  onScheduleUpdated?: (nextView: ScheduleView) => void;
}

type SyncUiState =
  | { phase: "idle" }
  | { phase: "running" }
  | { phase: "done"; summary: string }
  | { phase: "error"; message: string };

interface SyncApiResponse {
  status?: "running" | "done" | "error";
  lastSyncedAt?: string;
  connectionStatus?: "active" | "expired" | "disconnected";
  counts?: {
    fetched: number;
    created: number;
    filtered: number;
  };
  error?: string;
  scheduleView?: ScheduleView;
}

export function SyncBar({ connection, onScheduleUpdated }: SyncBarProps) {
  const router = useRouter();
  const [syncState, setSyncState] = useState<SyncUiState>({ phase: "idle" });
  const [manualLastSyncedAt, setManualLastSyncedAt] = useState<
    string | undefined
  >(undefined);
  const [manualConnStatus, setManualConnStatus] = useState<
    PublicConnectionSummary["status"] | undefined
  >(undefined);

  if (!connection) {
    return (
      <a
        href="/api/auth/gmail/start"
        className="hidden items-center rounded-full border border-(--muc) px-3.5 py-1.5 text-xs font-semibold text-(--muc) transition-colors hover:bg-(--muc-nhat) sm:inline-flex"
      >
        Kết nối Gmail
      </a>
    );
  }

  const effectiveStatus = onScheduleUpdated
    ? connection.status
    : (manualConnStatus ?? connection.status);
  const isExpired = effectiveStatus === "expired";
  const effectiveLastSynced =
    manualLastSyncedAt && connection.lastSyncedAt
      ? manualLastSyncedAt > connection.lastSyncedAt
        ? manualLastSyncedAt
        : connection.lastSyncedAt
      : connection.lastSyncedAt ?? manualLastSyncedAt;

  async function handleSyncNow() {
    if (syncState.phase === "running") return;
    setSyncState({ phase: "running" });

    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data = (await res.json().catch(() => null)) as
        | SyncApiResponse
        | null;

      if (data?.lastSyncedAt) {
        setManualLastSyncedAt(data.lastSyncedAt);
      }
      if (data?.connectionStatus) {
        setManualConnStatus(data.connectionStatus);
      }
      if (data?.scheduleView && onScheduleUpdated) {
        onScheduleUpdated(data.scheduleView);
      }

      if (!res.ok || data?.status === "error") {
        setSyncState({
          phase: "error",
          message:
            data?.error ?? "Đồng bộ thất bại. Vui lòng thử lại sau ít phút.",
        });
        router.refresh();
        return;
      }

      if (data?.status === "running") {
        setSyncState({
          phase: "done",
          summary: "Một lượt đồng bộ khác đang chạy.",
        });
        return;
      }

      const created = data?.counts?.created ?? 0;
      const summary =
        created > 0
          ? `Đã xong (+${created} mục mới)`
          : "Đã xong, không có thông báo mới";
      setSyncState({ phase: "done", summary });
      router.refresh();
    } catch {
      setSyncState({
        phase: "error",
        message: "Lỗi kết nối máy chủ khi đồng bộ.",
      });
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <div className="hidden flex-col items-end text-right md:flex">
        <span className="text-xs text-(--chi)">
          {effectiveLastSynced
            ? `Đồng bộ lúc ${formatVietnamTimestamp(effectiveLastSynced)}`
            : "Chưa đồng bộ lần nào"}
        </span>
        {syncState.phase === "done" ? (
          <span role="status" className="text-[11px] font-semibold text-(--muc)">
            {syncState.summary}
          </span>
        ) : syncState.phase === "error" ? (
          <span
            role="alert"
            className="max-w-xs truncate text-[11px] font-semibold text-(--do)"
            title={syncState.message}
          >
            {syncState.message}
          </span>
        ) : connection.lastSyncError ? (
          <span
            className="max-w-xs truncate text-[11px] font-medium text-(--do)"
            title={connection.lastSyncError}
          >
            Lỗi lượt trước: {connection.lastSyncError}
          </span>
        ) : null}
      </div>

      {isExpired ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-full border border-(--do)/40 bg-(--do-nhat) py-1 pl-3 pr-1.5 text-xs font-semibold text-(--do)"
        >
          <span className="hidden sm:inline">Kết nối Gmail hết hạn</span>
          <a
            href="/api/auth/gmail/start"
            className="inline-flex items-center rounded-full bg-(--do) px-3 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90"
          >
            Kết nối lại
          </a>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleSyncNow}
          disabled={syncState.phase === "running"}
          aria-busy={syncState.phase === "running"}
          title={
            syncState.phase === "error"
              ? syncState.message
              : effectiveLastSynced
                ? `Đồng bộ lúc ${formatVietnamTimestamp(effectiveLastSynced)}`
                : "Đồng bộ ngay"
          }
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 sm:px-4 sm:py-2 sm:text-sm ${
            syncState.phase === "error"
              ? "border-(--do) bg-(--do-nhat) text-(--do)"
              : "border-(--muc) bg-(--giay) text-(--muc) hover:bg-(--muc-nhat)"
          }`}
        >
          {syncState.phase === "running"
            ? "Đang đồng bộ..."
            : syncState.phase === "error"
              ? "Lỗi đồng bộ · Thử lại"
              : "Đồng bộ ngay"}
        </button>
      )}
    </div>
  );
}
