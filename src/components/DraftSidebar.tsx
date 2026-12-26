"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatScheduleDisplayTime } from "@/core/rules";
import { formatVietnamTimestamp } from "@/core/time";
import type {
  EditScheduleItemPatch,
  PriorityLevel,
  ReviewReason,
  ScheduleItemView,
  ScheduleKind,
  ScheduleStatus,
  ScheduleView,
  SourcePlatform,
} from "@/core/types";
import {
  approveItemApi,
  dismissItemApi,
  editItemApi,
  markItemSeenApi,
  restoreItemApi,
  splitCitationApi,
} from "./item-actions";

export interface DraftSidebarProps {
  draftItems: ScheduleItemView[];
  ignoredItems?: ScheduleItemView[];
  selectedItemId?: string | null;
  onSelectItem?: (itemId: string | null) => void;
  onScheduleUpdated?: (view: ScheduleView) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  emptyActionHref?: string;
  emptyActionLabel?: string;
}

const REVIEW_REASON_LABELS: Record<ReviewReason, string> = {
  missing_date: "Chưa có ngày cụ thể — cần bổ sung ngày trước khi duyệt",
  missing_start_time: "Chưa rõ giờ bắt đầu — cần điền trước khi duyệt",
  missing_end_time: "Chưa rõ giờ kết thúc",
  missing_location: "Chưa rõ địa điểm",
  quote_unverified:
    "Câu trích dẫn AI đưa ra không khớp nguyên văn thông báo gốc nên đã bị ẩn",
  recurring_next_only:
    "Lịch lặp — chỉ tạo sự kiện sắp tới gần nhất, các lần sau chưa có trên lịch",
};

const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  high: "Ưu tiên cao",
  medium: "Ưu tiên vừa",
  low: "Ưu tiên thấp",
};

const PRIORITY_OPTIONS: Array<{ value: PriorityLevel; label: string }> = [
  { value: "high", label: "Cao" },
  { value: "medium", label: "Vừa" },
  { value: "low", label: "Thấp" },
];

function formatSourceLabel(
  source: SourcePlatform,
  viaQuickPaste: boolean
): string {
  const base =
    source === "teams" ? "Teams" : source === "outlook" ? "Outlook" : "Gmail";
  return viaQuickPaste ? `${base} (dán nhanh)` : base;
}

function formatConflictStatusLabel(status: ScheduleStatus): string {
  if (status === "approved") return "Lịch chính thức";
  if (status === "pending_review") return "Lịch nháp";
  return "Đã bỏ qua";
}

function WarningIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim();
}

function CheckIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function LockIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function getPendingUpdateComparison(item: ScheduleItemView) {
  const pending = item.pendingUpdate;
  if (!pending) return null;

  const isCancellation = pending.isCancelled === true;
  const oldTime = formatScheduleDisplayTime({
    kind: item.kind,
    date: item.date,
    startTime: item.startTime,
    endTime: item.endTime,
  });
  const newTime = formatScheduleDisplayTime({
    kind: item.kind,
    date: pending.date ?? item.date,
    startTime: pending.startTime ?? item.startTime,
    endTime: pending.endTime ?? item.endTime,
  });
  const timeChanged =
    pending.date !== undefined ||
    pending.startTime !== undefined ||
    pending.endTime !== undefined;
  const locationChanged = pending.location !== undefined;

  return {
    isCancellation,
    oldTime,
    newTime,
    timeChanged,
    oldLocation: item.location,
    newLocation: pending.location,
    locationChanged,
    summaryNote: pending.summaryNote,
  };
}

function DraftRow({
  item,
  busy,
  onSelect,
  onQuickApprove,
}: {
  item: ScheduleItemView;
  busy: boolean;
  onSelect: () => void;
  onQuickApprove: () => void;
}) {
  const isPendingUpdate = item.status === "approved" && Boolean(item.pendingUpdate);
  const updateComparison = isPendingUpdate
    ? getPendingUpdateComparison(item)
    : null;
  const isCancel =
    (isPendingUpdate && updateComparison?.isCancellation) ||
    (!isPendingUpdate && item.isCancelled);
  const hasConflicts = item.conflicts.length > 0;
  const firstConflict = item.conflicts[0];
  const extraConflictsCount = Math.max(0, item.conflicts.length - 1);

  const approveDisabled = !item.canApprove || busy;
  const approveTitle = item.canApprove
    ? isPendingUpdate
      ? isCancel
        ? "Duyệt báo hủy"
        : hasConflicts
          ? "Vẫn có thể duyệt thay đổi dù giờ mới đang xung đột"
          : "Duyệt thay đổi vào Lịch chính thức"
      : hasConflicts
        ? "Vẫn có thể duyệt vào Lịch chính thức dù đang xung đột"
        : "Duyệt nhanh vào Lịch chính thức"
    : item.missingReason ?? "Còn thiếu thông tin bắt buộc trước khi duyệt.";

  const rowBorderClass =
    isCancel || hasConflicts ? "border-(--do)" : "border-(--vien-nhap)";

  return (
    <li
      className={`flex items-stretch overflow-hidden rounded-lg border border-dashed ${rowBorderClass} bg-(--giay) transition-colors hover:bg-(--nhap)/20`}
    >
      <button
        type="button"
        disabled={approveDisabled}
        onClick={onQuickApprove}
        title={approveTitle}
        aria-label={
          item.canApprove
            ? isPendingUpdate
              ? isCancel
                ? `Duyệt báo hủy ${item.title}`
                : `Duyệt thay đổi ${item.title}`
              : `Duyệt ${item.title}`
            : `Chưa thể duyệt ${item.title}: ${approveTitle}`
        }
        className="group flex w-11 shrink-0 items-center justify-center border-r border-dashed border-(--ke) disabled:cursor-not-allowed"
      >
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
            item.canApprove
              ? isCancel
                ? "border-(--do) text-transparent group-enabled:group-hover:border-(--do) group-enabled:group-hover:bg-(--do) group-enabled:group-hover:text-white"
                : "border-(--vien-nhap) text-transparent group-enabled:group-hover:border-(--muc) group-enabled:group-hover:bg-(--muc) group-enabled:group-hover:text-white"
              : "border-dashed border-(--vien-nhap) text-(--vien-nhap)/70 opacity-65"
          }`}
        >
          {item.canApprove ? (
            <CheckIcon className="h-3.5 w-3.5" />
          ) : (
            <LockIcon className="h-3 w-3" />
          )}
        </span>
      </button>

      <button
        type="button"
        onClick={onSelect}
        className="group min-w-0 flex-1 px-3 py-2.5 text-left"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`text-sm font-semibold text-(--chu) group-hover:text-(--muc) ${
              isCancel ? "line-through opacity-80" : ""
            }`}
          >
            {item.title}
          </span>
          {item.isNew ? (
            <span className="rounded-full bg-(--muc-nhat) px-2 py-0.5 text-[10px] font-semibold text-(--muc)">
              mới
            </span>
          ) : null}
        </div>

        {isPendingUpdate && updateComparison ? (
          updateComparison.isCancellation ? (
            <p className="mt-0.5 text-xs font-medium text-(--do)">
              Báo hủy ·{" "}
              <span className="text-(--chi) line-through">
                {updateComparison.oldTime}
              </span>
            </p>
          ) : (
            <div className="mt-0.5 space-y-0.5 text-xs">
              {updateComparison.timeChanged ? (
                <p className="font-medium text-(--chu)">
                  <span className="text-(--chi) line-through">
                    {updateComparison.oldTime}
                  </span>{" "}
                  <span aria-hidden="true" className="text-(--chi)">
                    →
                  </span>{" "}
                  <span className="font-semibold text-(--muc)">
                    {updateComparison.newTime}
                  </span>
                </p>
              ) : (
                <p className="font-medium text-(--chi)">
                  {updateComparison.oldTime}
                </p>
              )}
              {updateComparison.locationChanged ? (
                <p className="text-[11px] font-medium text-(--chu)">
                  {updateComparison.oldLocation ? (
                    <>
                      <span className="text-(--chi) line-through">
                        {updateComparison.oldLocation}
                      </span>{" "}
                      <span aria-hidden="true" className="text-(--chi)">
                        →
                      </span>{" "}
                    </>
                  ) : null}
                  <span className="font-semibold text-(--muc)">
                    {updateComparison.newLocation}
                  </span>
                </p>
              ) : null}
            </div>
          )
        ) : (
          <p className="mt-0.5 text-xs font-medium text-(--chi)">
            {item.isCancelled ? "Báo hủy · " : ""}
            {item.displayTime}
            {item.location ? ` · ${item.location}` : ""}
          </p>
        )}

        {firstConflict ? (
          <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-(--do)">
            <WarningIcon className="h-3 w-3 shrink-0" />
            <span className="truncate">
              Xung đột với {firstConflict.title} ({firstConflict.timeRange})
              {extraConflictsCount > 0
                ? ` +${extraConflictsCount}`
                : ""}
            </span>
          </p>
        ) : null}

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {isPendingUpdate ? (
            isCancel ? (
              <span className="rounded-full bg-(--do-nhat) px-2 py-0.5 text-[10px] font-bold text-(--do)">
                Báo hủy
              </span>
            ) : (
              <span className="rounded-full bg-(--muc-nhat) px-2 py-0.5 text-[10px] font-bold text-(--muc)">
                Bản cập nhật
              </span>
            )
          ) : item.isCancelled ? (
            <span className="rounded-full bg-(--do-nhat) px-2 py-0.5 text-[10px] font-bold text-(--do)">
              Báo hủy
            </span>
          ) : item.draftChangeNote ? (
            <span className="rounded-full bg-(--da) px-2 py-0.5 text-[10px] font-bold text-(--vien-nhap)">
              {item.draftChangeNote}
            </span>
          ) : null}

          {hasConflicts ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-(--do-nhat) px-2 py-0.5 text-[10px] font-bold text-(--do)">
              {item.conflicts.length > 1
                ? `Xung đột (${item.conflicts.length})`
                : "Xung đột"}
            </span>
          ) : null}
          <span className="rounded-full bg-(--ban) px-2 py-0.5 text-[10px] font-semibold text-(--chi)">
            AI đề xuất
          </span>
          {item.citations.length > 1 ? (
            <span className="rounded-full bg-(--dai) px-2 py-0.5 text-[10px] font-semibold text-(--chu)">
              {item.citations.length} trích dẫn
            </span>
          ) : null}
          {item.isRecurring ? (
            <span className="rounded-full bg-(--da) px-2 py-0.5 text-[10px] font-semibold text-(--vien-nhap)">
              Lịch lặp
            </span>
          ) : null}
          {!item.canApprove ? (
            <span className="text-[11px] font-semibold text-(--vien-nhap)">
              {item.missingReason}
            </span>
          ) : item.needsReview && !isPendingUpdate ? (
            <span className="text-[11px] font-semibold text-(--vien-nhap)">
              Cần xem lại
            </span>
          ) : null}
        </div>
      </button>
    </li>
  );
}

function EditDraftForm({
  item,
  busy,
  onSave,
  onCancel,
}: {
  item: ScheduleItemView;
  busy: boolean;
  onSave: (patch: EditScheduleItemPatch) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(item.title);
  const [course, setCourse] = useState(item.course ?? "");
  const [kind, setKind] = useState<ScheduleKind>(item.kind);
  const [date, setDate] = useState(item.date ?? "");
  const [startTime, setStartTime] = useState(item.startTime ?? "");
  const [endTime, setEndTime] = useState(item.endTime ?? "");
  const [location, setLocation] = useState(item.location ?? "");
  const [priority, setPriority] = useState<PriorityLevel>(item.priority);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError("Tiêu đề mục lịch không được để trống.");
      return;
    }

    if (kind === "event") {
      if (endTime && !startTime) {
        setFormError("Cần điền giờ bắt đầu trước khi đặt giờ kết thúc.");
        return;
      }
      if (startTime && endTime && endTime <= startTime) {
        setFormError("Giờ kết thúc phải sau giờ bắt đầu.");
        return;
      }
    }

    setFormError(null);
    const err = await onSave({
      title: trimmedTitle,
      course: course.trim() ? course.trim() : null,
      kind,
      date: date ? date : null,
      startTime: startTime ? startTime : null,
      endTime: kind === "deadline" ? null : endTime ? endTime : null,
      location: location.trim() ? location.trim() : null,
      priority,
    });

    if (err) {
      setFormError(err);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-3 border-t border-(--ke) pt-3">
      <div>
        <label
          htmlFor={`edit-title-${item.id}`}
          className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
        >
          Tiêu đề
        </label>
        <input
          id={`edit-title-${item.id}`}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-2.5 py-1.5 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor={`edit-kind-${item.id}`}
            className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
          >
            Loại mục lịch
          </label>
          <select
            id={`edit-kind-${item.id}`}
            value={kind}
            onChange={(e) => setKind(e.target.value as ScheduleKind)}
            className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-2.5 py-1.5 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
          >
            <option value="event">Sự kiện</option>
            <option value="deadline">Deadline</option>
          </select>
        </div>

        <div>
          <label
            htmlFor={`edit-priority-${item.id}`}
            className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
          >
            Mức ưu tiên
          </label>
          <select
            id={`edit-priority-${item.id}`}
            value={priority}
            onChange={(e) => setPriority(e.target.value as PriorityLevel)}
            className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-2.5 py-1.5 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
          >
            {PRIORITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label
          htmlFor={`edit-course-${item.id}`}
          className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
        >
          Môn học
        </label>
        <input
          id={`edit-course-${item.id}`}
          type="text"
          value={course}
          onChange={(e) => setCourse(e.target.value)}
          placeholder="Không bắt buộc"
          className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-2.5 py-1.5 text-sm text-(--chu) placeholder:text-(--chi)/60 focus:border-(--muc) focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor={`edit-date-${item.id}`}
          className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
        >
          Ngày
        </label>
        <input
          id={`edit-date-${item.id}`}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-2.5 py-1.5 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
        />
      </div>

      <div className={kind === "event" ? "grid grid-cols-2 gap-2.5" : ""}>
        <div>
          <label
            htmlFor={`edit-start-${item.id}`}
            className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
          >
            {kind === "deadline" ? "Giờ (không bắt buộc)" : "Giờ bắt đầu"}
          </label>
          <input
            id={`edit-start-${item.id}`}
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-2.5 py-1.5 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
          />
        </div>

        {kind === "event" ? (
          <div>
            <label
              htmlFor={`edit-end-${item.id}`}
              className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
            >
              Giờ kết thúc
            </label>
            <input
              id={`edit-end-${item.id}`}
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-2.5 py-1.5 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
            />
          </div>
        ) : null}
      </div>

      <div>
        <label
          htmlFor={`edit-location-${item.id}`}
          className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
        >
          Địa điểm
        </label>
        <input
          id={`edit-location-${item.id}`}
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Phòng học, hội trường hoặc link họp"
          className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-2.5 py-1.5 text-sm text-(--chu) placeholder:text-(--chi)/60 focus:border-(--muc) focus:outline-none"
        />
      </div>

      {formError ? (
        <div
          role="alert"
          className="rounded-lg bg-(--do-nhat) px-3 py-2 text-xs font-medium text-(--do)"
        >
          {formError}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-(--muc) px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Đang lưu..." : "Lưu thay đổi"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="rounded-full border border-(--ke) bg-(--giay) px-3.5 py-1.5 text-xs font-semibold text-(--chu) hover:bg-(--ban)"
        >
          Hủy
        </button>
      </div>
    </form>
  );
}

function DraftDetail({
  item,
  busy,
  splittingCitationId,
  onBack,
  onApprove,
  onEdit,
  onDismiss,
  onSplitCitation,
}: {
  item: ScheduleItemView;
  busy: boolean;
  splittingCitationId: string | null;
  onBack: () => void;
  onApprove: () => void;
  onEdit: (patch: EditScheduleItemPatch) => Promise<string | null>;
  onDismiss: () => void;
  onSplitCitation: (citationId: string) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const isPendingUpdate =
    item.status === "approved" && Boolean(item.pendingUpdate);
  const updateComparison = isPendingUpdate
    ? getPendingUpdateComparison(item)
    : null;
  const isCancelUpdate = Boolean(updateComparison?.isCancellation);

  const kindLabel = isPendingUpdate
    ? isCancelUpdate
      ? "Báo hủy"
      : "Bản cập nhật"
    : item.kind === "deadline"
      ? "Deadline mới"
      : "Sự kiện mới";

  const editButtonLabel = !item.canApprove
    ? item.missingFields.includes("date") &&
      !item.missingFields.includes("startTime")
      ? "Chọn ngày"
      : "Điền phần thiếu"
    : "Sửa";

  const approveButtonLabel = isPendingUpdate
    ? isCancelUpdate
      ? "Duyệt báo hủy"
      : "Duyệt thay đổi"
    : item.isCancelled
      ? "Duyệt báo hủy"
      : "Duyệt";

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={onBack}
        className="self-start text-xs font-semibold text-(--muc) hover:underline"
      >
        ← Tất cả việc chờ duyệt
      </button>

      <article
        className={`rounded-lg border ${
          isCancelUpdate || item.isCancelled
            ? "border-(--do)/60"
            : "border-(--ke)"
        } bg-(--giay) p-4`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {isPendingUpdate ? (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  isCancelUpdate
                    ? "bg-(--do-nhat) text-(--do)"
                    : "bg-(--muc-nhat) text-(--muc)"
                }`}
              >
                {kindLabel}
              </span>
            ) : item.isCancelled ? (
              <span className="rounded-full bg-(--do-nhat) px-2.5 py-0.5 text-[11px] font-bold text-(--do)">
                Báo hủy
              </span>
            ) : item.draftChangeNote ? (
              <span className="rounded-full bg-(--da) px-2.5 py-0.5 text-[11px] font-bold text-(--vien-nhap)">
                {item.draftChangeNote}
              </span>
            ) : null}
            <span className="text-xs font-semibold text-(--chi)">
              {isPendingUpdate ? "AI đề xuất" : `${kindLabel}, AI đề xuất`}
            </span>
          </div>
          <span className="rounded-full bg-(--ban) px-2.5 py-0.5 text-[11px] font-semibold text-(--chu)">
            {PRIORITY_LABELS[item.priority]}
          </span>
        </div>

        <h3
          className={`mt-2 text-lg font-bold leading-snug text-(--chu) ${
            isCancelUpdate || item.isCancelled ? "line-through opacity-80" : ""
          }`}
        >
          {item.title}
        </h3>

        {isEditing ? (
          <EditDraftForm
            item={item}
            busy={busy}
            onSave={async (patch) => {
              const err = await onEdit(patch);
              if (!err) {
                setIsEditing(false);
              }
              return err;
            }}
            onCancel={() => setIsEditing(false)}
          />
        ) : (
          <>
            {item.course ? (
              <p className="mt-0.5 text-xs font-medium text-(--chi)">
                Môn học: <span className="text-(--chu)">{item.course}</span>
              </p>
            ) : null}

            {/* Pending Update / Cancellation Old -> New Comparison Block */}
            {isPendingUpdate && updateComparison ? (
              <div className="mt-3 space-y-2.5 border-t border-(--ke) pt-3 text-sm">
                {updateComparison.isCancellation ? (
                  <div
                    role="status"
                    className="rounded-lg border border-(--do)/40 bg-(--do-nhat) p-3 text-xs"
                  >
                    <p className="font-bold text-(--do)">Báo hủy sự kiện</p>
                    <p className="mt-1 text-(--chi) line-through">
                      {updateComparison.oldTime}
                      {updateComparison.oldLocation
                        ? ` · ${updateComparison.oldLocation}`
                        : ""}
                    </p>
                    <p className="mt-1 font-semibold text-(--do)">
                      Không diễn ra — sau khi duyệt sẽ giữ gạch ngang với nhãn
                      “đã hủy” trên Lịch chính thức.
                    </p>
                  </div>
                ) : (
                  <dl className="space-y-2.5">
                    {/* Time row (old -> new if changed, else official time) */}
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-xs text-(--chi)">Thời gian</dt>
                      <dd className="text-right">
                        {updateComparison.timeChanged ? (
                          <div className="flex flex-col items-end">
                            <span className="text-xs text-(--chi) line-through">
                              {updateComparison.oldTime}
                            </span>
                            <span className="text-sm font-bold text-(--muc)">
                              → {updateComparison.newTime}
                            </span>
                          </div>
                        ) : (
                          <span className="font-semibold text-(--chu)">
                            {updateComparison.oldTime}
                          </span>
                        )}
                      </dd>
                    </div>

                    {/* Location row (old -> new if changed, else official location if present) */}
                    {updateComparison.locationChanged ||
                    updateComparison.oldLocation ? (
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-xs text-(--chi)">Địa điểm</dt>
                        <dd className="text-right">
                          {updateComparison.locationChanged ? (
                            <div className="flex flex-col items-end">
                              <span className="text-xs text-(--chi) line-through">
                                {updateComparison.oldLocation ?? "Chưa rõ"}
                              </span>
                              <span className="text-sm font-bold text-(--muc)">
                                → {updateComparison.newLocation}
                              </span>
                            </div>
                          ) : (
                            <span className="font-medium text-(--chu)">
                              {updateComparison.oldLocation}
                            </span>
                          )}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                )}

                <p className="text-[11px] leading-relaxed text-(--chi)">
                  Lịch chính thức vẫn giữ nguyên cho đến khi bạn duyệt. Chỉ các
                  trường thay đổi trong bản cập nhật này sẽ được áp dụng.
                </p>
              </div>
            ) : (
              <dl className="mt-3 space-y-2 border-t border-(--ke) pt-3 text-sm">
                {item.isCancelled ? (
                  <div className="rounded-lg border border-(--do)/40 bg-(--do-nhat) p-2.5 text-xs font-semibold text-(--do)">
                    Thông báo mới đã báo hủy mục lịch nháp này.
                  </div>
                ) : null}
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-xs text-(--chi)">Thời gian</dt>
                  <dd className="text-right font-semibold text-(--chu)">
                    {item.displayTime}
                  </dd>
                </div>
                {item.location ? (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs text-(--chi)">Địa điểm</dt>
                    <dd className="text-right font-medium text-(--chu)">
                      {item.location}
                    </dd>
                  </div>
                ) : null}
                {item.isRecurring ? (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs text-(--chi)">Chu kỳ</dt>
                    <dd className="text-right font-semibold text-(--vien-nhap)">
                      Lịch lặp (chỉ sự kiện sắp tới gần nhất)
                    </dd>
                  </div>
                ) : null}
              </dl>
            )}

            {item.conflicts.length > 0 ? (
              <div
                role="alert"
                aria-label="Cảnh báo xung đột"
                className="mt-3 rounded-lg border border-(--do)/35 bg-(--do-nhat) p-3 text-xs text-(--chu)"
              >
                <div className="flex items-center gap-1.5 font-bold text-(--do)">
                  <WarningIcon className="h-4 w-4 shrink-0" />
                  <span>
                    {item.conflicts.length === 1
                      ? "Xung đột với 1 sự kiện khác"
                      : `Xung đột với ${item.conflicts.length} sự kiện khác`}
                  </span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {item.conflicts.map((conflict) => (
                    <li
                      key={conflict.itemId}
                      className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 rounded-md bg-(--giay)/85 px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-(--chu)">
                          {conflict.title}
                        </span>
                        <span className="ml-1.5 text-[11px] font-semibold text-(--do)">
                          {conflict.displayTime}
                        </span>
                      </div>
                      <span className="shrink-0 rounded-full bg-(--ban) px-2 py-0.5 text-[10px] font-semibold text-(--chi)">
                        {formatConflictStatusLabel(conflict.status)}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-(--chi)">
                  Bạn vẫn có thể bấm{" "}
                  <strong className="text-(--chu)">Duyệt</strong>, hoặc bấm{" "}
                  <strong className="text-(--chu)">Sửa</strong> để đổi giờ.
                </p>
              </div>
            ) : null}

            {!item.canApprove && item.missingReason ? (
              <div
                role="status"
                className="mt-3 flex items-start gap-2 rounded-lg border border-dashed border-(--vien-nhap) bg-(--da) p-3 text-xs text-(--chu)"
              >
                <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-(--vien-nhap)" />
                <div>
                  <p className="font-bold text-(--vien-nhap)">Chưa thể duyệt</p>
                  <p className="mt-0.5">{item.missingReason}</p>
                </div>
              </div>
            ) : null}

            {!isPendingUpdate && item.needsReview && item.reviewReasons.length > 0 ? (
              <div className="mt-3 rounded-lg bg-(--da) p-3 text-xs text-(--chu)">
                <p className="font-bold text-(--vien-nhap)">Cần xem lại</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  {item.reviewReasons.map((reason) => (
                    <li key={reason}>{REVIEW_REASON_LABELS[reason]}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-(--ke) pt-3.5">
              <button
                type="button"
                disabled={!item.canApprove || busy}
                onClick={onApprove}
                title={
                  item.canApprove
                    ? approveButtonLabel
                    : item.missingReason
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 ${
                  isCancelUpdate ? "bg-(--do)" : "bg-(--muc)"
                }`}
              >
                {!item.canApprove ? (
                  <LockIcon className="h-3.5 w-3.5" />
                ) : (
                  <CheckIcon className="h-3.5 w-3.5" />
                )}
                <span>{busy ? "Đang xử lý..." : approveButtonLabel}</span>
              </button>

              {!isPendingUpdate ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setIsEditing(true)}
                  className="rounded-full border border-(--muc) bg-(--giay) px-3.5 py-1.5 text-xs font-semibold text-(--muc) transition-colors hover:bg-(--muc-nhat)"
                >
                  {editButtonLabel}
                </button>
              ) : null}

              <button
                type="button"
                disabled={busy}
                onClick={onDismiss}
                className="ml-auto rounded-full px-2.5 py-1.5 text-xs font-semibold text-(--chi) transition-colors hover:bg-(--ban) hover:text-(--chu)"
              >
                {isPendingUpdate ? "Giữ như cũ" : "Bỏ qua"}
              </button>
            </div>
          </>
        )}
      </article>

      <section aria-label="Trích dẫn thông báo gốc" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-(--chi)">
            Trích dẫn ({item.citations.length})
          </h4>
          {item.citations.length >= 2 ? (
            <span className="text-[11px] text-(--chi)">
              Gộp từ {item.citations.length} thông báo
            </span>
          ) : null}
        </div>

        {item.citations.map((citation) => {
          const citationKey = citation.id ?? citation.noticeKey;
          const isSplittingThis = splittingCitationId === citationKey;
          const canSplit = item.citations.length >= 2;

          return (
            <div
              key={citationKey}
              className="rounded-lg border border-(--ke) bg-(--giay) p-4 text-xs"
            >
              {citation.quote ? (
                <blockquote className="border-l-2 border-(--vien-nhap) pl-3 text-sm leading-relaxed text-(--chu)">
                  “{citation.quote}”
                </blockquote>
              ) : (
                <p className="rounded-md bg-(--da)/60 px-3 py-2 text-xs text-(--vien-nhap)">
                  Không hiển thị câu trích dẫn vì không khớp nguyên văn trong
                  thông báo gốc.
                </p>
              )}

              <dl className="mt-3 space-y-1 text-(--chi)">
                <div className="flex justify-between gap-2">
                  <dt>Nguồn</dt>
                  <dd className="font-semibold text-(--chu)">
                    {formatSourceLabel(citation.source, citation.viaQuickPaste)}
                  </dd>
                </div>
                {citation.sender ? (
                  <div className="flex justify-between gap-2">
                    <dt>Người gửi</dt>
                    <dd className="font-medium text-(--chu)">
                      {citation.sender}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-2">
                  <dt>Gửi lúc</dt>
                  <dd className="font-medium text-(--chu)">
                    {formatVietnamTimestamp(citation.sentAt)}
                  </dd>
                </div>
              </dl>

              {citation.webUrl || canSplit ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-(--ke) pt-2.5">
                  {citation.webUrl ? (
                    <a
                      href={citation.webUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-(--muc) hover:underline"
                    >
                      <span>
                        {citation.source === "gmail"
                          ? "Mở thư gốc trong Gmail"
                          : "Mở thư gốc"}
                      </span>
                      <span aria-hidden="true">↗</span>
                    </a>
                  ) : (
                    <span />
                  )}

                  {canSplit ? (
                    <button
                      type="button"
                      disabled={busy || Boolean(splittingCitationId)}
                      onClick={() => onSplitCitation(citationKey)}
                      title="Tách thông báo này ra thành một mục nháp riêng"
                      className="rounded-full border border-(--vien-nhap) bg-(--ban) px-3 py-1 text-[11px] font-semibold text-(--chu) transition-colors hover:border-(--muc) hover:bg-(--muc-nhat) hover:text-(--muc) disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSplittingThis ? "Đang tách..." : "Tách"}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </section>
    </div>
  );
}

export function DraftSidebar({
  draftItems,
  ignoredItems = [],
  selectedItemId,
  onSelectItem,
  onScheduleUpdated,
  mobileOpen = false,
  onCloseMobile,
  emptyActionHref = "/dan-nhanh",
  emptyActionLabel = "Mở Dán nhanh",
}: DraftSidebarProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [ignoredOpen, setIgnoredOpen] = useState(true);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [splittingCitationId, setSplittingCitationId] = useState<string | null>(
    null
  );
  const [notice, setNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const activeSelectedId =
    selectedItemId !== undefined ? selectedItemId : internalSelectedId;
  const setSelectedId = (id: string | null) => {
    if (onSelectItem) {
      onSelectItem(id);
    } else {
      setInternalSelectedId(id);
    }
  };

  const selectedItem = activeSelectedId
    ? draftItems.find((item) => item.id === activeSelectedId) ?? null
    : null;

  const seenAttemptedRef = useRef<Set<string>>(new Set());
  const onScheduleUpdatedRef = useRef(onScheduleUpdated);
  useEffect(() => {
    onScheduleUpdatedRef.current = onScheduleUpdated;
  });

  useEffect(() => {
    if (!selectedItem || !selectedItem.isNew) return;
    const seenKey = `${selectedItem.id}:${selectedItem.updatedAt}`;
    if (seenAttemptedRef.current.has(seenKey)) return;
    seenAttemptedRef.current.add(seenKey);

    void markItemSeenApi(selectedItem.id).then((res) => {
      if (res.ok) {
        onScheduleUpdatedRef.current?.(res.scheduleView);
      }
    });
  }, [selectedItem]);

  function pickNextSelection(removedId: string, nextDrafts: ScheduleItemView[]) {
    if (activeSelectedId !== removedId) return;
    const oldIdx = draftItems.findIndex((item) => item.id === removedId);
    const nextCandidate =
      nextDrafts[oldIdx] ?? nextDrafts[oldIdx - 1] ?? null;
    setSelectedId(nextCandidate ? nextCandidate.id : null);
  }

  async function handleApprove(itemId: string) {
    if (busyItemId) return;
    const targetBefore = draftItems.find((i) => i.id === itemId);
    const wasPendingUpdate =
      targetBefore?.status === "approved" && Boolean(targetBefore.pendingUpdate);
    const wasCancelUpdate = targetBefore?.pendingUpdate?.isCancelled === true;

    setBusyItemId(itemId);
    setNotice(null);
    const res = await approveItemApi(itemId);
    setBusyItemId(null);

    if (!res.ok) {
      setNotice({ tone: "error", text: res.error });
      return;
    }

    onScheduleUpdated?.(res.scheduleView);
    pickNextSelection(itemId, res.scheduleView.draftItems);
    setNotice({
      tone: "success",
      text: wasPendingUpdate
        ? wasCancelUpdate
          ? `Đã duyệt báo hủy “${res.item.title}”.`
          : `Đã duyệt bản cập nhật cho “${res.item.title}”.`
        : `Đã duyệt “${res.item.title}” vào Lịch chính thức.`,
    });
  }

  async function handleEdit(
    itemId: string,
    patch: EditScheduleItemPatch
  ): Promise<string | null> {
    if (busyItemId) return "Đang xử lý yêu cầu trước đó.";
    setBusyItemId(itemId);
    setNotice(null);
    const res = await editItemApi(itemId, patch);
    setBusyItemId(null);

    if (!res.ok) {
      return res.error;
    }

    onScheduleUpdated?.(res.scheduleView);
    setNotice({
      tone: "success",
      text: `Đã lưu thay đổi cho “${res.item.title}”.`,
    });
    return null;
  }

  async function handleDismiss(itemId: string) {
    if (busyItemId) return;
    const targetBefore = draftItems.find((i) => i.id === itemId);
    const wasPendingUpdate =
      targetBefore?.status === "approved" && Boolean(targetBefore.pendingUpdate);

    setBusyItemId(itemId);
    setNotice(null);
    const res = await dismissItemApi(itemId);
    setBusyItemId(null);

    if (!res.ok) {
      setNotice({ tone: "error", text: res.error });
      return;
    }

    onScheduleUpdated?.(res.scheduleView);
    pickNextSelection(itemId, res.scheduleView.draftItems);
    if (!wasPendingUpdate) {
      setIgnoredOpen(true);
    }
    setNotice({
      tone: "success",
      text: wasPendingUpdate
        ? `Đã giữ như cũ cho “${res.item.title}”. Lịch chính thức không đổi.`
        : `Đã bỏ qua “${res.item.title}”. Bạn có thể khôi phục trong mục Đã bỏ qua.`,
    });
  }

  async function handleRestore(itemId: string) {
    if (busyItemId) return;
    setBusyItemId(itemId);
    setNotice(null);
    const res = await restoreItemApi(itemId);
    setBusyItemId(null);

    if (!res.ok) {
      setNotice({ tone: "error", text: res.error });
      return;
    }

    onScheduleUpdated?.(res.scheduleView);
    setNotice({
      tone: "success",
      text: `Đã khôi phục “${res.item.title}” về Lịch nháp.`,
    });
  }

  async function handleSplitCitation(itemId: string, citationId: string) {
    if (busyItemId || splittingCitationId) return;
    setBusyItemId(itemId);
    setSplittingCitationId(citationId);
    setNotice(null);
    const res = await splitCitationApi(itemId, citationId);
    setBusyItemId(null);
    setSplittingCitationId(null);

    if (!res.ok) {
      setNotice({ tone: "error", text: res.error });
      return;
    }

    onScheduleUpdated?.(res.scheduleView);
    setNotice({
      tone: "success",
      text: `Đã tách thành mục nháp mới “${res.newItem.title}”. Lần sau thông báo này sẽ không bị gộp lại.`,
    });
  }

  const normalizedQuery = normalizeSearch(searchQuery);
  const matchesQuery = (item: ScheduleItemView) => {
    if (!normalizedQuery) return true;
    const haystack = normalizeSearch(
      `${item.title} ${item.course ?? ""} ${item.location ?? ""}`
    );
    return haystack.includes(normalizedQuery);
  };

  const filteredItems = draftItems.filter(matchesQuery);
  const filteredIgnored = ignoredItems.filter(matchesQuery);

  const undatedItems = filteredItems.filter(
    (item) => !(item.pendingUpdate?.date ?? item.date)
  );
  const datedItems = filteredItems.filter((item) =>
    Boolean(item.pendingUpdate?.date ?? item.date)
  );

  return (
    <aside
      aria-label="Lịch nháp"
      className={`${
        mobileOpen
          ? "fixed inset-0 z-40 flex md:left-auto md:w-[23rem] md:shadow-xl"
          : "hidden"
      } flex-col overflow-y-auto border-l border-(--ke) bg-(--ban) px-4 py-4 xl:static xl:flex xl:w-[22.5rem] xl:shrink-0 xl:shadow-none`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-(--chu)">Lịch nháp</h2>
          <span className="rounded-full bg-(--muc-nhat) px-2 py-0.5 text-xs font-semibold text-(--muc)">
            {draftItems.length}
          </span>
        </div>

        {onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-full border border-(--ke) bg-(--giay) px-3 py-1 text-xs font-medium text-(--chu) xl:hidden"
          >
            ← Đóng
          </button>
        ) : null}
      </div>

      {notice ? (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={`mb-3 flex items-start justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
            notice.tone === "error"
              ? "bg-(--do-nhat) text-(--do)"
              : "bg-(--muc-nhat) text-(--chu)"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Đóng thông báo"
            className="shrink-0 font-bold opacity-70 hover:opacity-100"
          >
            ×
          </button>
        </div>
      ) : null}

      {selectedItem ? (
        <DraftDetail
          key={selectedItem.id}
          item={selectedItem}
          busy={busyItemId === selectedItem.id}
          splittingCitationId={splittingCitationId}
          onBack={() => setSelectedId(null)}
          onApprove={() => void handleApprove(selectedItem.id)}
          onEdit={(patch) => handleEdit(selectedItem.id, patch)}
          onDismiss={() => void handleDismiss(selectedItem.id)}
          onSplitCitation={(citationId) =>
            void handleSplitCitation(selectedItem.id, citationId)
          }
        />
      ) : (
        <>
          {draftItems.length > 0 || ignoredItems.length > 0 ? (
            <div className="mb-3">
              <label htmlFor="draft-search" className="sr-only">
                Tìm trong Lịch nháp
              </label>
              <input
                id="draft-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm trong Lịch nháp..."
                className="w-full rounded-full border border-(--ke) bg-(--giay) px-3.5 py-2 text-xs text-(--chu) placeholder:text-(--chi) focus:border-(--muc) focus:outline-none"
              />
            </div>
          ) : null}

          {draftItems.length === 0 ? (
            <div className="rounded-lg border-[1.5px] border-dashed border-(--vien-nhap) bg-(--nhap)/35 p-4">
              <p className="text-sm font-semibold text-(--chu)">
                Chưa có mục lịch chờ duyệt
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-(--chi)">
                Mọi sự kiện và deadline trích xuất từ thông báo sẽ xuất hiện ở
                đây kèm trích dẫn nguyên văn để bạn kiểm tra trước khi duyệt vào
                Lịch chính thức.
              </p>
              {emptyActionHref ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href={emptyActionHref}
                    className="inline-flex items-center justify-center rounded-full bg-(--muc) px-3.5 py-1.5 text-xs font-semibold text-white"
                  >
                    {emptyActionLabel}
                  </Link>
                </div>
              ) : null}
            </div>
          ) : filteredItems.length === 0 ? (
            <p className="rounded-lg border border-(--ke) bg-(--giay) p-4 text-xs text-(--chi)">
              Không tìm thấy mục lịch chờ duyệt nào khớp từ khóa.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {undatedItems.length > 0 ? (
                <section aria-label="Nhóm Chưa có ngày" className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-(--vien-nhap)">
                    Chưa có ngày ({undatedItems.length})
                  </h3>
                  <ul className="space-y-2">
                    {undatedItems.map((item) => (
                      <DraftRow
                        key={item.id}
                        item={item}
                        busy={busyItemId === item.id}
                        onSelect={() => setSelectedId(item.id)}
                        onQuickApprove={() => void handleApprove(item.id)}
                      />
                    ))}
                  </ul>
                </section>
              ) : null}

              {datedItems.length > 0 ? (
                <section aria-label="Nhóm Chờ duyệt" className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-(--chi)">
                    Chờ duyệt ({datedItems.length})
                  </h3>
                  <ul className="space-y-2">
                    {datedItems.map((item) => (
                      <DraftRow
                        key={item.id}
                        item={item}
                        busy={busyItemId === item.id}
                        onSelect={() => setSelectedId(item.id)}
                        onQuickApprove={() => void handleApprove(item.id)}
                      />
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          )}

          {ignoredItems.length > 0 ? (
            <section
              aria-label="Danh sách Đã bỏ qua"
              className="mt-5 border-t border-(--ke) pt-4"
            >
              <button
                type="button"
                aria-expanded={ignoredOpen}
                onClick={() => setIgnoredOpen((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold uppercase tracking-wide text-(--chi) hover:text-(--chu)"
              >
                <span>Đã bỏ qua ({ignoredItems.length})</span>
                <ChevronIcon open={ignoredOpen} />
              </button>

              {ignoredOpen ? (
                filteredIgnored.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-(--ke) bg-(--giay) p-3 text-xs text-(--chi)">
                    Không có mục đã bỏ qua nào khớp từ khóa.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-(--ke) overflow-hidden rounded-lg border border-(--ke) bg-(--giay)">
                    {filteredIgnored.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-(--chi)">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-(--chi)/80">
                            {item.displayTime}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyItemId === item.id}
                          onClick={() => void handleRestore(item.id)}
                          className="shrink-0 font-semibold text-(--muc) underline underline-offset-4 hover:opacity-80 disabled:opacity-50"
                        >
                          {busyItemId === item.id ? "Đang khôi phục..." : "Khôi phục"}
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </aside>
  );
}
