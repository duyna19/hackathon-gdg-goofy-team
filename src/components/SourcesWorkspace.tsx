"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatVietnamTimestamp } from "@/core/time";
import type {
  DisconnectSourceResult,
  HealthStatus,
  SourcesView,
} from "@/core/types";
import { AppShell } from "./AppShell";
import { PushSettings } from "./PushSettings";

export interface SourcesWorkspaceProps {
  initialSourcesView: SourcesView;
  isDemo: boolean;
  health: HealthStatus;
  vapidPublicKey: string | null;
}

interface DisconnectApiResponse {
  ok?: boolean;
  result?: DisconnectSourceResult;
  sourcesView?: SourcesView;
  error?: string;
}

interface SyncApiResponse {
  status?: "running" | "done" | "error";
  counts?: { fetched: number; created: number; filtered: number };
  error?: string;
}

interface SourcesApiResponse {
  sourcesView?: SourcesView;
}

export function SourcesWorkspace({
  initialSourcesView,
  isDemo,
  health,
  vapidPublicKey,
}: SourcesWorkspaceProps) {
  const router = useRouter();
  const [sourcesView, setSourcesView] =
    useState<SourcesView>(initialSourcesView);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const gmail = sourcesView.gmail;
  const outlookEntry = sourcesView.sources.find((s) => s.source === "outlook");
  const teamsEntry = sourcesView.sources.find((s) => s.source === "teams");

  async function refreshSources() {
    const res = await fetch("/api/sources");
    if (!res.ok) return;
    const data = (await res.json().catch(() => null)) as
      | SourcesApiResponse
      | null;
    if (data?.sourcesView) {
      setSourcesView(data.sourcesView);
    }
  }

  async function handleSyncNow() {
    if (syncing) return;
    setSyncing(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data = (await res.json().catch(() => null)) as
        | SyncApiResponse
        | null;

      await refreshSources();
      router.refresh();

      if (!res.ok || data?.status === "error") {
        setFeedback({
          tone: "error",
          message:
            data?.error ?? "Đồng bộ Gmail thất bại. Vui lòng thử lại sau.",
        });
        return;
      }

      if (data?.status === "running") {
        setFeedback({
          tone: "info",
          message: "Một lượt đồng bộ Gmail khác đang chạy.",
        });
        return;
      }

      const created = data?.counts?.created ?? 0;
      setFeedback({
        tone: "success",
        message:
          created > 0
            ? `Đã đồng bộ xong (+${created} mục lịch mới vào Lịch nháp).`
            : "Đã đồng bộ xong, chưa có thông báo mới.",
      });
    } catch {
      setFeedback({
        tone: "error",
        message: "Lỗi kết nối máy chủ khi đồng bộ Gmail.",
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleDisconnectGmail() {
    if (disconnecting) return;
    setDisconnecting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/connections/gmail/disconnect", {
        method: "POST",
      });
      const data = (await res.json().catch(() => null)) as
        | DisconnectApiResponse
        | null;

      if (data?.sourcesView) {
        setSourcesView(data.sourcesView);
      }

      if (!res.ok || !data?.ok) {
        setFeedback({
          tone: "error",
          message:
            data?.error ??
            "Không thể thu hồi quyền đọc Gmail lúc này. Vui lòng thử lại.",
        });
        return;
      }

      setConfirmDisconnect(false);
      setFeedback({
        tone: "success",
        message:
          "Đã thu hồi quyền đọc ở Google và xóa token. App đã ngừng đọc hộp thư Gmail này; lịch đã có vẫn được giữ nguyên.",
      });
      router.refresh();
    } catch {
      setFeedback({
        tone: "error",
        message: "Lỗi kết nối máy chủ khi ngắt kết nối Gmail.",
      });
    } finally {
      setDisconnecting(false);
    }
  }

  const gmailStatusBadge =
    gmail.status === "connected" ? (
      <span className="rounded-full bg-(--muc-nhat) px-3 py-1 text-xs font-semibold text-(--muc)">
        Đang kết nối
      </span>
    ) : gmail.status === "expired" ? (
      <span className="rounded-full bg-(--do-nhat) px-3 py-1 text-xs font-semibold text-(--do)">
        Hết hạn
      </span>
    ) : (
      <span className="rounded-full bg-(--ban) px-3 py-1 text-xs font-semibold text-(--chi)">
        Chưa kết nối
      </span>
    );

  return (
    <AppShell
      title="Nguồn"
      isDemo={isDemo}
      headerRight={
        <Link
          href="/"
          className="rounded-full border border-(--muc) px-4 py-1.5 text-sm font-semibold text-(--muc) transition-colors hover:bg-(--muc-nhat)"
        >
          Về Lịch
        </Link>
      }
    >
      <main className="min-w-0 flex-1 overflow-y-auto bg-(--ban) p-4 md:p-6">
        <div className="mx-auto flex max-w-2xl flex-col gap-4">
          {/* Expired Gmail Alert Banner */}
          {gmail.status === "expired" ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-(--do)/40 bg-(--do-nhat) p-4 text-sm text-(--do)"
            >
              <div className="min-w-0 flex-1">
                <p className="font-bold">Kết nối Gmail đã hết hạn</p>
                <p className="mt-0.5 text-xs leading-relaxed text-(--chu)">
                  Lịch nháp và Lịch chính thức đã có vẫn được giữ nguyên, nhưng
                  app đang tạm ngừng đọc thông báo mới từ{" "}
                  <strong className="font-semibold">
                    {gmail.accountEmail ?? "hộp thư Gmail"}
                  </strong>
                  . Hãy kết nối lại để tiếp tục đồng bộ.
                </p>
              </div>
              <a
                href="/api/auth/gmail/start"
                className="shrink-0 rounded-full bg-(--do) px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              >
                Kết nối lại
              </a>
            </div>
          ) : null}

          {/* Feedback banner */}
          {feedback ? (
            <div
              role={feedback.tone === "error" ? "alert" : "status"}
              className={`rounded-lg border px-4 py-3 text-sm ${
                feedback.tone === "error"
                  ? "border-(--do)/35 bg-(--do-nhat) text-(--do)"
                  : feedback.tone === "success"
                    ? "border-(--muc)/30 bg-(--muc-nhat) text-(--chu)"
                    : "border-(--ke) bg-(--giay) text-(--chu)"
              }`}
            >
              {feedback.message}
            </div>
          ) : null}

          {/* Gmail Source Card */}
          <section className="rounded-lg border border-(--ke) bg-(--giay) p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-(--chu)">Gmail</h2>
                  {gmailStatusBadge}
                </div>
                {gmail.status !== "disconnected" && gmail.accountEmail ? (
                  <p className="mt-1.5 break-all text-sm font-medium text-(--chu)">
                    {gmail.accountEmail}
                  </p>
                ) : (
                  <p className="mt-1 text-xs leading-relaxed text-(--chi)">
                    Kết nối chỉ đọc để tự động gom thông báo học tập vào Lịch
                    nháp.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {gmail.status === "connected" ? (
                  <>
                    <button
                      type="button"
                      onClick={handleSyncNow}
                      disabled={syncing}
                      aria-busy={syncing}
                      className="rounded-full border border-(--muc) bg-(--giay) px-3.5 py-1.5 text-xs font-semibold text-(--muc) transition-colors hover:bg-(--muc-nhat) disabled:opacity-60"
                    >
                      {syncing ? "Đang đồng bộ..." : "Đồng bộ ngay"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect((prev) => !prev)}
                      disabled={disconnecting}
                      className="rounded-full border border-(--do)/60 px-3.5 py-1.5 text-xs font-semibold text-(--do) transition-colors hover:bg-(--do-nhat) disabled:opacity-60"
                    >
                      Ngắt kết nối
                    </button>
                  </>
                ) : gmail.status === "expired" ? (
                  <>
                    <a
                      href="/api/auth/gmail/start"
                      className="rounded-full bg-(--muc) px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      Kết nối lại
                    </a>
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect((prev) => !prev)}
                      disabled={disconnecting}
                      className="rounded-full border border-(--do)/60 px-3.5 py-1.5 text-xs font-semibold text-(--do) transition-colors hover:bg-(--do-nhat) disabled:opacity-60"
                    >
                      Ngắt kết nối
                    </button>
                  </>
                ) : (
                  <a
                    href="/api/auth/gmail/start"
                    className="rounded-full bg-(--muc) px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    Kết nối Gmail
                  </a>
                )}
              </div>
            </div>

            {gmail.status !== "disconnected" ? (
              <dl className="mt-4 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <div className="rounded-md bg-(--ban) p-3">
                  <dt className="text-(--chi)">Đồng bộ gần nhất</dt>
                  <dd className="mt-0.5 font-semibold text-(--chu)">
                    {gmail.lastSyncedAt
                      ? formatVietnamTimestamp(gmail.lastSyncedAt)
                      : "Chưa đồng bộ lần nào"}
                  </dd>
                </div>
                <div className="rounded-md bg-(--ban) p-3">
                  <dt className="text-(--chi)">Quyền đã cấp</dt>
                  <dd className="mt-0.5 font-semibold text-(--chu)">
                    Chỉ đọc hộp thư Gmail
                  </dd>
                </div>
              </dl>
            ) : null}

            {gmail.lastSyncError ? (
              <p className="mt-3 rounded-md bg-(--do-nhat) px-3 py-2 text-xs text-(--do)">
                Chi tiết lỗi gần nhất: {gmail.lastSyncError}
              </p>
            ) : null}

            {/* Inline disconnect confirmation */}
            {confirmDisconnect && gmail.status !== "disconnected" ? (
              <div className="mt-4 rounded-lg border border-dashed border-(--do)/60 bg-(--do-nhat)/70 p-4">
                <p className="text-sm font-bold text-(--do)">
                  Xác nhận ngắt kết nối Gmail?
                </p>
                <p className="mt-1 text-xs leading-relaxed text-(--chu)">
                  App sẽ thu hồi quyền đọc ở Google trước, sau đó xóa toàn bộ
                  token khỏi máy chủ và ngừng đọc hộp thư này. Các mục lịch bạn
                  đã có vẫn được giữ nguyên.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDisconnectGmail}
                    disabled={disconnecting}
                    aria-busy={disconnecting}
                    className="rounded-full bg-(--do) px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {disconnecting
                      ? "Đang thu hồi quyền..."
                      : "Xác nhận ngắt kết nối"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(false)}
                    disabled={disconnecting}
                    className="rounded-full border border-(--ke) bg-(--giay) px-4 py-1.5 text-xs font-semibold text-(--chu) hover:bg-(--ban)"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            ) : null}
          </section>

          <PushSettings isDemo={isDemo} vapidPublicKey={vapidPublicKey} />

          {/* Outlook & Teams Cards */}
          <section className="rounded-lg border border-(--ke) bg-(--giay) p-5">
            <h2 className="text-base font-bold text-(--chu)">
              Nguồn khác (dùng Dán nhanh)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-(--chi)">
              Ở bản đầu, Outlook và Teams chưa kết nối trực tiếp được. Hãy dán
              thông báo vào Dán nhanh để AI trích xuất vào cùng Lịch nháp.
            </p>

            <div className="mt-3 divide-y divide-(--ke) rounded-lg border border-(--ke)">
              {[
                {
                  key: "outlook",
                  label: outlookEntry?.label ?? "Outlook",
                  description:
                    "Chưa kết nối được — dán thông báo từ Outlook để đưa vào Lịch nháp.",
                  href: outlookEntry?.quickPasteHref ?? "/dan-nhanh",
                },
                {
                  key: "teams",
                  label: teamsEntry?.label ?? "Teams",
                  description:
                    "Chưa kết nối được — dán thông báo từ Microsoft Teams để đưa vào Lịch nháp.",
                  href: teamsEntry?.quickPasteHref ?? "/dan-nhanh",
                },
              ].map((src) => (
                <div
                  key={src.key}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-(--chu)">{src.label}</p>
                      <span className="rounded-full border border-dashed border-(--vien-nhap) bg-(--da) px-2.5 py-0.5 text-[11px] font-semibold text-(--vien-nhap)">
                        Chưa kết nối được
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-(--chi)">
                      {src.description}
                    </p>
                  </div>
                  <Link
                    href={src.href}
                    className="shrink-0 rounded-full border border-(--muc) px-3.5 py-1.5 text-xs font-semibold text-(--muc) transition-colors hover:bg-(--muc-nhat)"
                  >
                    Dán nhanh
                  </Link>
                </div>
              ))}
            </div>
          </section>

          {/* Shortcut to Filtered Notices */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-(--ke) bg-(--giay) p-5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-(--chu)">
                  Danh sách đã lọc
                </h2>
                <span className="rounded-full bg-(--ban) px-2.5 py-0.5 text-xs font-semibold text-(--chi)">
                  {sourcesView.filteredCount} thông báo
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-(--chi)">
                Kiểm tra lại thông báo bị lọc (không có lịch, chỉ có việc đã qua
                hoặc không đọc được) để chắc chắn AI không bỏ sót.
              </p>
            </div>
            <Link
              href="/da-loc"
              className="shrink-0 rounded-full border border-(--muc) px-4 py-1.5 text-xs font-semibold text-(--muc) transition-colors hover:bg-(--muc-nhat)"
            >
              Mở Đã lọc →
            </Link>
          </section>

          {/* Storage status card (server-side health visibility from #5) */}
          <section className="rounded-lg border border-(--ke) bg-(--giay) p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-(--chu)">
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
            <dl className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div className="rounded-md bg-(--ban) p-3">
                <dt className="text-(--chi)">Kho lưu trữ</dt>
                <dd className="mt-0.5 font-semibold text-(--chu)">
                  {health.storageMode === "supabase"
                    ? "Supabase Postgres"
                    : "Bộ nhớ tạm cục bộ"}
                </dd>
              </div>
              <div className="rounded-md bg-(--ban) p-3">
                <dt className="text-(--chi)">Phiên bản schema</dt>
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
        </div>
      </main>
    </AppShell>
  );
}
