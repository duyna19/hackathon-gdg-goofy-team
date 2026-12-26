"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LoadSampleDataResult, ScheduleView } from "@/core/types";

export interface SampleDataBannerProps {
  initiallyLoaded: boolean;
  onScheduleUpdated: (nextView: ScheduleView) => void;
}

type LoadState =
  | { phase: "loading" }
  | { phase: "loaded" }
  | { phase: "error"; message: string; canRetry: boolean };

async function requestSampleData(): Promise<{
  state: LoadState;
  scheduleView?: ScheduleView;
}> {
  try {
    const res = await fetch("/api/session/demo/sample", { method: "POST" });
    const data = (await res.json().catch(() => null)) as {
      result?: LoadSampleDataResult;
      scheduleView?: ScheduleView;
      error?: string;
    } | null;
    if (res.ok) {
      return { state: { phase: "loaded" }, scheduleView: data?.scheduleView };
    }
    return {
      state: {
        phase: "error",
        message:
          data?.result?.message ??
          data?.error ??
          "Chưa nạp được dữ liệu mẫu. Bạn có thể thử lại.",
        canRetry: data?.result?.status !== "quota_exceeded",
      },
      scheduleView: data?.scheduleView,
    };
  } catch {
    return {
      state: {
        phase: "error",
        message: "Lỗi kết nối máy chủ khi nạp dữ liệu mẫu.",
        canRetry: true,
      },
    };
  }
}

/** Loads the sample notices once per Xem thử session and reports progress and failures. */
export function SampleDataBanner({
  initiallyLoaded,
  onScheduleUpdated,
}: SampleDataBannerProps) {
  const [state, setState] = useState<LoadState>(
    initiallyLoaded ? { phase: "loaded" } : { phase: "loading" }
  );
  const [restarting, setRestarting] = useState(false);
  const startedRef = useRef(false);
  const onScheduleUpdatedRef = useRef(onScheduleUpdated);
  useEffect(() => {
    onScheduleUpdatedRef.current = onScheduleUpdated;
  });

  const load = useCallback(async () => {
    const { state: nextState, scheduleView } = await requestSampleData();
    if (scheduleView) onScheduleUpdatedRef.current(scheduleView);
    setState(nextState);
  }, []);

  useEffect(() => {
    if (initiallyLoaded || startedRef.current) return;
    startedRef.current = true;
    void load();
  }, [initiallyLoaded, load]);

  async function handleRestart() {
    if (restarting) return;
    setRestarting(true);
    const res = await fetch("/api/session/demo", { method: "POST" }).catch(
      () => null
    );
    if (res?.ok) {
      window.location.reload();
      return;
    }
    setRestarting(false);
    setState({
      phase: "error",
      message: "Chưa mở được phiên Xem thử mới.",
      canRetry: false,
    });
  }

  const isError = state.phase === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs md:px-6 ${
        isError
          ? "border-(--do)/30 bg-(--do-nhat) text-(--do)"
          : "border-(--ke) bg-(--da) text-(--chu)"
      }`}
    >
      <p className="min-w-0 flex-1 leading-relaxed">
        {state.phase === "loading"
          ? "AI đang đọc 12 thông báo mẫu, có thể mất tới một phút…"
          : isError
            ? state.message
            : "Bạn đang Xem thử với thông báo giả lập. Duyệt, sửa, bỏ qua và Dán nhanh đều dùng được."}
      </p>
      <div className="flex shrink-0 items-center gap-3 font-semibold">
        {isError && state.canRetry ? (
          <button
            type="button"
            onClick={() => {
              setState({ phase: "loading" });
              void load();
            }}
            className="underline underline-offset-2 hover:opacity-80"
          >
            Thử lại
          </button>
        ) : null}
        {state.phase !== "loading" ? (
          <button
            type="button"
            disabled={restarting}
            onClick={() => void handleRestart()}
            className="underline underline-offset-2 hover:opacity-80 disabled:opacity-50"
          >
            {restarting ? "Đang mở…" : "Bắt đầu lại"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
