"use client";

import Link from "next/link";
import { useState } from "react";
import {
  formatVietnamDayMonth,
  formatVietnamTimestamp,
} from "@/core/time";
import type {
  PriorityLevel,
  ReviewReason,
  ScheduleItemView,
  SourcePlatform,
} from "@/core/types";

export interface DraftSidebarProps {
  draftItems: ScheduleItemView[];
  selectedItemId?: string | null;
  onSelectItem?: (itemId: string | null) => void;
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

function formatSourceLabel(source: SourcePlatform, viaQuickPaste: boolean): string {
  const base =
    source === "teams" ? "Teams" : source === "outlook" ? "Outlook" : "Gmail";
  return viaQuickPaste ? `${base} (dán nhanh)` : base;
}

function formatItemScheduleLine(item: ScheduleItemView): string {
  const effectiveDate = item.pendingUpdate?.date ?? item.date;
  const effectiveStart = item.pendingUpdate?.startTime ?? item.startTime;
  const effectiveEnd = item.pendingUpdate?.endTime ?? item.endTime;

  if (!effectiveDate) {
    return "Chưa có ngày";
  }

  const dayMonth = formatVietnamDayMonth(effectiveDate);
  if (item.kind === "deadline") {
    return effectiveStart ? `${effectiveStart}, ${dayMonth}` : `Trước ${dayMonth}`;
  }

  if (effectiveStart && effectiveEnd) {
    return `${effectiveStart}–${effectiveEnd}, ${dayMonth}`;
  }
  if (effectiveStart) {
    return `${effectiveStart} – ?, ${dayMonth}`;
  }
  return `Chưa rõ giờ, ${dayMonth}`;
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

function DraftRow({
  item,
  onSelect,
}: {
  item: ScheduleItemView;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex w-full items-start gap-3 rounded-lg border border-dashed border-(--vien-nhap) bg-(--giay) p-3 text-left transition-colors hover:bg-(--nhap)/25"
    >
      <span
        aria-hidden="true"
        title={
          item.canApprove
            ? "Sẵn sàng kiểm tra chi tiết"
            : "Còn thiếu thông tin bắt buộc"
        }
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
          item.canApprove
            ? "border-(--vien-nhap)"
            : "border-dashed border-(--vien-nhap) opacity-70"
        }`}
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-semibold text-(--chu) group-hover:text-(--muc)">
            {item.title}
          </span>
          {item.isNew ? (
            <span className="rounded-full bg-(--muc-nhat) px-2 py-0.5 text-[10px] font-semibold text-(--muc)">
              mới
            </span>
          ) : null}
        </div>

        <p className="mt-0.5 text-xs font-medium text-(--chi)">
          {formatItemScheduleLine(item)}
          {item.location ? ` · ${item.location}` : ""}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-(--ban) px-2 py-0.5 text-[10px] font-semibold text-(--chi)">
            AI đề xuất
          </span>
          {item.isRecurring ? (
            <span className="rounded-full bg-(--da) px-2 py-0.5 text-[10px] font-semibold text-(--vien-nhap)">
              Lịch lặp
            </span>
          ) : null}
          {item.needsReview ? (
            <span className="text-[11px] font-semibold text-(--vien-nhap)">
              Cần xem lại
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
}

function DraftDetail({
  item,
  onBack,
}: {
  item: ScheduleItemView;
  onBack: () => void;
}) {
  const kindLabel = item.kind === "deadline" ? "Deadline mới" : "Sự kiện mới";

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={onBack}
        className="self-start text-xs font-semibold text-(--muc) hover:underline"
      >
        ← Tất cả việc chờ duyệt
      </button>

      <article className="rounded-lg border border-(--ke) bg-(--giay) p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-(--chi)">
            {kindLabel}, AI đề xuất
          </span>
          <span className="rounded-full bg-(--ban) px-2.5 py-0.5 text-[11px] font-semibold text-(--chu)">
            {PRIORITY_LABELS[item.priority]}
          </span>
        </div>

        <h3 className="mt-2 text-lg font-bold leading-snug text-(--chu)">
          {item.title}
        </h3>

        {item.course ? (
          <p className="mt-0.5 text-xs font-medium text-(--chi)">
            Môn học: <span className="text-(--chu)">{item.course}</span>
          </p>
        ) : null}

        <dl className="mt-3 space-y-2 border-t border-(--ke) pt-3 text-sm">
          <div className="flex items-start justify-between gap-3">
            <dt className="text-xs text-(--chi)">Thời gian</dt>
            <dd className="text-right font-semibold text-(--chu)">
              {formatItemScheduleLine(item)}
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

        {item.needsReview ? (
          <div className="mt-4 rounded-lg bg-(--da) p-3 text-xs text-(--chu)">
            <p className="font-bold text-(--vien-nhap)">Cần xem lại</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              {item.reviewReasons.map((reason) => (
                <li key={reason}>{REVIEW_REASON_LABELS[reason]}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </article>

      <section aria-label="Trích dẫn thông báo gốc" className="space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-(--chi)">
          Trích dẫn ({item.citations.length})
        </h4>

        {item.citations.map((citation) => (
          <div
            key={citation.noticeKey}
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

            {citation.webUrl ? (
              <div className="mt-2.5 border-t border-(--ke) pt-2">
                <a
                  href={citation.webUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-(--muc) hover:underline"
                >
                  <span>Mở thư gốc trong Gmail</span>
                  <span aria-hidden="true">↗</span>
                </a>
              </div>
            ) : null}
          </div>
        ))}
      </section>
    </div>
  );
}

export function DraftSidebar({
  draftItems,
  selectedItemId,
  onSelectItem,
  mobileOpen = false,
  onCloseMobile,
  emptyActionHref = "/dan-nhanh",
  emptyActionLabel = "Mở Dán nhanh",
}: DraftSidebarProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState("");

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

  const normalizedQuery = normalizeSearch(searchQuery);
  const filteredItems = normalizedQuery
    ? draftItems.filter((item) => {
        const haystack = normalizeSearch(
          `${item.title} ${item.course ?? ""} ${item.location ?? ""}`
        );
        return haystack.includes(normalizedQuery);
      })
    : draftItems;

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

      {selectedItem ? (
        <DraftDetail item={selectedItem} onBack={() => setSelectedId(null)} />
      ) : (
        <>
          {draftItems.length > 0 ? (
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
              Không tìm thấy mục lịch nào khớp từ khóa.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {undatedItems.length > 0 ? (
                <section aria-label="Nhóm Chưa có ngày" className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-(--vien-nhap)">
                    Chưa có ngày ({undatedItems.length})
                  </h3>
                  <div className="space-y-2">
                    {undatedItems.map((item) => (
                      <DraftRow
                        key={item.id}
                        item={item}
                        onSelect={() => setSelectedId(item.id)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {datedItems.length > 0 ? (
                <section aria-label="Nhóm Chờ duyệt" className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-(--chi)">
                    Chờ duyệt ({datedItems.length})
                  </h3>
                  <div className="space-y-2">
                    {datedItems.map((item) => (
                      <DraftRow
                        key={item.id}
                        item={item}
                        onSelect={() => setSelectedId(item.id)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </>
      )}
    </aside>
  );
}
