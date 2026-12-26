import Link from "next/link";
import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";
import { AppShell } from "@/components/AppShell";
import { LandingView } from "@/components/LandingView";
import { formatVietnamTimestamp } from "@/core/time";
import type { FilteredReason, SourcePlatform } from "@/core/types";

export const dynamic = "force-dynamic";

const SOURCE_LABELS: Record<SourcePlatform, string> = {
  gmail: "Gmail",
  outlook: "Outlook",
  teams: "Teams",
};

const REASON_LABELS: Record<FilteredReason, string> = {
  no_schedule: "Không có lịch",
  past_event: "Chỉ có việc đã qua",
  unreadable: "Không đọc được",
};

export default async function FilteredNoticesPage() {
  const session = await getServerSession();
  if (!session) {
    return <LandingView redirectTo="/da-loc" />;
  }

  const core = getServerCore();
  const filteredNotices = await core.listFilteredNotices(session.userId);

  return (
    <AppShell
      title="Đã lọc"
      isDemo={session.isDemo}
      headerRight={
        <Link
          href="/"
          className="rounded-full border border-(--muc) px-4 py-1.5 text-sm font-semibold text-(--muc)"
        >
          Về Lịch
        </Link>
      }
    >
      <main className="min-w-0 flex-1 overflow-y-auto bg-(--ban) p-4 md:p-6">
        <div className="mx-auto max-w-2xl rounded-lg border border-(--ke) bg-(--giay) p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-(--chu)">
              Danh sách thông báo bị lọc
            </h2>
            <span className="rounded-full bg-(--ban) px-2.5 py-0.5 text-xs font-semibold text-(--chi)">
              {filteredNotices.length} thông báo
            </span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-(--chi)">
            Những thông báo không có mục lịch, chỉ nói về việc đã qua hoặc không
            đọc được nằm tại đây. App không lưu tiêu đề hay nội dung thông báo
            bị lọc — chỉ giữ mã, nguồn và thời điểm gửi.
          </p>

          {filteredNotices.length === 0 ? (
            <p className="mt-4 rounded-lg border border-(--ke) bg-(--ban) p-4 text-sm text-(--chi)">
              Chưa có thông báo bị lọc nào.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-(--ke) rounded-lg border border-(--ke)">
              {filteredNotices.map((notice) => (
                <li
                  key={notice.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-(--chu)">
                      {SOURCE_LABELS[notice.source]}
                    </p>
                    <p className="text-xs text-(--chi)">
                      Gửi lúc {formatVietnamTimestamp(notice.sentAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {notice.webUrl ? (
                      <a
                        href={notice.webUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-(--muc) hover:underline"
                      >
                        Mở thư gốc ↗
                      </a>
                    ) : null}
                    <span className="rounded-full bg-(--ban) px-3 py-1 text-xs font-medium text-(--chi)">
                      {REASON_LABELS[notice.reason]}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </AppShell>
  );
}
