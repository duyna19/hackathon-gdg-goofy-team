"use client";

import Link from "next/link";
import { useState } from "react";
import type { HealthStatus, WeekSummary } from "@/core/types";
import { AppShell } from "./AppShell";

const DAY_LABELS_FULL = [
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
  "Chủ nhật",
] as const;

const DAY_LABELS_SHORT = ["Hai", "Ba", "Tư", "Năm", "Sáu", "Bảy", "CN"] as const;

const HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18] as const;
const HOUR_HEIGHT_PX = 56;

export interface CalendarShellProps {
  vietnamDate: string;
  vietnamTime: string;
  weekDays: string[];
  weekLabel: string;
  weekSummary: WeekSummary;
  draftCount: number;
  health: HealthStatus;
}

function getDayNumber(dateStr: string): string {
  const parts = dateStr.split("-");
  return parts[2] ? String(Number(parts[2])) : dateStr;
}

function formatDayFullLabel(dateStr: string, dayIdx: number): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const label = DAY_LABELS_FULL[dayIdx] ?? "";
  return `${label}, ${day}/${month}/${year}`;
}

function getCurrentTimeOffsetPx(vietnamTime: string): number | null {
  const [hStr, mStr] = vietnamTime.split(":");
  const hour = Number(hStr);
  const minute = Number(mStr);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return null;
  const startHour = HOURS[0];
  const endHour = HOURS[HOURS.length - 1] + 1;
  if (hour < startHour || hour >= endHour) return null;
  return (hour - startHour + minute / 60) * HOUR_HEIGHT_PX;
}

function StorageStatusPill({ health }: { health: HealthStatus }) {
  if (!health.ok) {
    return (
      <span
        title={health.error ?? "Không thể kết nối kho dữ liệu"}
        className="hidden items-center gap-1.5 rounded-full bg-(--do-nhat) px-3 py-1 text-xs font-medium text-(--do) sm:inline-flex"
      >
        <span className="h-2 w-2 rounded-full bg-(--do)" />
        Lỗi kho dữ liệu
      </span>
    );
  }

  const label =
    health.storageMode === "supabase"
      ? `Supabase${health.schemaVersion ? ` · v${health.schemaVersion}` : ""}`
      : `Bộ nhớ tạm${health.schemaVersion ? ` · v${health.schemaVersion}` : ""}`;

  return (
    <span
      title={`Kiểm tra máy chủ lúc ${health.checkedAt}`}
      className="hidden items-center gap-1.5 rounded-full border border-(--ke) bg-(--ban) px-3 py-1 text-xs font-medium text-(--chi) sm:inline-flex"
    >
      <span className="h-2 w-2 rounded-full bg-(--muc)" />
      {label}
    </span>
  );
}

export function CalendarShell({
  vietnamDate,
  vietnamTime,
  weekDays,
  weekLabel,
  weekSummary,
  draftCount,
  health,
}: CalendarShellProps) {
  const todayIdx = Math.max(0, weekDays.indexOf(vietnamDate));
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(todayIdx);
  const [mobileDraftOpen, setMobileDraftOpen] = useState(false);

  const selectedDate = weekDays[selectedDayIdx] ?? vietnamDate;
  const nowOffsetPx = getCurrentTimeOffsetPx(vietnamTime);
  const totalInWeek =
    weekSummary.pastCount +
    weekSummary.officialCount +
    weekSummary.pendingCount +
    weekSummary.cancelledCount;

  const headerRight = (
    <>
      <StorageStatusPill health={health} />
      <Link
        href="/dan-nhanh"
        className="inline-flex items-center gap-1.5 rounded-full bg-(--muc) px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90"
      >
        <span aria-hidden="true">+</span>
        <span>Dán nhanh</span>
      </Link>
    </>
  );

  return (
    <AppShell title="Lịch" headerRight={headerRight}>
      {/* Center Calendar Canvas */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-(--giay)">
        {/* Sub-header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 md:px-6">
          <div className="min-w-0">
            <h2 className="hidden text-2xl font-bold tracking-tight text-(--chu) md:block">
              {weekLabel}
            </h2>
            <h2 className="truncate text-lg font-bold tracking-tight text-(--chu) md:hidden">
              {formatDayFullLabel(selectedDate, selectedDayIdx)}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileDraftOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-(--vien-nhap) bg-(--nhap) px-3.5 py-1.5 text-sm font-semibold text-(--chu) xl:hidden"
            >
              <span>Chờ duyệt</span>
              <span>{draftCount}</span>
            </button>
          </div>
        </div>

        {/* Weekly Ratio Bar */}
        <div className="px-4 py-3 md:px-6">
          <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-(--chi)">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--qua)" />
              Đã qua <strong className="text-(--chu)">{weekSummary.pastCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--muc)" />
              Chính thức{" "}
              <strong className="text-(--chu)">{weekSummary.officialCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--nhap)" />
              Chờ duyệt{" "}
              <strong className="text-(--chu)">{weekSummary.pendingCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--ke)" />
              Đã hủy{" "}
              <strong className="text-(--chu)">{weekSummary.cancelledCount}</strong>
            </span>
          </div>

          <div className="flex h-2 w-full overflow-hidden rounded-full bg-(--ban)">
            {totalInWeek > 0 ? (
              <>
                {weekSummary.pastCount > 0 ? (
                  <div
                    className="bg-(--qua)"
                    style={{ flexGrow: weekSummary.pastCount }}
                  />
                ) : null}
                {weekSummary.officialCount > 0 ? (
                  <div
                    className="bg-(--muc)"
                    style={{ flexGrow: weekSummary.officialCount }}
                  />
                ) : null}
                {weekSummary.pendingCount > 0 ? (
                  <div
                    className="bg-(--nhap)"
                    style={{ flexGrow: weekSummary.pendingCount }}
                  />
                ) : null}
                {weekSummary.cancelledCount > 0 ? (
                  <div
                    className="bg-(--ke)"
                    style={{ flexGrow: weekSummary.cancelledCount }}
                  />
                ) : null}
              </>
            ) : null}
          </div>
        </div>

        {/* Desktop 7-day header strip */}
        <div className="hidden grid-cols-[3.75rem_repeat(7,minmax(0,1fr))] border-y border-(--ke) bg-(--dai) md:grid">
          <div className="border-r border-(--ke)" />
          {weekDays.map((dayStr, idx) => {
            const isToday = dayStr === vietnamDate;
            return (
              <div
                key={dayStr}
                className={`flex flex-col items-center justify-center border-r border-(--ke) py-2 last:border-r-0 ${
                  isToday
                    ? "font-bold text-(--muc) shadow-[inset_0_-4px_var(--muc)]"
                    : "text-(--chu)"
                }`}
              >
                <span className="text-[11px] font-medium text-(--chi)">
                  {DAY_LABELS_FULL[idx]}
                </span>
                <span className="text-lg font-bold">{getDayNumber(dayStr)}</span>
              </div>
            );
          })}
        </div>

        {/* Mobile 7-day selector strip */}
        <div className="grid grid-cols-7 border-y border-(--ke) bg-(--dai) md:hidden">
          {weekDays.map((dayStr, idx) => {
            const isSelected = idx === selectedDayIdx;
            const isToday = dayStr === vietnamDate;
            return (
              <button
                key={dayStr}
                type="button"
                onClick={() => setSelectedDayIdx(idx)}
                className={`flex flex-col items-center justify-center py-2 text-center transition-colors ${
                  isSelected
                    ? "bg-(--giay) font-bold text-(--muc) shadow-[inset_0_-3px_var(--muc)]"
                    : isToday
                      ? "font-semibold text-(--muc)"
                      : "text-(--chu)"
                }`}
              >
                <span className="text-[11px] text-(--chi)">
                  {DAY_LABELS_SHORT[idx]}
                </span>
                <span className="text-base font-bold">
                  {getDayNumber(dayStr)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Deadline strip */}
        <div className="grid grid-cols-[3.75rem_minmax(0,1fr)] border-b border-(--ke) bg-(--giay) md:grid-cols-[3.75rem_repeat(7,minmax(0,1fr))]">
          <div className="flex items-center justify-center border-r border-(--ke) bg-(--dai) px-1 py-2 text-[11px] font-medium text-(--chi)">
            Deadline
          </div>
          <div className="col-span-1 flex items-center px-3 py-2 text-xs text-(--chi) md:col-span-7">
            Chưa có deadline trong tuần này.
          </div>
        </div>

        {/* Scrollable Hour Grid */}
        <div className="relative min-h-0 flex-1 overflow-y-auto">
          {/* Desktop 7-column time grid */}
          <div className="relative hidden grid-cols-[3.75rem_repeat(7,minmax(0,1fr))] md:grid">
            <div className="border-r border-(--ke) bg-(--dai)">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  style={{ height: `${HOUR_HEIGHT_PX}px` }}
                  className="flex items-start justify-end border-b border-(--ke) pr-2 pt-1 text-xs font-medium text-(--chi)"
                >
                  {String(hour).padStart(2, "0")}:00
                </div>
              ))}
            </div>

            {weekDays.map((dayStr) => (
              <div
                key={dayStr}
                className="relative border-r border-(--ke) last:border-r-0"
              >
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    style={{ height: `${HOUR_HEIGHT_PX}px` }}
                    className="border-b border-(--ke)"
                  />
                ))}
                {dayStr === vietnamDate && nowOffsetPx !== null ? (
                  <div
                    aria-label={`Giờ hiện tại ${vietnamTime}`}
                    style={{ top: `${nowOffsetPx}px` }}
                    className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                  >
                    <span className="-ml-1.5 h-3 w-3 rounded-full bg-(--do)" />
                    <span className="h-[2px] flex-1 bg-(--do)" />
                  </div>
                ) : null}
              </div>
            ))}
          </div>

          {/* Mobile 1-column time grid */}
          <div className="relative grid grid-cols-[3.75rem_minmax(0,1fr)] md:hidden">
            <div className="border-r border-(--ke) bg-(--dai)">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  style={{ height: `${HOUR_HEIGHT_PX}px` }}
                  className="flex items-start justify-end border-b border-(--ke) pr-2 pt-1 text-xs font-medium text-(--chi)"
                >
                  {String(hour).padStart(2, "0")}:00
                </div>
              ))}
            </div>
            <div className="relative">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  style={{ height: `${HOUR_HEIGHT_PX}px` }}
                  className="border-b border-(--ke)"
                />
              ))}
              {selectedDate === vietnamDate && nowOffsetPx !== null ? (
                <div
                  aria-label={`Giờ hiện tại ${vietnamTime}`}
                  style={{ top: `${nowOffsetPx}px` }}
                  className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                >
                  <span className="-ml-1.5 h-3 w-3 rounded-full bg-(--do)" />
                  <span className="h-[2px] flex-1 bg-(--do)" />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </main>

      {/* Right Sidebar — Lịch nháp (Cream #F5F2E9) */}
      <aside
        aria-label="Lịch nháp"
        className={`${
          mobileDraftOpen
            ? "fixed inset-0 z-40 flex md:left-auto md:w-[23rem] md:shadow-xl"
            : "hidden"
        } flex-col overflow-y-auto border-l border-(--ke) bg-(--ban) px-4 py-4 xl:static xl:flex xl:w-[22.5rem] xl:shrink-0 xl:shadow-none`}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-(--chu)">Lịch nháp</h2>
            <span className="rounded-full bg-(--muc-nhat) px-2 py-0.5 text-xs font-semibold text-(--muc)">
              {draftCount}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMobileDraftOpen(false)}
            className="rounded-full border border-(--ke) bg-(--giay) px-3 py-1 text-xs font-medium text-(--chu) xl:hidden"
          >
            ← Về lịch
          </button>
        </div>

        {/* Dashed Be draft card preview / empty state */}
        <div className="rounded-lg border-[1.5px] border-dashed border-(--vien-nhap) bg-(--nhap)/35 p-4">
          <p className="text-sm font-semibold text-(--chu)">
            Chưa có mục lịch chờ duyệt
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-(--chi)">
            Mọi sự kiện và deadline trích xuất từ thông báo sẽ xuất hiện ở đây
            kèm trích dẫn nguyên văn để bạn duyệt trước khi vào lịch chính thức.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/dan-nhanh"
              className="inline-flex items-center justify-center rounded-full bg-(--muc) px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Mở Dán nhanh
            </Link>
            <Link
              href="/nguon"
              className="inline-flex items-center justify-center rounded-full border border-(--muc) bg-(--giay) px-3.5 py-1.5 text-xs font-semibold text-(--muc)"
            >
              Xem Nguồn
            </Link>
          </div>
        </div>

        {/* Server-side storage readout for mobile/sidebar visibility */}
        <div className="mt-4 rounded-lg border border-(--ke) bg-(--giay) p-3.5 text-xs text-(--chi)">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-(--chu)">Kho dữ liệu máy chủ</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                health.ok
                  ? "bg-(--muc-nhat) text-(--muc)"
                  : "bg-(--do-nhat) text-(--do)"
              }`}
            >
              {health.ok ? "Sẵn sàng" : "Lỗi"}
            </span>
          </div>
          <p className="mt-1.5">
            Chế độ:{" "}
            <strong className="text-(--chu)">
              {health.storageMode === "supabase"
                ? "Supabase (máy chủ)"
                : "Bộ nhớ tạm cục bộ"}
            </strong>
            {health.schemaVersion ? ` · Schema ${health.schemaVersion}` : ""}
          </p>
          {health.error ? (
            <p className="mt-1 text-(--do)">{health.error}</p>
          ) : null}
        </div>
      </aside>
    </AppShell>
  );
}
