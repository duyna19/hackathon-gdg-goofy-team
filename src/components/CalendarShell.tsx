"use client";

import Link from "next/link";
import { useState } from "react";
import type {
  HealthStatus,
  PriorityLevel,
  PublicConnectionSummary,
  ScheduleItemView,
  ScheduleView,
  SourcePlatform,
  WeekSummary,
} from "@/core/types";
import { AppShell } from "./AppShell";
import { DraftSidebar } from "./DraftSidebar";
import { SyncBar } from "./SyncBar";

const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  high: "Ưu tiên cao",
  medium: "Ưu tiên vừa",
  low: "Ưu tiên thấp",
};

function formatSourceLabel(
  source: SourcePlatform,
  viaQuickPaste: boolean
): string {
  const base =
    source === "teams" ? "Teams" : source === "outlook" ? "Outlook" : "Gmail";
  return viaQuickPaste ? `${base} (dán nhanh)` : base;
}

export interface CalendarShellProps {
  vietnamDate: string;
  vietnamTime: string;
  weekDays: string[];
  weekLabel: string;
  weekSummary: WeekSummary;
  draftItems: ScheduleItemView[];
  officialItems: ScheduleItemView[];
  ignoredItems: ScheduleItemView[];
  connections?: PublicConnectionSummary[];
  isDemo: boolean;
  health: HealthStatus;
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
  weekLabel,
  weekSummary: initialWeekSummary,
  draftItems: initialDraftItems,
  officialItems: initialOfficialItems,
  ignoredItems: initialIgnoredItems,
  connections: initialConnections = [],
  isDemo,
  health,
}: CalendarShellProps) {
  const [draftItems, setDraftItems] =
    useState<ScheduleItemView[]>(initialDraftItems);
  const [officialItems, setOfficialItems] =
    useState<ScheduleItemView[]>(initialOfficialItems);
  const [ignoredItems, setIgnoredItems] =
    useState<ScheduleItemView[]>(initialIgnoredItems);
  const [weekSummary, setWeekSummary] =
    useState<WeekSummary>(initialWeekSummary);
  const [connections, setConnections] =
    useState<PublicConnectionSummary[]>(initialConnections);
  const [mobileDraftOpen, setMobileDraftOpen] = useState(false);

  const gmailConnection = connections.find((c) => c.source === "gmail");

  function handleScheduleUpdated(nextView: ScheduleView) {
    setDraftItems(nextView.draftItems);
    setOfficialItems(nextView.officialItems);
    setIgnoredItems(nextView.ignoredItems);
    setWeekSummary(nextView.weekSummary);
    setConnections(nextView.connections);
  }
  const draftCount = draftItems.length;
  const totalInWeek =
    weekSummary.pastCount +
    weekSummary.officialCount +
    weekSummary.pendingCount +
    weekSummary.cancelledCount;

  const headerRight = (
    <>
      <StorageStatusPill health={health} />
      <SyncBar
        connection={gmailConnection}
        onScheduleUpdated={handleScheduleUpdated}
      />
      <Link
        href="/dan-nhanh"
        className="inline-flex items-center gap-1.5 rounded-full bg-(--muc) px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90"
      >
        <span aria-hidden="true">+</span>
        <span>Dán nhanh</span>
      </Link>
    </>
  );

  const expiredBanner =
    gmailConnection?.status === "expired" ? (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-(--do)/30 bg-(--do-nhat) px-4 py-2.5 text-xs text-(--do) md:px-6"
      >
        <p className="min-w-0 flex-1 leading-relaxed">
          <strong className="font-bold">Kết nối Gmail đã hết hạn</strong> (
          {gmailConnection.accountEmail}) — lịch đã có vẫn được giữ nguyên,
          nhưng app đang tạm ngừng đọc thông báo mới.
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href="/api/auth/gmail/start"
            className="rounded-full bg-(--do) px-3.5 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90"
          >
            Kết nối lại
          </a>
          <Link
            href="/nguon"
            className="rounded-full border border-(--do)/40 bg-(--giay) px-3 py-1 text-xs font-semibold text-(--do) hover:bg-(--ban)"
          >
            Nguồn
          </Link>
        </div>
      </div>
    ) : null;

  return (
    <AppShell
      title="Lịch"
      isDemo={isDemo}
      headerRight={headerRight}
      topBanner={expiredBanner}
    >
      {/* Center Region — Official Schedule List (will be replaced by Week/Day Grid in Ticket #9) */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-(--giay)">
        {/* Sub-header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 md:px-6">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold tracking-tight text-(--chu) md:text-2xl">
              {weekLabel}
            </h2>
            <p className="mt-0.5 text-xs text-(--chi)">
              Hôm nay: {vietnamDate.split("-").reverse().join("/")} · {vietnamTime} (giờ Việt Nam)
            </p>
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
        <div className="border-b border-(--ke) px-4 py-3 md:px-6">
          <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-(--chi)">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--qua)" />
              Đã qua{" "}
              <strong className="text-(--chu)">{weekSummary.pastCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--muc)" />
              Chính thức{" "}
              <strong className="text-(--chu)">
                {weekSummary.officialCount}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--nhap)" />
              Chờ duyệt{" "}
              <strong className="text-(--chu)">
                {weekSummary.pendingCount}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--ke)" />
              Đã hủy{" "}
              <strong className="text-(--chu)">
                {weekSummary.cancelledCount}
              </strong>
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

        {/* Simple Official Schedule List */}
        <section
          aria-label="Lịch chính thức"
          className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6"
        >
          <div className="mx-auto max-w-3xl">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-(--chu)">
                  Lịch chính thức
                </h3>
                <span className="rounded-full bg-(--muc) px-2.5 py-0.5 text-xs font-semibold text-white">
                  {officialItems.length}
                </span>
              </div>
              <span className="text-xs text-(--chi)">
                Chỉ hiển thị các mục lịch đã được bạn duyệt
              </span>
            </div>

            {officialItems.length === 0 ? (
              <div className="rounded-xl border border-(--ke) bg-(--ban)/55 p-6 text-center">
                <p className="text-sm font-semibold text-(--chu)">
                  Chưa có mục lịch chính thức nào
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-(--chi)">
                  Hãy kiểm tra và duyệt các mục chờ duyệt ở cột Lịch nháp bên
                  phải, hoặc dùng Dán nhanh để thêm thông báo từ Teams hay
                  Outlook.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {draftCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setMobileDraftOpen(true)}
                      className="inline-flex items-center rounded-full border border-dashed border-(--vien-nhap) bg-(--nhap) px-4 py-2 text-xs font-semibold text-(--chu) xl:hidden"
                    >
                      Mở Lịch nháp ({draftCount})
                    </button>
                  ) : null}
                  <Link
                    href="/dan-nhanh"
                    className="inline-flex items-center rounded-full bg-(--muc) px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                  >
                    + Dán nhanh thông báo
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="space-y-3">
                {officialItems.map((item) => {
                  const firstCitation = item.citations[0];
                  return (
                    <li
                      key={item.id}
                      className="flex items-start gap-3.5 rounded-xl border border-(--ke) bg-(--giay) p-4 shadow-[0_1px_2px_rgba(44,51,42,0.04)]"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-1 h-10 w-1.5 shrink-0 rounded-full bg-(--muc)"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-(--muc) px-2.5 py-0.5 text-[11px] font-semibold text-white">
                            {item.kind === "deadline" ? "Deadline" : "Sự kiện"}
                          </span>
                          <span className="rounded-full bg-(--dai) px-2.5 py-0.5 text-[11px] font-semibold text-(--chu)">
                            {PRIORITY_LABELS[item.priority]}
                          </span>
                          {item.needsReview ? (
                            <span className="rounded-full bg-(--da) px-2.5 py-0.5 text-[11px] font-semibold text-(--vien-nhap)">
                              Cần xem lại
                            </span>
                          ) : null}
                        </div>

                        <h4 className="mt-2 text-base font-bold text-(--chu)">
                          {item.title}
                        </h4>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-(--chi)">
                          <span className="font-semibold text-(--muc)">
                            {item.displayTime}
                          </span>
                          {item.course ? (
                            <span>Môn: {item.course}</span>
                          ) : null}
                          {item.location ? (
                            <span>Địa điểm: {item.location}</span>
                          ) : null}
                        </div>

                        {firstCitation ? (
                          <p className="mt-2 text-[11px] text-(--chi)">
                            Nguồn:{" "}
                            <span className="font-medium text-(--chu)">
                              {formatSourceLabel(
                                firstCitation.source,
                                firstCitation.viaQuickPaste
                              )}
                            </span>
                            {item.citations.length > 1
                              ? ` (+${item.citations.length - 1} trích dẫn)`
                              : ""}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </main>

      {/* Right Sidebar — Lịch nháp (Cream #F5F2E9) */}
      <DraftSidebar
        draftItems={draftItems}
        ignoredItems={ignoredItems}
        onScheduleUpdated={handleScheduleUpdated}
        mobileOpen={mobileDraftOpen}
        onCloseMobile={() => setMobileDraftOpen(false)}
        emptyActionHref="/dan-nhanh"
        emptyActionLabel="Mở Dán nhanh"
      />
    </AppShell>
  );
}
