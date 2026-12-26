"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatVietnamDayMonth,
  getVietnamShortWeekdayFromDateString,
  parseTimeToMinutes,
} from "@/core/time";
import type { ConflictRef, ScheduleItemView } from "@/core/types";

const DEFAULT_START_HOUR = 7;
const DEFAULT_END_HOUR = 22;
const HOUR_HEIGHT_PX = 58;
const MISSING_END_DURATION_MIN = 60;

export interface CalendarGridProps {
  viewMode: "week" | "day";
  weekDays: string[];
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  todayVietnamDate: string;
  nowVietnamMinutes: number;
  nowVietnamTimeLabel: string;
  officialItems: ScheduleItemView[];
  draftItems: ScheduleItemView[];
  selectedDraftId: string | null;
  onSelectDraft: (itemId: string) => void;
  onSelectOfficial: (itemId: string) => void;
}

interface PositionedEventBlock {
  key: string;
  item: ScheduleItemView;
  variant:
    | "official_active"
    | "official_past"
    | "official_cancelled"
    | "official_old_slot"
    | "update_proposed"
    | "update_cancel"
    | "draft";
  badgeLabel?: string;
  date: string;
  startTime: string;
  endTime?: string;
  startMin: number;
  endMin: number;
  missingEndTime: boolean;
  location?: string;
  hasConflict: boolean;
  conflicts: ConflictRef[];
  isSelected: boolean;
}

interface LaidOutEventBlock extends PositionedEventBlock {
  colIndex: number;
  colCount: number;
}

interface DeadlineChip {
  key: string;
  item: ScheduleItemView;
  variant: "official_active" | "official_past" | "official_cancelled" | "draft";
  date: string;
  timeBadge: string;
  isSelected: boolean;
}

function padHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function formatDayNumber(dateStr: string): string {
  const parts = dateStr.split("-");
  return parts[2] ? String(Number(parts[2])) : dateStr;
}

/**
 * Assigns side-by-side columns to overlapping timed event blocks within a single day
 * so conflicting or overlapping items never hide each other's text.
 */
function layoutOverlappingDayBlocks(
  blocks: PositionedEventBlock[]
): LaidOutEventBlock[] {
  if (blocks.length === 0) return [];

  const sorted = [...blocks].sort((a, b) => {
    if (a.startMin !== b.startMin) return a.startMin - b.startMin;
    if (a.endMin !== b.endMin) return b.endMin - a.endMin;
    return a.key.localeCompare(b.key);
  });

  const clusters: PositionedEventBlock[][] = [];
  let currentCluster: PositionedEventBlock[] = [];
  let clusterMaxEnd = -1;

  for (const block of sorted) {
    if (currentCluster.length === 0 || block.startMin < clusterMaxEnd) {
      currentCluster.push(block);
      clusterMaxEnd = Math.max(clusterMaxEnd, block.endMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [block];
      clusterMaxEnd = block.endMin;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const laidOut: LaidOutEventBlock[] = [];
  for (const cluster of clusters) {
    const laneEndTimes: number[] = [];
    const assignments: Array<{ block: PositionedEventBlock; colIndex: number }> =
      [];

    for (const block of cluster) {
      let placedCol = -1;
      for (let c = 0; c < laneEndTimes.length; c += 1) {
        if (laneEndTimes[c] <= block.startMin) {
          placedCol = c;
          laneEndTimes[c] = block.endMin;
          break;
        }
      }
      if (placedCol === -1) {
        placedCol = laneEndTimes.length;
        laneEndTimes.push(block.endMin);
      }
      assignments.push({ block, colIndex: placedCol });
    }

    const colCount = Math.max(1, laneEndTimes.length);
    for (const { block, colIndex } of assignments) {
      laidOut.push({ ...block, colIndex, colCount });
    }
  }

  return laidOut;
}

function buildCalendarProjections(
  officialItems: ScheduleItemView[],
  draftItems: ScheduleItemView[],
  selectedDraftId: string | null
): {
  events: PositionedEventBlock[];
  deadlines: DeadlineChip[];
  datesWithAnyItem: Set<string>;
} {
  const events: PositionedEventBlock[] = [];
  const deadlines: DeadlineChip[] = [];
  const datesWithAnyItem = new Set<string>();

  for (const item of officialItems) {
    if (item.date) {
      datesWithAnyItem.add(item.date);
    }
    if (item.pendingUpdate?.date) {
      datesWithAnyItem.add(item.pendingUpdate.date);
    }

    if (item.kind === "deadline") {
      if (item.date) {
        const timeBadge = item.startTime
          ? item.startTime
          : `Trước ${formatVietnamDayMonth(item.date)}`;
        const variant = item.isCancelled
          ? "official_cancelled"
          : item.isPast
            ? "official_past"
            : "official_active";
        deadlines.push({
          key: `official:${item.id}`,
          item,
          variant,
          date: item.date,
          timeBadge,
          isSelected: false,
        });
      }

      if (item.pendingUpdate) {
        const newDate = item.pendingUpdate.date ?? item.date;
        const newStart = item.pendingUpdate.startTime ?? item.startTime;
        if (newDate) {
          deadlines.push({
            key: `update:${item.id}`,
            item,
            variant: "draft",
            date: newDate,
            timeBadge: item.pendingUpdate.isCancelled
              ? "Báo hủy"
              : newStart
                ? newStart
                : `Trước ${formatVietnamDayMonth(newDate)}`,
            isSelected: selectedDraftId === item.id,
          });
        }
      }
      continue;
    }

    // Event
    const pending = item.pendingUpdate;
    const pendingIsCancel = pending?.isCancelled === true;
    const pendingChangesDateTime = Boolean(
      pending &&
        !pendingIsCancel &&
        (pending.date !== undefined ||
          pending.startTime !== undefined ||
          pending.endTime !== undefined)
    );
    const pendingLocationOnly = Boolean(
      pending && !pendingIsCancel && !pendingChangesDateTime && pending.location
    );

    if (item.date && item.startTime) {
      const startMin = parseTimeToMinutes(item.startTime);
      const missingEndTime = !item.endTime;
      const endMin = item.endTime
        ? Math.max(startMin + 15, parseTimeToMinutes(item.endTime))
        : Math.min(24 * 60, startMin + MISSING_END_DURATION_MIN);

      if (pendingIsCancel) {
        events.push({
          key: `official:${item.id}`,
          item,
          variant: "update_cancel",
          badgeLabel: "Báo hủy",
          date: item.date,
          startTime: item.startTime,
          endTime: item.endTime,
          startMin,
          endMin,
          missingEndTime,
          location: item.location,
          hasConflict: false,
          conflicts: [],
          isSelected: selectedDraftId === item.id,
        });
      } else if (pendingLocationOnly && pending) {
        events.push({
          key: `official:${item.id}`,
          item,
          variant: "update_proposed",
          badgeLabel: "Đổi địa điểm",
          date: item.date,
          startTime: item.startTime,
          endTime: item.endTime,
          startMin,
          endMin,
          missingEndTime,
          location: pending.location,
          hasConflict: item.conflicts.length > 0,
          conflicts: item.conflicts,
          isSelected: selectedDraftId === item.id,
        });
      } else {
        const variant = pendingChangesDateTime
          ? "official_old_slot"
          : item.isCancelled
            ? "official_cancelled"
            : item.isPast
              ? "official_past"
              : "official_active";

        const isOldSlot = variant === "official_old_slot";
        const slotConflicts = isOldSlot ? [] : item.conflicts;

        events.push({
          key: `official:${item.id}`,
          item,
          variant,
          badgeLabel: pendingChangesDateTime
            ? "Giờ cũ"
            : item.isCancelled
              ? "đã hủy"
              : undefined,
          date: item.date,
          startTime: item.startTime,
          endTime: item.endTime,
          startMin,
          endMin,
          missingEndTime,
          location: item.location,
          hasConflict: slotConflicts.length > 0,
          conflicts: slotConflicts,
          isSelected: false,
        });
      }
    }

    if (pendingChangesDateTime && pending) {
      const newDate = pending.date ?? item.date;
      const newStart = pending.startTime ?? item.startTime;
      const newEnd = pending.endTime ?? item.endTime;
      const newLoc = pending.location ?? item.location;

      if (newDate && newStart) {
        const startMin = parseTimeToMinutes(newStart);
        const missingEndTime = !newEnd;
        const endMin = newEnd
          ? Math.max(startMin + 15, parseTimeToMinutes(newEnd))
          : Math.min(24 * 60, startMin + MISSING_END_DURATION_MIN);

        events.push({
          key: `update:${item.id}`,
          item,
          variant: "update_proposed",
          badgeLabel: "Giờ mới đề xuất",
          date: newDate,
          startTime: newStart,
          endTime: newEnd,
          startMin,
          endMin,
          missingEndTime,
          location: newLoc,
          hasConflict: item.conflicts.length > 0,
          conflicts: item.conflicts,
          isSelected: selectedDraftId === item.id,
        });
      }
    }
  }

  // Pending draft items (status === "pending_review")
  for (const item of draftItems) {
    if (item.status !== "pending_review") continue;
    if (item.date) {
      datesWithAnyItem.add(item.date);
    }

    if (item.kind === "deadline") {
      if (!item.date) continue;
      const timeBadge = item.startTime
        ? item.startTime
        : `Trước ${formatVietnamDayMonth(item.date)}`;
      deadlines.push({
        key: `draft:${item.id}`,
        item,
        variant: "draft",
        date: item.date,
        timeBadge,
        isSelected: selectedDraftId === item.id,
      });
      continue;
    }

    if (item.date && item.startTime) {
      const startMin = parseTimeToMinutes(item.startTime);
      const missingEndTime = !item.endTime;
      const endMin = item.endTime
        ? Math.max(startMin + 15, parseTimeToMinutes(item.endTime))
        : Math.min(24 * 60, startMin + MISSING_END_DURATION_MIN);

      events.push({
        key: `draft:${item.id}`,
        item,
        variant: "draft",
        date: item.date,
        startTime: item.startTime,
        endTime: item.endTime,
        startMin,
        endMin,
        missingEndTime,
        location: item.location,
        hasConflict: item.conflicts.length > 0,
        conflicts: item.conflicts,
        isSelected: selectedDraftId === item.id,
      });
    }
  }

  return { events, deadlines, datesWithAnyItem };
}

export function CalendarGrid({
  viewMode,
  weekDays,
  selectedDate,
  onSelectDate,
  todayVietnamDate,
  nowVietnamMinutes,
  nowVietnamTimeLabel,
  officialItems,
  draftItems,
  selectedDraftId,
  onSelectDraft,
  onSelectOfficial,
}: CalendarGridProps) {
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const [scrollbarWidth, setScrollbarWidth] = useState(0);

  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el) return;

    const measure = () => {
      const nextWidth = Math.max(0, el.offsetWidth - el.clientWidth);
      setScrollbarWidth((prev) => (prev === nextWidth ? prev : nextWidth));
    };

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [viewMode]);

  const visibleDays = useMemo(
    () => (viewMode === "week" ? weekDays : [selectedDate]),
    [viewMode, weekDays, selectedDate]
  );

  const visibleDaySet = useMemo(() => new Set(visibleDays), [visibleDays]);

  const { events, deadlines, datesWithAnyItem } = useMemo(
    () => buildCalendarProjections(officialItems, draftItems, selectedDraftId),
    [officialItems, draftItems, selectedDraftId]
  );

  const visibleEvents = useMemo(
    () => events.filter((e) => visibleDaySet.has(e.date)),
    [events, visibleDaySet]
  );

  const visibleDeadlines = useMemo(
    () => deadlines.filter((d) => visibleDaySet.has(d.date)),
    [deadlines, visibleDaySet]
  );

  // Dynamically expand 07:00–22:00 if any visible event starts earlier or ends later
  const { startHour, endHour, hours } = useMemo(() => {
    let minHour = DEFAULT_START_HOUR;
    let maxHour = DEFAULT_END_HOUR;

    for (const ev of visibleEvents) {
      const evStartHour = Math.floor(ev.startMin / 60);
      const evEndHour = Math.ceil(ev.endMin / 60);
      if (evStartHour < minHour) minHour = Math.max(0, evStartHour);
      if (evEndHour > maxHour) maxHour = Math.min(24, evEndHour);
    }

    const hourList: number[] = [];
    for (let h = minHour; h < maxHour; h += 1) {
      hourList.push(h);
    }

    return { startHour: minHour, endHour: maxHour, hours: hourList };
  }, [visibleEvents]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, LaidOutEventBlock[]>();
    for (const day of visibleDays) {
      const dayEvents = visibleEvents.filter((ev) => ev.date === day);
      map.set(day, layoutOverlappingDayBlocks(dayEvents));
    }
    return map;
  }, [visibleDays, visibleEvents]);

  const deadlinesByDay = useMemo(() => {
    const map = new Map<string, DeadlineChip[]>();
    for (const day of visibleDays) {
      map.set(
        day,
        visibleDeadlines.filter((dl) => dl.date === day)
      );
    }
    return map;
  }, [visibleDays, visibleDeadlines]);

  const startMinutes = startHour * 60;
  const endMinutes = endHour * 60;
  const totalGridHeight = hours.length * HOUR_HEIGHT_PX;

  const showNowLine =
    visibleDaySet.has(todayVietnamDate) &&
    nowVietnamMinutes >= startMinutes &&
    nowVietnamMinutes <= endMinutes;
  const nowLineTopPx =
    ((nowVietnamMinutes - startMinutes) / 60) * HOUR_HEIGHT_PX;

  const gridColsClass =
    viewMode === "week"
      ? "grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]"
      : "grid-cols-[3.5rem_minmax(0,1fr)]";

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-(--giay)">
      {/* Day-view 7-day quick picker strip (Sage #DCE8D5) */}
      {viewMode === "day" ? (
        <div
          aria-label="Chọn ngày trong tuần"
          className="grid shrink-0 grid-cols-7 border-y border-(--ke) bg-(--dai)"
        >
          {weekDays.map((day) => {
            const isSelected = day === selectedDate;
            const isToday = day === todayVietnamDate;
            const hasItems = datesWithAnyItem.has(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => onSelectDate(day)}
                aria-current={isSelected ? "date" : undefined}
                className={`flex min-w-0 flex-col items-center justify-center gap-0.5 py-2 text-center transition-colors ${
                  isSelected
                    ? "bg-(--giay) font-bold text-(--muc) shadow-[inset_0_-3px_0_var(--muc)]"
                    : isToday
                      ? "font-semibold text-(--muc) hover:bg-(--giay)/50"
                      : "text-(--chu) hover:bg-(--giay)/45"
                }`}
              >
                <span className="text-[11px] font-medium text-(--chi)">
                  {getVietnamShortWeekdayFromDateString(day)}
                </span>
                <span className="text-sm font-bold">{formatDayNumber(day)}</span>
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    hasItems
                      ? isSelected || isToday
                        ? "bg-(--muc)"
                        : "bg-(--vien-nhap)"
                      : "bg-transparent"
                  }`}
                />
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Scrollable horizontal wrapper (only needed if user manually selects Week view on a narrow mobile screen) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-x-auto overflow-y-hidden">
        <div
          className={`flex min-h-0 flex-1 flex-col ${
            viewMode === "week" ? "min-w-[44rem] md:min-w-0" : "min-w-0"
          }`}
        >
          {/* Week-view Day Header Strip (Sage #DCE8D5) */}
          {viewMode === "week" ? (
            <div
              style={{ paddingRight: scrollbarWidth }}
              className="shrink-0 border-y border-(--ke) bg-(--dai)"
            >
              <div className={`grid ${gridColsClass}`}>
                <div className="flex items-center justify-center border-r border-(--ke) py-2 text-[10px] font-semibold text-(--chi)">
                  UTC+7
                </div>
                {visibleDays.map((day) => {
                  const isToday = day === todayVietnamDate;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => onSelectDate(day)}
                      title={`Xem ngày ${formatVietnamDayMonth(day, true)}`}
                      className={`flex flex-col items-center justify-center border-r border-(--ke) py-2 text-center transition-colors last:border-r-0 hover:bg-(--giay)/45 ${
                        isToday
                          ? "font-bold text-(--muc) shadow-[inset_0_-3px_0_var(--muc)]"
                          : "text-(--chu)"
                      }`}
                    >
                      <span className="text-[11px] font-semibold text-(--chi)">
                        {getVietnamShortWeekdayFromDateString(day)}
                      </span>
                      <span className="mt-0.5 text-sm font-bold">
                        {formatVietnamDayMonth(day)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Dedicated Deadline Strip ABOVE Hour Grid */}
          {visibleDeadlines.length > 0 ? (
            <div
              aria-label="Hàng Deadline"
              style={{ paddingRight: scrollbarWidth }}
              className="shrink-0 border-b border-(--ke) bg-(--giay)"
            >
              <div className={`grid ${gridColsClass}`}>
                <div className="flex items-center justify-center border-r border-(--ke) bg-(--dai) px-1 py-2 text-[11px] font-bold text-(--chi)">
                  Deadline
                </div>
                {visibleDays.map((day) => {
                  const chips = deadlinesByDay.get(day) ?? [];
                  return (
                    <div
                      key={day}
                      className="flex min-w-0 flex-col gap-1 border-r border-(--ke) p-1.5 last:border-r-0"
                    >
                      {chips.map((chip) => {
                        const isDraft = chip.variant === "draft";
                        const chipStyle =
                          chip.variant === "draft"
                            ? `border-[1.5px] border-dashed ${
                                chip.item.isCancelled ||
                                chip.item.pendingUpdate?.isCancelled
                                  ? "border-(--do)"
                                  : "border-(--vien-nhap)"
                              } bg-(--nhap) text-(--chu) ${
                                chip.isSelected
                                  ? "ring-2 ring-(--muc) ring-offset-1 ring-offset-(--giay)"
                                  : ""
                              }`
                            : chip.variant === "official_cancelled"
                              ? "border border-(--ke) bg-(--ban) text-(--chi) line-through"
                              : chip.variant === "official_past"
                                ? "border border-(--ke) bg-(--qua) text-(--chu)"
                                : "bg-(--muc) text-white";

                        return (
                          <button
                            key={chip.key}
                            type="button"
                            onClick={() =>
                              isDraft
                                ? onSelectDraft(chip.item.id)
                                : onSelectOfficial(chip.item.id)
                            }
                            title={`${chip.item.title} (${chip.timeBadge})`}
                            className={`flex w-full min-w-0 flex-col items-start rounded-md px-2 py-1 text-left text-[11px] leading-tight transition-opacity hover:opacity-90 ${chipStyle}`}
                          >
                            <span className="w-full truncate font-semibold">
                              {chip.item.title}
                            </span>
                            <span
                              className={`mt-0.5 text-[10px] font-medium ${
                                chip.variant === "official_active"
                                  ? "text-white/85"
                                  : "text-(--chi)"
                              }`}
                            >
                              {chip.variant === "official_cancelled"
                                ? `Đã hủy · ${chip.timeBadge}`
                                : chip.timeBadge}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Scrollable Hour Grid */}
          <div
            ref={scrollAreaRef}
            className="min-h-0 flex-1 overflow-y-auto bg-(--giay) pb-4"
          >
            <div
              className={`relative grid ${gridColsClass}`}
              style={{ height: `${totalGridHeight}px` }}
            >
              {/* Left Hour Axis (Sage #DCE8D5) */}
              <div className="relative border-r border-(--ke) bg-(--dai)">
                {hours.map((hour, idx) => (
                  <div
                    key={hour}
                    style={{
                      top: `${idx * HOUR_HEIGHT_PX}px`,
                      height: `${HOUR_HEIGHT_PX}px`,
                    }}
                    className="absolute inset-x-0 border-b border-(--ke)/70 px-1.5 pt-1 text-right text-[11px] font-medium text-(--chi)"
                  >
                    {padHour(hour)}
                  </div>
                ))}

                {/* Current time pill on axis */}
                {showNowLine ? (
                  <div
                    style={{ top: `${nowLineTopPx}px` }}
                    className="pointer-events-none absolute right-1 z-20 -translate-y-1/2 rounded bg-(--do) px-1 py-0.5 text-[10px] font-bold leading-none text-white shadow-sm"
                  >
                    {nowVietnamTimeLabel}
                  </div>
                ) : null}
              </div>

              {/* Day Columns */}
              {visibleDays.map((day) => {
                const dayBlocks = eventsByDay.get(day) ?? [];
                const isToday = day === todayVietnamDate;

                return (
                  <div
                    key={day}
                    className={`relative border-r border-(--ke) last:border-r-0 ${
                      isToday ? "bg-(--dai)/15" : "bg-(--giay)"
                    }`}
                  >
                    {/* Hourly grid hairlines */}
                    {hours.map((hour, idx) => (
                      <div
                        key={hour}
                        style={{
                          top: `${idx * HOUR_HEIGHT_PX}px`,
                          height: `${HOUR_HEIGHT_PX}px`,
                        }}
                        className="pointer-events-none absolute inset-x-0 border-b border-(--ke)/65"
                      >
                        <div className="h-1/2 border-b border-dashed border-(--ke)/30" />
                      </div>
                    ))}

                    {/* Current Vietnam time red line (#A23B29) */}
                    {isToday && showNowLine ? (
                      <div
                        aria-label={`Giờ hiện tại: ${nowVietnamTimeLabel} (giờ Việt Nam)`}
                        style={{ top: `${nowLineTopPx}px` }}
                        className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                      >
                        <span className="-ml-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-(--do)" />
                        <span className="h-[2px] flex-1 bg-(--do)" />
                      </div>
                    ) : null}

                    {/* Event Blocks */}
                    {dayBlocks.map((block) => {
                      const clampedStart = Math.max(
                        startMinutes,
                        block.startMin
                      );
                      const clampedEnd = Math.min(endMinutes, block.endMin);
                      const topPx =
                        ((clampedStart - startMinutes) / 60) * HOUR_HEIGHT_PX;
                      const rawHeightPx =
                        ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT_PX;
                      const heightPx = Math.max(
                        block.missingEndTime ? 48 : 30,
                        rawHeightPx - 2
                      );

                      const widthPct = 100 / block.colCount;
                      const leftPct = block.colIndex * widthPct;

                      const isDraftLike =
                        block.variant === "draft" ||
                        block.variant === "update_proposed" ||
                        block.variant === "update_cancel";
                      const opensDraftSidebar =
                        isDraftLike || block.variant === "official_old_slot";
                      const timeText = block.endTime
                        ? `${block.startTime}–${block.endTime}`
                        : `${block.startTime} – ?`;

                      let blockClasses = "";
                      if (block.variant === "update_cancel") {
                        blockClasses = `border-[1.5px] border-dashed border-(--do) bg-(--do-nhat) text-(--chu) ${
                          block.isSelected
                            ? "z-10 ring-2 ring-(--do) ring-offset-1 ring-offset-(--giay)"
                            : ""
                        }`;
                      } else if (
                        block.variant === "draft" ||
                        block.variant === "update_proposed"
                      ) {
                        blockClasses = `border-[1.5px] border-dashed ${
                          block.hasConflict || block.item.isCancelled
                            ? "border-(--do)"
                            : "border-(--vien-nhap)"
                        } bg-(--nhap) text-(--chu) ${
                          block.isSelected
                            ? "z-10 ring-2 ring-(--muc) ring-offset-1 ring-offset-(--giay)"
                            : ""
                        }`;
                      } else if (block.variant === "official_old_slot") {
                        blockClasses =
                          "border border-(--ke) bg-(--giay) text-(--chi) line-through opacity-85";
                      } else if (block.variant === "official_cancelled") {
                        blockClasses =
                          "border border-(--do)/40 bg-(--ban) text-(--chi)";
                      } else if (block.variant === "official_past") {
                        blockClasses = `border border-(--ke) bg-(--qua) text-(--chu) ${
                          block.hasConflict
                            ? "border-l-4 border-l-(--do)"
                            : ""
                        }`;
                      } else {
                        blockClasses = `bg-(--muc) text-white ${
                          block.hasConflict
                            ? "border-l-4 border-l-(--do) ring-1 ring-inset ring-(--do)/60"
                            : ""
                        }`;
                      }

                      // Visual cue for events missing endTime: dashed bottom edge + subtle bottom fade
                      const missingEndCue = block.missingEndTime
                        ? block.variant === "official_active"
                          ? "rounded-b-none border-b-2 border-b-dashed border-b-white/80"
                          : "rounded-b-none border-b-2 border-b-dashed border-b-(--vien-nhap)"
                        : "";

                      const secondaryTextClass =
                        block.variant === "official_active"
                          ? "text-white/85"
                          : "text-(--chi)";

                      const pillLabel =
                        block.badgeLabel ??
                        (block.variant === "draft"
                          ? block.item.isCancelled
                            ? "Báo hủy"
                            : "Nháp"
                          : undefined);
                      const isRedPill =
                        block.variant === "official_cancelled" ||
                        block.variant === "update_cancel" ||
                        (block.variant === "draft" && block.item.isCancelled);

                      const conflictSummaryTooltip = block.hasConflict
                        ? ` · Xung đột với ${block.conflicts
                            .map((c) => `${c.title} (${c.timeRange})`)
                            .join(", ")}`
                        : "";

                      const horizontalPaddingClass =
                        block.colCount > 1 ? "px-1.5" : "px-2";

                      return (
                        <button
                          key={block.key}
                          type="button"
                          onClick={() =>
                            opensDraftSidebar
                              ? onSelectDraft(block.item.id)
                              : onSelectOfficial(block.item.id)
                          }
                          style={{
                            top: `${topPx + 1}px`,
                            height: `${heightPx}px`,
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                          }}
                          title={`${block.item.title} (${timeText}${
                            block.missingEndTime
                              ? " — Chưa rõ giờ kết thúc"
                              : ""
                          }${block.location ? ` · ${block.location}` : ""}${conflictSummaryTooltip})`}
                          className={`group absolute overflow-hidden rounded-md ${horizontalPaddingClass} py-1 text-left shadow-[0_0_0_1.5px_var(--giay)] transition-opacity hover:opacity-95 ${blockClasses} ${missingEndCue}`}
                        >
                          <div className="flex min-w-0 items-start justify-between gap-1">
                            <span
                              className={`min-w-0 truncate text-xs font-bold leading-tight ${
                                block.variant === "official_cancelled" ||
                                block.variant === "update_cancel" ||
                                (block.variant === "draft" &&
                                  block.item.isCancelled)
                                  ? "line-through"
                                  : ""
                              }`}
                            >
                              {block.item.title}
                            </span>
                            <div className="flex shrink-0 items-center gap-0.5">
                              {block.hasConflict ? (
                                <span
                                  aria-label="Xung đột"
                                  className="rounded bg-(--do) px-1 py-0.5 text-[9px] font-bold leading-none text-white"
                                >
                                  Xung đột
                                </span>
                              ) : null}
                              {pillLabel &&
                              !(block.variant === "draft" && block.hasConflict && !block.item.isCancelled) ? (
                                <span
                                  className={`rounded px-1 py-0.5 text-[9px] font-bold leading-none ${
                                    isRedPill
                                      ? "bg-(--do-nhat) text-(--do)"
                                      : block.variant === "official_old_slot"
                                        ? "bg-(--ban) text-(--chi)"
                                        : "bg-(--giay)/80 text-(--vien-nhap)"
                                  }`}
                                >
                                  {pillLabel}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <p
                            className={`mt-0.5 truncate text-[10px] font-medium leading-tight ${secondaryTextClass}`}
                          >
                            {block.variant === "official_cancelled"
                              ? `đã hủy · ${timeText}`
                              : timeText}
                          </p>

                          {block.hasConflict && heightPx >= 52 ? (
                            <p
                              className={`mt-0.5 truncate text-[10px] font-semibold leading-tight ${
                                block.variant === "official_active"
                                  ? "text-(--do-nhat)"
                                  : "text-(--do)"
                              }`}
                            >
                              Xung đột: {block.conflicts[0].title}
                            </p>
                          ) : block.missingEndTime ? (
                            <p
                              className={`mt-0.5 truncate text-[10px] font-semibold italic leading-tight ${
                                block.variant === "official_active"
                                  ? "text-white/90"
                                  : "text-(--vien-nhap)"
                              }`}
                            >
                              Chưa rõ giờ kết thúc
                            </p>
                          ) : block.location && heightPx >= 48 ? (
                            <p
                              className={`mt-0.5 truncate text-[10px] leading-tight ${secondaryTextClass}`}
                            >
                              {block.location}
                            </p>
                          ) : null}

                          {/* Subtle bottom gradient fade for events missing endTime */}
                          {block.missingEndTime ? (
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-x-0 bottom-0 h-2.5 ${
                                block.variant === "official_active"
                                  ? "bg-gradient-to-t from-black/20 to-transparent"
                                  : "bg-gradient-to-t from-(--giay)/55 to-transparent"
                              }`}
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
