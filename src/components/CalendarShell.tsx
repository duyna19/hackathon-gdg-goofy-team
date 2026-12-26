"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { computeWeekSummaryForRange } from "@/core/rules";
import {
  formatVietnamDayMonth,
  formatVietnamWeekLabel,
  getVietnamDateString,
  getVietnamTimeString,
  getVietnamWeekdayNameFromDateString,
  getVietnamWeekRangeFromDateString,
  parseTimeToMinutes,
  shiftVietnamDateString,
} from "@/core/time";
import type {
  EditScheduleItemPatch,
  HealthStatus,
  PublicConnectionSummary,
  ScheduleItemView,
  ScheduleView,
  WeekSummary,
} from "@/core/types";
import { AppShell } from "./AppShell";
import { CalendarGrid } from "./CalendarGrid";
import { DraftSidebar } from "./DraftSidebar";
import {
  editItemApi,
  removeOfficialItemApi,
  restoreItemApi,
} from "./item-actions";
import { OfficialItemModal } from "./OfficialItemModal";
import { SampleDataBanner } from "./SampleDataBanner";
import { SyncBar } from "./SyncBar";
import { useScheduleAutoRefresh } from "./useScheduleAutoRefresh";

export interface CalendarShellProps {
  serverNowIso?: string;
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
  /** Item opened from a push (`/?item=<id>`). */
  initialItemId?: string;
  /** False while a Xem thử session still has to read the sample notices. */
  sampleLoaded?: boolean;
}

function subscribeDesktopMedia(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(min-width: 768px)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getDesktopMediaSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(min-width: 768px)").matches;
}

function getDesktopServerSnapshot(): boolean {
  return true;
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
  serverNowIso,
  vietnamDate,
  vietnamTime,
  draftItems: initialDraftItems,
  officialItems: initialOfficialItems,
  ignoredItems: initialIgnoredItems,
  connections: initialConnections = [],
  isDemo,
  health,
  initialItemId,
  sampleLoaded = true,
}: CalendarShellProps) {
  const linkedDraft = initialItemId
    ? initialDraftItems.find((item) => item.id === initialItemId)
    : undefined;
  const linkedOfficial =
    initialItemId && !linkedDraft
      ? initialOfficialItems.find((item) => item.id === initialItemId)
      : undefined;
  const linkedDate =
    linkedDraft?.pendingUpdate?.date ?? linkedDraft?.date ?? linkedOfficial?.date;
  const isDesktop = useSyncExternalStore(
    subscribeDesktopMedia,
    getDesktopMediaSnapshot,
    getDesktopServerSnapshot
  );

  const [manualViewMode, setManualViewMode] = useState<"week" | "day" | null>(
    null
  );
  const viewMode: "week" | "day" =
    manualViewMode ?? (isDesktop ? "week" : "day");

  const [liveNowIso, setLiveNowIso] = useState<string>(
    () => serverNowIso ?? `${vietnamDate}T${vietnamTime}:00+07:00`
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveNowIso(new Date().toISOString());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const nowDate = useMemo(() => new Date(liveNowIso), [liveNowIso]);
  const todayVietnamDate = useMemo(
    () => getVietnamDateString(nowDate),
    [nowDate]
  );
  const nowVietnamTimeLabel = useMemo(
    () => getVietnamTimeString(nowDate),
    [nowDate]
  );
  const nowVietnamMinutes = useMemo(
    () => parseTimeToMinutes(nowVietnamTimeLabel),
    [nowVietnamTimeLabel]
  );

  const [selectedDate, setSelectedDate] = useState<string>(
    linkedDate ?? vietnamDate
  );
  const [draftItems, setDraftItems] =
    useState<ScheduleItemView[]>(initialDraftItems);
  const [officialItems, setOfficialItems] =
    useState<ScheduleItemView[]>(initialOfficialItems);
  const [ignoredItems, setIgnoredItems] =
    useState<ScheduleItemView[]>(initialIgnoredItems);
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(
    linkedDraft?.id ?? null
  );
  const [selectedOfficialId, setSelectedOfficialId] = useState<string | null>(
    linkedOfficial?.id ?? null
  );
  const [officialActionBusy, setOfficialActionBusy] = useState(false);
  const [connections, setConnections] =
    useState<PublicConnectionSummary[]>(initialConnections);
  const [mobileDraftOpen, setMobileDraftOpen] = useState(Boolean(linkedDraft));
  const [bannerNotice, setBannerNotice] = useState<{
    text: string;
    undoRestoreItemId?: string;
  } | null>(
    initialItemId && !linkedDraft && !linkedOfficial
      ? { text: "Mục này không còn trong Lịch nháp. Hãy xem danh sách Đã bỏ qua." }
      : null
  );

  const gmailConnection = connections.find((c) => c.source === "gmail");

  function handleScheduleUpdated(nextView: ScheduleView) {
    setDraftItems(nextView.draftItems);
    setOfficialItems(nextView.officialItems);
    setIgnoredItems(nextView.ignoredItems);
    setConnections(nextView.connections);
    setLiveNowIso(nextView.serverNowIso);
  }

  const viewedWeek = useMemo(
    () => getVietnamWeekRangeFromDateString(selectedDate),
    [selectedDate]
  );

  const periodTitle = useMemo(() => {
    if (viewMode === "week") {
      return formatVietnamWeekLabel(viewedWeek.weekStart, viewedWeek.weekEnd);
    }
    return `${getVietnamWeekdayNameFromDateString(selectedDate)}, ${formatVietnamDayMonth(selectedDate, true)}`;
  }, [viewMode, viewedWeek.weekStart, viewedWeek.weekEnd, selectedDate]);

  // Deduplicate active items (official + draft) so weekly summary counts match core rules for ANY viewed week
  const viewedWeekSummary = useMemo(() => {
    const byId = new Map<string, ScheduleItemView>();
    for (const item of officialItems) {
      byId.set(item.id, item);
    }
    for (const item of draftItems) {
      if (!byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
    return computeWeekSummaryForRange(
      Array.from(byId.values()),
      viewedWeek.weekStart,
      viewedWeek.weekEnd,
      nowDate
    );
  }, [officialItems, draftItems, viewedWeek.weekStart, viewedWeek.weekEnd, nowDate]);

  const selectedOfficialItem = useMemo(
    () =>
      selectedOfficialId
        ? officialItems.find((item) => item.id === selectedOfficialId) ?? null
        : null,
    [selectedOfficialId, officialItems]
  );

  function handleNavigatePrev() {
    setSelectedDate((prev) =>
      shiftVietnamDateString(prev, viewMode === "week" ? -7 : -1)
    );
  }

  function handleNavigateNext() {
    setSelectedDate((prev) =>
      shiftVietnamDateString(prev, viewMode === "week" ? 7 : 1)
    );
  }

  function handleNavigateToday() {
    setSelectedDate(todayVietnamDate);
  }

  function handleSelectDraftFromSidebar(itemId: string | null) {
    setSelectedDraftId(itemId);
    if (!itemId) return;
    const target = draftItems.find((item) => item.id === itemId);
    const targetDate = target?.pendingUpdate?.date ?? target?.date;
    if (!targetDate) return;
    if (
      viewMode === "day"
        ? targetDate !== selectedDate
        : !viewedWeek.days.includes(targetDate)
    ) {
      setSelectedDate(targetDate);
    }
  }

  function handleSelectDraftFromGrid(itemId: string) {
    setSelectedOfficialId(null);
    setSelectedDraftId(itemId);
    setMobileDraftOpen(true);
  }

  function handleSelectOfficialFromGrid(itemId: string) {
    setSelectedOfficialId(itemId);
  }

  async function handleEditOfficial(
    itemId: string,
    patch: EditScheduleItemPatch
  ): Promise<string | null> {
    if (officialActionBusy) return "Đang xử lý yêu cầu trước đó.";
    setOfficialActionBusy(true);
    const res = await editItemApi(itemId, patch);
    setOfficialActionBusy(false);

    if (!res.ok) {
      return res.error;
    }

    handleScheduleUpdated(res.scheduleView);
    setBannerNotice({
      text: `Đã cập nhật mục lịch chính thức “${res.item.title}”.`,
    });
    return null;
  }

  async function handleRemoveOfficial(itemId: string): Promise<string | null> {
    if (officialActionBusy) return "Đang xử lý yêu cầu trước đó.";
    setOfficialActionBusy(true);
    const res = await removeOfficialItemApi(itemId);
    setOfficialActionBusy(false);

    if (!res.ok) {
      return res.error;
    }

    handleScheduleUpdated(res.scheduleView);
    setSelectedOfficialId(null);
    setBannerNotice({
      text: `Đã gỡ “${res.item.title}” khỏi Lịch chính thức sang danh sách Đã bỏ qua.`,
      undoRestoreItemId: res.item.id,
    });
    return null;
  }

  async function handleQuickRestoreFromBanner(itemId: string) {
    if (officialActionBusy) return;
    setOfficialActionBusy(true);
    const res = await restoreItemApi(itemId);
    setOfficialActionBusy(false);

    if (!res.ok) {
      setBannerNotice({ text: res.error });
      return;
    }

    handleScheduleUpdated(res.scheduleView);
    setSelectedDraftId(res.item.id);
    setBannerNotice({
      text: `Đã khôi phục “${res.item.title}” về Lịch nháp.`,
    });
  }

  useScheduleAutoRefresh({
    enabled: true,
    onScheduleUpdated: handleScheduleUpdated,
  });
  const draftCount = draftItems.length;
  const totalInWeek =
    viewedWeekSummary.pastCount +
    viewedWeekSummary.officialCount +
    viewedWeekSummary.pendingCount +
    viewedWeekSummary.cancelledCount;

  const headerRight = (
    <>
      <StorageStatusPill health={health} />
      <SyncBar
        connection={gmailConnection}
        onScheduleUpdated={handleScheduleUpdated}
      />
      <Link
        href="/dan-nhanh"
        className="inline-flex items-center gap-1.5 rounded-full bg-(--muc) px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 sm:px-4 sm:text-sm"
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
      topBanner={
        isDemo ? (
          <SampleDataBanner
            initiallyLoaded={sampleLoaded}
            onScheduleUpdated={handleScheduleUpdated}
          />
        ) : (
          expiredBanner
        )
      }
    >
      {/* Center Region — Variant D Week / Day Calendar */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-(--giay)">
        {/* Sub-header: Period title + Mobile "Chờ duyệt" + Prev/Today/Next + Week/Day switch */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 md:px-6 md:pt-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold tracking-tight text-(--chu) md:text-2xl">
              {periodTitle}
            </h2>
            <p className="mt-0.5 text-xs text-(--chi)">
              Hôm nay: {formatVietnamDayMonth(todayVietnamDate, true)} ·{" "}
              {nowVietnamTimeLabel} (giờ Việt Nam)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mobile / Tablet Draft Drawer Button with live count badge */}
            <button
              type="button"
              onClick={() => setMobileDraftOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-(--vien-nhap) bg-(--nhap) px-3 py-1.5 text-xs font-semibold text-(--chu) transition-opacity hover:opacity-90 sm:px-3.5 sm:text-sm xl:hidden"
            >
              <span>Chờ duyệt</span>
              <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-(--giay) px-1.5 py-0.5 text-[11px] font-bold text-(--chu)">
                {draftCount}
              </span>
            </button>

            {/* Segmented Prev / Hôm nay / Next navigation */}
            <div
              role="group"
              aria-label="Điều hướng thời gian"
              className="inline-flex items-center overflow-hidden rounded-full border border-(--muc) bg-(--giay) text-xs font-semibold text-(--muc)"
            >
              <button
                type="button"
                onClick={handleNavigatePrev}
                aria-label={viewMode === "week" ? "Tuần trước" : "Ngày trước"}
                className="px-2.5 py-1.5 transition-colors hover:bg-(--muc-nhat)"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={handleNavigateToday}
                className="border-x border-(--muc)/30 px-3 py-1.5 transition-colors hover:bg-(--muc-nhat)"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={handleNavigateNext}
                aria-label={viewMode === "week" ? "Tuần sau" : "Ngày sau"}
                className="px-2.5 py-1.5 transition-colors hover:bg-(--muc-nhat)"
              >
                ›
              </button>
            </div>

            {/* Week / Day view mode switch */}
            <div
              role="group"
              aria-label="Chế độ xem lịch"
              className="inline-flex items-center overflow-hidden rounded-full border border-(--ke) bg-(--ban) p-0.5 text-xs font-semibold"
            >
              <button
                type="button"
                aria-pressed={viewMode === "week"}
                onClick={() => setManualViewMode("week")}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  viewMode === "week"
                    ? "bg-(--muc) text-white"
                    : "text-(--chi) hover:text-(--chu)"
                }`}
              >
                Tuần
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "day"}
                onClick={() => setManualViewMode("day")}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  viewMode === "day"
                    ? "bg-(--muc) text-white"
                    : "text-(--chi) hover:text-(--chu)"
                }`}
              >
                Ngày
              </button>
            </div>
          </div>
        </div>

        {/* Inline action feedback banner (e.g. after removing an official item) */}
        {bannerNotice ? (
          <div
            role="status"
            className="mx-4 mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--ke) bg-(--muc-nhat) px-3 py-2 text-xs font-medium text-(--chu) md:mx-6"
          >
            <span>{bannerNotice.text}</span>
            <div className="flex items-center gap-2">
              {bannerNotice.undoRestoreItemId ? (
                <button
                  type="button"
                  disabled={officialActionBusy}
                  onClick={() =>
                    void handleQuickRestoreFromBanner(
                      bannerNotice.undoRestoreItemId!
                    )
                  }
                  className="font-bold text-(--muc) underline underline-offset-2 hover:opacity-80 disabled:opacity-50"
                >
                  Khôi phục
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setBannerNotice(null)}
                aria-label="Đóng thông báo"
                className="font-bold text-(--chi) hover:text-(--chu)"
              >
                ×
              </button>
            </div>
          </div>
        ) : null}

        {/* Weekly Ratio Progress Bar */}
        <div
          aria-label="Tỷ lệ mục lịch trong tuần đang xem"
          className="shrink-0 px-4 py-3 md:px-6"
        >
          <div className="mb-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-(--chi)">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--qua)" />
              Đã qua{" "}
              <strong className="text-(--chu)">
                {viewedWeekSummary.pastCount}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--muc)" />
              Chính thức{" "}
              <strong className="text-(--chu)">
                {viewedWeekSummary.officialCount}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-dashed border-(--vien-nhap) bg-(--nhap)" />
              Chờ duyệt{" "}
              <strong className="text-(--chu)">
                {viewedWeekSummary.pendingCount}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-(--ke)" />
              Đã hủy{" "}
              <strong className="text-(--chu)">
                {viewedWeekSummary.cancelledCount}
              </strong>
            </span>
          </div>

          <div className="flex h-2 w-full overflow-hidden rounded-full bg-(--ban)">
            {totalInWeek > 0 ? (
              <>
                {viewedWeekSummary.pastCount > 0 ? (
                  <div
                    className="bg-(--qua)"
                    style={{ flexGrow: viewedWeekSummary.pastCount }}
                  />
                ) : null}
                {viewedWeekSummary.officialCount > 0 ? (
                  <div
                    className="bg-(--muc)"
                    style={{ flexGrow: viewedWeekSummary.officialCount }}
                  />
                ) : null}
                {viewedWeekSummary.pendingCount > 0 ? (
                  <div
                    className="bg-(--nhap)"
                    style={{ flexGrow: viewedWeekSummary.pendingCount }}
                  />
                ) : null}
                {viewedWeekSummary.cancelledCount > 0 ? (
                  <div
                    className="bg-(--ke)"
                    style={{ flexGrow: viewedWeekSummary.cancelledCount }}
                  />
                ) : null}
              </>
            ) : null}
          </div>
        </div>

        {/* Interactive Week / Day Calendar Grid */}
        <CalendarGrid
          viewMode={viewMode}
          weekDays={viewedWeek.days}
          selectedDate={selectedDate}
          onSelectDate={(day) => {
            setSelectedDate(day);
            if (viewMode === "week") {
              setManualViewMode("day");
            }
          }}
          todayVietnamDate={todayVietnamDate}
          nowVietnamMinutes={nowVietnamMinutes}
          nowVietnamTimeLabel={nowVietnamTimeLabel}
          officialItems={officialItems}
          draftItems={draftItems}
          selectedDraftId={selectedDraftId}
          onSelectDraft={handleSelectDraftFromGrid}
          onSelectOfficial={handleSelectOfficialFromGrid}
        />
      </main>

      {/* Right Sidebar — Lịch nháp (Cream #F5F2E9) */}
      <DraftSidebar
        draftItems={draftItems}
        ignoredItems={ignoredItems}
        selectedItemId={selectedDraftId}
        onSelectItem={handleSelectDraftFromSidebar}
        onScheduleUpdated={handleScheduleUpdated}
        mobileOpen={mobileDraftOpen}
        onCloseMobile={() => setMobileDraftOpen(false)}
        emptyActionHref="/dan-nhanh"
        emptyActionLabel="Mở Dán nhanh"
      />

      {/* Official Item Detail / Edit / Remove ("Gỡ") Modal */}
      {selectedOfficialItem ? (
        <OfficialItemModal
          key={selectedOfficialItem.id}
          item={selectedOfficialItem}
          busy={officialActionBusy}
          onClose={() => setSelectedOfficialId(null)}
          onEdit={(patch) => handleEditOfficial(selectedOfficialItem.id, patch)}
          onRemove={() => handleRemoveOfficial(selectedOfficialItem.id)}
        />
      ) : null}
    </AppShell>
  );
}
