"use client";

import Link from "next/link";
import { useState } from "react";
import { formatVietnamTimestamp } from "@/core/time";
import type {
  FilteredNoticesView,
  FilteredReason,
  SourcePlatform,
} from "@/core/types";
import { AppShell } from "./AppShell";

export interface FilteredNoticesWorkspaceProps {
  initialFilteredView: FilteredNoticesView;
  isDemo: boolean;
}

const SOURCE_LABELS: Record<SourcePlatform, string> = {
  gmail: "Gmail",
  outlook: "Outlook",
  teams: "Teams",
};

type FilterTab = "all" | FilteredReason;

interface FilteredApiResponse {
  filteredView?: FilteredNoticesView;
  error?: string;
}

export function FilteredNoticesWorkspace({
  initialFilteredView,
  isDemo,
}: FilteredNoticesWorkspaceProps) {
  const [filteredView, setFilteredView] =
    useState<FilteredNoticesView>(initialFilteredView);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshError(null);
    try {
      const res = await fetch("/api/filtered");
      const data = (await res.json().catch(() => null)) as
        | FilteredApiResponse
        | null;
      if (!res.ok || !data?.filteredView) {
        setRefreshError(
          data?.error ?? "Không thể tải lại danh sách đã lọc lúc này."
        );
        return;
      }
      setFilteredView(data.filteredView);
    } catch {
      setRefreshError("Lỗi kết nối máy chủ khi tải danh sách đã lọc.");
    } finally {
      setRefreshing(false);
    }
  }

  const items = filteredView.items;
  const visibleItems =
    activeTab === "all"
      ? items
      : items.filter((item) => item.reason === activeTab);

  const counts = {
    all: items.length,
    no_schedule: items.filter((i) => i.reason === "no_schedule").length,
    past_event: items.filter((i) => i.reason === "past_event").length,
    unreadable: items.filter((i) => i.reason === "unreadable").length,
  };

  return (
    <AppShell
      title="Đã lọc"
      isDemo={isDemo}
      headerRight={
        <>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            aria-busy={refreshing}
            className="rounded-full border border-(--ke) bg-(--giay) px-3.5 py-1.5 text-xs font-semibold text-(--chu) transition-colors hover:bg-(--ban) disabled:opacity-60 sm:text-sm"
          >
            {refreshing ? "Đang tải..." : "Làm mới"}
          </button>
          <Link
            href="/"
            className="rounded-full border border-(--muc) px-4 py-1.5 text-xs font-semibold text-(--muc) transition-colors hover:bg-(--muc-nhat) sm:text-sm"
          >
            Về Lịch
          </Link>
        </>
      }
    >
      <main className="min-w-0 flex-1 overflow-y-auto bg-(--ban) p-4 md:p-6">
        <div className="mx-auto flex max-w-2xl flex-col gap-4">
          {/* Expired Gmail alert if live subjects could not be read due to expired token */}
          {filteredView.liveSubjectsStatus === "expired" ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-(--do)/40 bg-(--do-nhat) p-4 text-sm text-(--do)"
            >
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  Kết nối Gmail đã hết hạn — chưa đọc được tiêu đề thư
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-(--chu)">
                  App không lưu tiêu đề thư trên máy chủ mà đọc trực tiếp từ
                  Gmail lúc mở màn này. Kết nối lại để xem tiêu đề thư bị lọc.
                </p>
              </div>
              <a
                href="/api/auth/gmail/start"
                className="shrink-0 rounded-full bg-(--do) px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              >
                Kết nối lại
              </a>
            </div>
          ) : filteredView.liveSubjectsStatus === "unavailable" ? (
            <div
              role="status"
              className="rounded-lg border border-dashed border-(--vien-nhap) bg-(--da) p-3.5 text-xs text-(--chu)"
            >
              Tạm thời không đọc được tiêu đề trực tiếp từ Gmail. Bạn vẫn có thể
              bấm &ldquo;Mở thư gốc ↗&rdquo; hoặc bấm Làm mới để thử lại.
            </div>
          ) : filteredView.liveSubjectsStatus === "disconnected" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--ke) bg-(--giay) p-3.5 text-xs text-(--chi)">
              <span>
                Gmail hiện chưa kết nối nên app không đọc trực tiếp được tiêu đề
                của các thông báo Gmail trước đây.
              </span>
              <Link
                href="/nguon"
                className="shrink-0 font-semibold text-(--muc) hover:underline"
              >
                Mở màn Nguồn →
              </Link>
            </div>
          ) : null}

          {refreshError ? (
            <div
              role="alert"
              className="rounded-lg border border-(--do)/40 bg-(--do-nhat) px-4 py-3 text-xs text-(--do)"
            >
              {refreshError}
            </div>
          ) : null}

          <section className="rounded-lg border border-(--ke) bg-(--giay) p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-(--chu)">
                Danh sách thông báo bị lọc
              </h2>
              <span className="rounded-full bg-(--ban) px-3 py-0.5 text-xs font-semibold text-(--chi)">
                {items.length} thông báo
              </span>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-(--chi) md:text-sm">
              Gồm thông báo không có mục lịch, chỉ nói về việc đã qua và thông
              báo AI <strong className="font-semibold text-(--chu)">không đọc được</strong>.
              Tiêu đề Gmail được đọc trực tiếp lúc mở và không lưu lại; thông
              báo từ Dán nhanh chỉ hiện nguồn và thời điểm gửi vì app không lưu
              nội dung đã dán.
            </p>

            {/* Filter tabs */}
            {items.length > 0 ? (
              <div
                role="tablist"
                aria-label="Lọc theo lý do"
                className="mt-4 flex flex-wrap gap-1.5"
              >
                {(
                  [
                    { id: "all", label: "Tất cả", count: counts.all },
                    {
                      id: "unreadable",
                      label: "không đọc được",
                      count: counts.unreadable,
                    },
                    {
                      id: "no_schedule",
                      label: "Không có lịch",
                      count: counts.no_schedule,
                    },
                    {
                      id: "past_event",
                      label: "Chỉ có việc đã qua",
                      count: counts.past_event,
                    },
                  ] as const
                ).map((tab) => {
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tab.id)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                        selected
                          ? "bg-(--muc) text-white"
                          : "border border-(--ke) bg-(--ban) text-(--chu) hover:bg-(--muc-nhat)"
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  );
                })}
              </div>
            ) : null}

            {/* List */}
            {visibleItems.length === 0 ? (
              <p className="mt-4 rounded-lg border border-(--ke) bg-(--ban) p-4 text-sm text-(--chi)">
                {items.length === 0
                  ? "Chưa có thông báo bị lọc nào."
                  : "Không có thông báo nào thuộc nhóm này."}
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-(--ke) rounded-lg border border-(--ke)">
                {visibleItems.map((notice) => {
                  const isUnreadable = notice.reason === "unreadable";
                  const isGmail = notice.source === "gmail";

                  return (
                    <li
                      key={notice.id}
                      className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        {isGmail ? (
                          <>
                            <p className="break-words text-sm font-semibold text-(--chu)">
                              {notice.liveSubject ??
                                "Thông báo Gmail (chưa đọc được tiêu đề trực tiếp)"}
                            </p>
                            <p className="mt-1 text-xs text-(--chi)">
                              {SOURCE_LABELS[notice.source]} · Gửi lúc{" "}
                              {formatVietnamTimestamp(notice.sentAt)}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-semibold text-(--chu)">
                              {SOURCE_LABELS[notice.source]}{" "}
                              <span className="text-xs font-normal text-(--chi)">
                                (dán nhanh)
                              </span>
                            </p>
                            <p className="mt-1 text-xs text-(--chi)">
                              Gửi lúc {formatVietnamTimestamp(notice.sentAt)} ·
                              App không lưu nội dung đã dán
                            </p>
                          </>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            isUnreadable
                              ? "bg-(--do-nhat) text-(--do)"
                              : "bg-(--ban) text-(--chi)"
                          }`}
                        >
                          {notice.reasonLabel}
                        </span>

                        {isGmail && notice.webUrl ? (
                          <a
                            href={notice.webUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-full border border-(--muc) px-3 py-1 text-xs font-semibold text-(--muc) transition-colors hover:bg-(--muc-nhat)"
                          >
                            Mở thư gốc ↗
                          </a>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </main>
    </AppShell>
  );
}
