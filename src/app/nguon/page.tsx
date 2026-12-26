import Link from "next/link";
import { getServerCore } from "@/adapters/runtime";
import { getServerSession } from "@/adapters/session";
import { AppShell } from "@/components/AppShell";
import { LandingView } from "@/components/LandingView";
import { formatVietnamTimestamp } from "@/core/time";

export const dynamic = "force-dynamic";

export default async function SourcesPage() {
  const session = await getServerSession();
  if (!session) {
    return <LandingView redirectTo="/nguon" />;
  }

  const core = getServerCore();
  const [health, scheduleView] = await Promise.all([
    core.checkHealth(),
    core.getScheduleView(session.userId),
  ]);
  const gmailConnection = scheduleView.connections.find(
    (c) => c.source === "gmail"
  );

  return (
    <AppShell
      title="Nguồn"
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
        <div className="mx-auto flex max-w-2xl flex-col gap-4">
          <section className="rounded-lg border border-(--ke) bg-(--giay) p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-(--chu)">
                Trạng thái kho dữ liệu (đọc qua máy chủ)
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  health.ok
                    ? "bg-(--muc-nhat) text-(--muc)"
                    : "bg-(--do-nhat) text-(--do)"
                }`}
              >
                {health.ok ? "Đang hoạt động" : "Chưa sẵn sàng"}
              </span>
            </div>
            <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <div className="rounded-md bg-(--ban) p-3">
                <dt className="text-xs text-(--chi)">Kho lưu trữ</dt>
                <dd className="mt-0.5 font-semibold text-(--chu)">
                  {health.storageMode === "supabase"
                    ? "Supabase Postgres"
                    : "Bộ nhớ tạm cục bộ"}
                </dd>
              </div>
              <div className="rounded-md bg-(--ban) p-3">
                <dt className="text-xs text-(--chi)">
                  Giá trị schema đọc từ máy chủ
                </dt>
                <dd className="mt-0.5 font-semibold text-(--chu)">
                  {health.schemaVersion ?? "Chưa khởi tạo"}
                </dd>
              </div>
            </dl>
            {health.error ? (
              <p className="mt-3 rounded-md bg-(--do-nhat) p-3 text-xs text-(--do)">
                {health.error}
              </p>
            ) : null}
          </section>

          <section className="rounded-lg border border-(--ke) bg-(--giay) p-5">
            <h2 className="text-base font-bold text-(--chu)">
              Nguồn thông báo
            </h2>
            <div className="mt-3 divide-y divide-(--ke)">
              <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-semibold text-(--chu)">Gmail</p>
                  {gmailConnection ? (
                    <p className="text-xs text-(--chi)">
                      {gmailConnection.accountEmail}
                      {gmailConnection.lastSyncedAt
                        ? ` · Đồng bộ lúc ${formatVietnamTimestamp(gmailConnection.lastSyncedAt)}`
                        : " · Chưa đồng bộ"}
                    </p>
                  ) : (
                    <p className="text-xs text-(--chi)">
                      Kết nối chỉ đọc và đồng bộ nền qua máy chủ.
                    </p>
                  )}
                </div>
                {gmailConnection ? (
                  gmailConnection.status === "expired" ? (
                    <a
                      href="/api/auth/gmail/start"
                      className="rounded-full border border-(--do) bg-(--do-nhat) px-3.5 py-1 text-xs font-semibold text-(--do)"
                    >
                      Hết hạn · Kết nối lại
                    </a>
                  ) : (
                    <span className="rounded-full bg-(--muc-nhat) px-3 py-1 text-xs font-semibold text-(--muc)">
                      Đang hoạt động
                    </span>
                  )
                ) : (
                  <a
                    href="/api/auth/gmail/start"
                    className="rounded-full bg-(--muc) px-3.5 py-1 text-xs font-semibold text-white"
                  >
                    Kết nối Gmail
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-semibold text-(--chu)">
                    Outlook &amp; Teams
                  </p>
                  <p className="text-xs text-(--chi)">
                    Chưa kết nối được ở bản đầu — hãy dùng Dán nhanh để đưa
                    thông báo vào Lịch nháp.
                  </p>
                </div>
                <Link
                  href="/dan-nhanh"
                  className="rounded-full border border-(--muc) px-3.5 py-1 text-xs font-semibold text-(--muc)"
                >
                  Mở Dán nhanh
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
