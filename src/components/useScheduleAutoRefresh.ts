"use client";

import { useEffect, useRef } from "react";
import type { ScheduleView } from "@/core/types";

const DEFAULT_POLL_INTERVAL_MS = 15_000;
const FOCUS_THROTTLE_MS = 3_000;

export interface UseScheduleAutoRefreshOptions {
  enabled: boolean;
  intervalMs?: number;
  onScheduleUpdated: (nextView: ScheduleView) => void;
}

/**
 * Periodically polls GET /api/schedule while the page is visible so items arriving
 * from background sync appear live without reloading the page or resetting in-progress edits.
 */
export function useScheduleAutoRefresh({
  enabled,
  intervalMs = DEFAULT_POLL_INTERVAL_MS,
  onScheduleUpdated,
}: UseScheduleAutoRefreshOptions): void {
  const onScheduleUpdatedRef = useRef(onScheduleUpdated);
  useEffect(() => {
    onScheduleUpdatedRef.current = onScheduleUpdated;
  });

  useEffect(() => {
    if (!enabled) return;

    let stopped = false;
    let inFlight = false;
    let lastFetchedAt = 0;
    let activeController: AbortController | null = null;

    async function refresh(force: boolean) {
      if (stopped || inFlight) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      const now = Date.now();
      if (!force && now - lastFetchedAt < FOCUS_THROTTLE_MS) {
        return;
      }

      inFlight = true;
      const controller = new AbortController();
      activeController = controller;

      try {
        const res = await fetch("/api/schedule", {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });

        if (stopped) return;

        if (res.status === 401) {
          stopped = true;
          return;
        }

        if (!res.ok) return;

        const data = (await res.json().catch(() => null)) as {
          scheduleView?: ScheduleView;
        } | null;

        if (!stopped && data?.scheduleView) {
          lastFetchedAt = Date.now();
          onScheduleUpdatedRef.current(data.scheduleView);
        }
      } catch {
        // Ignore transient network/abort errors so background polling never interrupts the user.
      } finally {
        if (activeController === controller) {
          activeController = null;
        }
        inFlight = false;
      }
    }

    const timerId = window.setInterval(() => {
      void refresh(true);
    }, intervalMs);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void refresh(false);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);

    return () => {
      stopped = true;
      window.clearInterval(timerId);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      activeController?.abort();
    };
  }, [enabled, intervalMs]);
}
