"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatScheduleDisplayTime } from "@/core/rules";
import { formatVietnamTimestamp } from "@/core/time";
import type {
  EditScheduleItemPatch,
  PriorityLevel,
  ReviewReason,
  ScheduleItemView,
  ScheduleKind,
  ScheduleStatus,
  SourcePlatform,
} from "@/core/types";

export interface OfficialItemModalProps {
  item: ScheduleItemView;
  busy: boolean;
  onClose: () => void;
  onEdit: (patch: EditScheduleItemPatch) => Promise<string | null>;
  onRemove: () => Promise<string | null>;
}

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

const REVIEW_REASON_LABELS: Record<ReviewReason, string> = {
  missing_date: "Chưa có ngày cụ thể",
  missing_start_time: "Chưa rõ giờ bắt đầu",
  missing_end_time: "Chưa rõ giờ kết thúc",
  missing_location: "Chưa rõ địa điểm",
  quote_unverified:
    "Câu trích dẫn không khớp nguyên văn thông báo gốc nên đã bị ẩn",
  recurring_next_only:
    "Lịch lặp — chỉ tạo sự kiện sắp tới gần nhất, các lần sau chưa có trên lịch",
};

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

function WarningIcon({ className = "h-4 w-4" }: { className?: string }) {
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

export function OfficialItemModal({
  item,
  busy,
  onClose,
  onEdit,
  onRemove,
}: OfficialItemModalProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [title, setTitle] = useState(item.title);
  const [course, setCourse] = useState(item.course ?? "");
  const [kind, setKind] = useState<ScheduleKind>(item.kind);
  const [date, setDate] = useState(item.date ?? "");
  const [startTime, setStartTime] = useState(item.startTime ?? "");
  const [endTime, setEndTime] = useState(item.endTime ?? "");
  const [location, setLocation] = useState(item.location ?? "");
  const [priority, setPriority] = useState<PriorityLevel>(item.priority);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [busy, onClose]);

  function openEditMode() {
    setTitle(item.title);
    setCourse(item.course ?? "");
    setKind(item.kind);
    setDate(item.date ?? "");
    setStartTime(item.startTime ?? "");
    setEndTime(item.endTime ?? "");
    setLocation(item.location ?? "");
    setPriority(item.priority);
    setConfirmRemove(false);
    setActionError(null);
    setIsEditing(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (busy) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setActionError("Tiêu đề mục lịch không được để trống.");
      return;
    }
    if (!date) {
      setActionError("Mục trong Lịch chính thức không thể bỏ trống ngày.");
      return;
    }
    if (kind === "event") {
      if (!startTime) {
        setActionError("Sự kiện trong Lịch chính thức cần có giờ bắt đầu.");
        return;
      }
      if (endTime && endTime <= startTime) {
        setActionError("Giờ kết thúc phải sau giờ bắt đầu.");
        return;
      }
    }

    setActionError(null);
    const err = await onEdit({
      title: trimmedTitle,
      course: course.trim() ? course.trim() : null,
      kind,
      date,
      startTime: startTime ? startTime : null,
      endTime: kind === "deadline" ? null : endTime ? endTime : null,
      location: location.trim() ? location.trim() : null,
      priority,
    });
    if (err) {
      setActionError(err);
      return;
    }
    setIsEditing(false);
  }

  async function handleConfirmRemove() {
    if (busy) return;
    setActionError(null);
    const err = await onRemove();
    if (err) {
      setActionError(err);
    }
  }

  const kindLabel =
    item.kind === "deadline" ? "Deadline chính thức" : "Sự kiện chính thức";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={`official-modal-title-${item.id}`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-(--ke) bg-(--giay) shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-(--ke) bg-(--ban) px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-(--muc) px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {kindLabel}
              </span>
              <span className="rounded-full bg-(--dai) px-2.5 py-0.5 text-[11px] font-semibold text-(--chu)">
                {PRIORITY_LABELS[item.priority]}
              </span>
              {item.conflicts.length > 0 ? (
                <span className="rounded-full bg-(--do-nhat) px-2.5 py-0.5 text-[11px] font-bold text-(--do)">
                  {item.conflicts.length > 1
                    ? `Xung đột (${item.conflicts.length})`
                    : "Xung đột"}
                </span>
              ) : null}
              {item.isCancelled ? (
                <span className="rounded-full bg-(--do-nhat) px-2.5 py-0.5 text-[11px] font-semibold text-(--do)">
                  đã hủy
                </span>
              ) : item.isPast ? (
                <span className="rounded-full bg-(--qua) px-2.5 py-0.5 text-[11px] font-semibold text-(--chi)">
                  Đã qua
                </span>
              ) : null}
            </div>
            <h3
              id={`official-modal-title-${item.id}`}
              className={`mt-2 text-lg font-bold leading-snug text-(--chu) ${
                item.isCancelled ? "line-through opacity-75" : ""
              }`}
            >
              {item.title}
            </h3>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng chi tiết mục lịch chính thức"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-(--ke) bg-(--giay) text-sm font-bold text-(--chi) hover:text-(--chu) disabled:opacity-50"
          >
            ×
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {actionError ? (
            <div
              role="alert"
              className="mb-3 rounded-lg bg-(--do-nhat) px-3 py-2 text-xs font-medium text-(--do)"
            >
              {actionError}
            </div>
          ) : null}

          {isEditing ? (
            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label
                  htmlFor={`official-edit-title-${item.id}`}
                  className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
                >
                  Tiêu đề
                </label>
                <input
                  id={`official-edit-title-${item.id}`}
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-3 py-2 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={`official-edit-kind-${item.id}`}
                    className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
                  >
                    Loại mục lịch
                  </label>
                  <select
                    id={`official-edit-kind-${item.id}`}
                    value={kind}
                    onChange={(e) => setKind(e.target.value as ScheduleKind)}
                    className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-3 py-2 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
                  >
                    <option value="event">Sự kiện</option>
                    <option value="deadline">Deadline</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`official-edit-priority-${item.id}`}
                    className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
                  >
                    Mức ưu tiên
                  </label>
                  <select
                    id={`official-edit-priority-${item.id}`}
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as PriorityLevel)
                    }
                    className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-3 py-2 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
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
                  htmlFor={`official-edit-course-${item.id}`}
                  className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
                >
                  Môn học
                </label>
                <input
                  id={`official-edit-course-${item.id}`}
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="Không bắt buộc"
                  className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-3 py-2 text-sm text-(--chu) placeholder:text-(--chi)/60 focus:border-(--muc) focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={`official-edit-date-${item.id}`}
                  className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
                >
                  Ngày
                </label>
                <input
                  id={`official-edit-date-${item.id}`}
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-3 py-2 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
                />
              </div>

              <div
                className={kind === "event" ? "grid grid-cols-2 gap-3" : ""}
              >
                <div>
                  <label
                    htmlFor={`official-edit-start-${item.id}`}
                    className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
                  >
                    {kind === "deadline"
                      ? "Giờ (không bắt buộc)"
                      : "Giờ bắt đầu"}
                  </label>
                  <input
                    id={`official-edit-start-${item.id}`}
                    type="time"
                    required={kind === "event"}
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-3 py-2 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
                  />
                </div>

                {kind === "event" ? (
                  <div>
                    <label
                      htmlFor={`official-edit-end-${item.id}`}
                      className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
                    >
                      Giờ kết thúc
                    </label>
                    <input
                      id={`official-edit-end-${item.id}`}
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-3 py-2 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
                    />
                  </div>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor={`official-edit-location-${item.id}`}
                  className="block text-[11px] font-bold uppercase tracking-wide text-(--chi)"
                >
                  Địa điểm
                </label>
                <input
                  id={`official-edit-location-${item.id}`}
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Phòng học, hội trường hoặc link họp"
                  className="mt-1 w-full rounded-lg border border-(--ke) bg-(--giay) px-3 py-2 text-sm text-(--chu) placeholder:text-(--chi)/60 focus:border-(--muc) focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-(--ke) pt-3">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-full bg-(--muc) px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? "Đang lưu..." : "Lưu thay đổi"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setActionError(null);
                    setIsEditing(false);
                  }}
                  className="rounded-full border border-(--ke) bg-(--giay) px-4 py-2 text-xs font-semibold text-(--chu) hover:bg-(--ban)"
                >
                  Quay lại
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {item.pendingUpdate ? (
                <div
                  role="status"
                  className={`rounded-lg border px-3 py-2.5 text-xs ${
                    item.pendingUpdate.isCancelled
                      ? "border-(--do)/40 bg-(--do-nhat) text-(--do)"
                      : "border-dashed border-(--vien-nhap) bg-(--da) text-(--chu)"
                  }`}
                >
                  <p className="font-bold">
                    {item.pendingUpdate.isCancelled
                      ? "Đang có báo hủy chờ duyệt trong Lịch nháp"
                      : "Đang có bản cập nhật chờ duyệt trong Lịch nháp"}
                  </p>
                  <p className="mt-0.5 opacity-90">
                    Lịch chính thức bên dưới vẫn giữ nguyên cho đến khi bạn duyệt
                    hoặc chọn “Giữ như cũ” ở cột Lịch nháp.
                  </p>
                </div>
              ) : null}

              <dl className="space-y-2 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-xs text-(--chi)">Thời gian</dt>
                  <dd className="text-right font-semibold text-(--chu)">
                    {formatScheduleDisplayTime({
                      kind: item.kind,
                      date: item.date,
                      startTime: item.startTime,
                      endTime: item.endTime,
                    })}
                  </dd>
                </div>
                {item.kind === "event" && !item.endTime ? (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs text-(--chi)">Ghi chú giờ</dt>
                    <dd className="text-right text-xs font-semibold text-(--vien-nhap)">
                      Chưa rõ giờ kết thúc
                    </dd>
                  </div>
                ) : null}
                {item.course ? (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs text-(--chi)">Môn học</dt>
                    <dd className="text-right font-medium text-(--chu)">
                      {item.course}
                    </dd>
                  </div>
                ) : null}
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
                    <dd className="text-right text-xs font-semibold text-(--vien-nhap)">
                      Lịch lặp (chỉ sự kiện sắp tới gần nhất)
                    </dd>
                  </div>
                ) : null}
              </dl>

              {item.conflicts.length > 0 ? (
                <div
                  role="alert"
                  aria-label="Cảnh báo xung đột"
                  className="rounded-lg border border-(--do)/35 bg-(--do-nhat) p-3 text-xs text-(--chu)"
                >
                  <div className="flex items-center gap-1.5 font-bold text-(--do)">
                    <WarningIcon className="h-4 w-4 shrink-0" />
                    <span>
                      {item.conflicts.length === 1
                        ? "Cảnh báo xung đột với 1 sự kiện khác"
                        : `Cảnh báo xung đột với ${item.conflicts.length} sự kiện khác`}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {item.conflicts.map((conflict) => (
                      <li
                        key={conflict.itemId}
                        className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 rounded-md bg-(--giay)/90 px-2.5 py-1.5"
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
                    Bạn có thể bấm <strong className="text-(--chu)">Sửa</strong>{" "}
                    để đổi giờ hoặc <strong className="text-(--chu)">Gỡ</strong>{" "}
                    mục lịch này để hết xung đột.
                  </p>
                </div>
              ) : null}

              {item.needsReview && item.reviewReasons.length > 0 ? (
                <div className="rounded-lg bg-(--da) p-3 text-xs text-(--chu)">
                  <p className="font-bold text-(--vien-nhap)">Cần xem lại</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {item.reviewReasons.map((reason) => (
                      <li key={reason}>{REVIEW_REASON_LABELS[reason]}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {confirmRemove ? (
                <div className="rounded-lg border border-(--do)/40 bg-(--do-nhat) p-3 text-xs text-(--chu)">
                  <p className="font-bold text-(--do)">
                    Gỡ mục lịch khỏi Lịch chính thức?
                  </p>
                  <p className="mt-1 leading-relaxed text-(--chu)">
                    Mục lịch sẽ rời khỏi Lịch chính thức và chuyển vào danh sách{" "}
                    <strong>Đã bỏ qua</strong>. Bạn có thể bấm{" "}
                    <strong>Khôi phục</strong> bất cứ lúc nào để đưa lại về Lịch
                    nháp.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirmRemove()}
                      className="rounded-full bg-(--do) px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {busy ? "Đang gỡ..." : "Xác nhận gỡ"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmRemove(false)}
                      className="rounded-full border border-(--ke) bg-(--giay) px-3.5 py-1.5 text-xs font-semibold text-(--chu)"
                    >
                      Quay lại
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 border-t border-(--ke) pt-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={openEditMode}
                    className="rounded-full bg-(--muc) px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmRemove(true)}
                    className="rounded-full border border-(--do) bg-(--giay) px-4 py-2 text-xs font-semibold text-(--do) transition-colors hover:bg-(--do-nhat) disabled:opacity-50"
                  >
                    Gỡ
                  </button>
                </div>
              )}

              {/* Citations */}
              {item.citations.length > 0 ? (
                <section
                  aria-label="Trích dẫn thông báo gốc"
                  className="space-y-2 border-t border-(--ke) pt-3"
                >
                  <h4 className="text-xs font-bold uppercase tracking-wide text-(--chi)">
                    Trích dẫn ({item.citations.length})
                  </h4>
                  {item.citations.map((citation) => (
                    <div
                      key={citation.noticeKey}
                      className="rounded-lg border border-(--ke) bg-(--ban)/45 p-3 text-xs"
                    >
                      {citation.quote ? (
                        <blockquote className="border-l-2 border-(--muc) pl-3 text-sm leading-relaxed text-(--chu)">
                          “{citation.quote}”
                        </blockquote>
                      ) : (
                        <p className="text-xs text-(--vien-nhap)">
                          Không hiển thị câu trích dẫn vì không khớp nguyên văn.
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-(--chi)">
                        <span>
                          <strong className="text-(--chu)">
                            {formatSourceLabel(
                              citation.source,
                              citation.viaQuickPaste
                            )}
                          </strong>
                          {citation.sender ? ` · ${citation.sender}` : ""}
                        </span>
                        <span>{formatVietnamTimestamp(citation.sentAt)}</span>
                      </div>
                      {citation.webUrl ? (
                        <a
                          href={citation.webUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block text-xs font-semibold text-(--muc) underline underline-offset-2"
                        >
                          Mở thư gốc ↗
                        </a>
                      ) : null}
                    </div>
                  ))}
                </section>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
