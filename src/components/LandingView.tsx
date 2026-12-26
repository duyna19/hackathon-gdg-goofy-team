"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export interface LandingViewProps {
  /** Optional route to navigate to after starting a temporary session. Defaults to refreshing current route. */
  redirectTo?: string;
  /** OAuth error code returned from /api/auth/gmail/* redirects. */
  authError?: string;
}

const AUTH_ERROR_MESSAGES: Record<
  string,
  { title: string; detail: string; canRetryGmail: boolean }
> = {
  missing_gmail_scope: {
    title: "Chưa cấp quyền đọc Gmail",
    detail:
      "Bạn đã bỏ chọn quyền chỉ đọc Gmail ở màn hình đồng ý của Google nên UniFlow chưa thể kết nối hộp thư. Hãy bấm Kết nối lại Gmail và giữ chọn quyền chỉ đọc Gmail.",
    canRetryGmail: true,
  },
  denied: {
    title: "Đã hủy kết nối Gmail",
    detail:
      "Bạn chưa đồng ý cấp quyền với Google. Bạn có thể kết nối lại bất cứ lúc nào hoặc dùng Xem thử.",
    canRetryGmail: true,
  },
  invalid_state: {
    title: "Phiên kết nối không hợp lệ hoặc đã hết hạn",
    detail:
      "Yêu cầu kết nối Gmail không khớp trạng thái bảo mật. Vui lòng thử kết nối lại.",
    canRetryGmail: true,
  },
  missing_refresh_token: {
    title: "Google chưa cấp khóa đồng bộ nền",
    detail:
      "UniFlow chưa nhận được refresh token từ Google để đồng bộ nền. Vui lòng kết nối lại và đồng ý đủ quyền đọc Gmail.",
    canRetryGmail: true,
  },
  not_configured: {
    title: "Chưa cấu hình kết nối Gmail trên máy chủ này",
    detail:
      "Môi trường hiện tại chưa thiết lập GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET hoặc TOKEN_ENCRYPTION_KEY. Bạn vẫn có thể bấm Xem thử để dùng dữ liệu mẫu.",
    canRetryGmail: false,
  },
  oauth_failed: {
    title: "Kết nối Gmail gặp lỗi",
    detail:
      "Không thể hoàn tất xác thực với Google lúc này. Vui lòng thử lại sau ít giây.",
    canRetryGmail: true,
  },
};

export function LandingView({ redirectTo, authError }: LandingViewProps) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const authErrorInfo = authError
    ? AUTH_ERROR_MESSAGES[authError] ?? AUTH_ERROR_MESSAGES.oauth_failed
    : null;

  async function handleStartDemo() {
    if (starting) return;
    setStarting(true);
    setError(null);

    try {
      const res = await fetch("/api/session/demo", {
        method: "POST",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error ?? "Không thể mở phiên xem thử lúc này.");
        setStarting(false);
        return;
      }

      if (redirectTo) {
        router.push(redirectTo);
      }
      router.refresh();
    } catch {
      setError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
      setStarting(false);
    }
  }

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-(--ban) px-4 py-10 text-(--chu)">
      <main className="w-full max-w-xl rounded-xl border border-(--ke) bg-(--giay) p-6 shadow-xs md:p-8">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-(--thanh) text-lg font-bold tracking-tight text-white"
          >
            Uf
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-(--chu)">
              UniFlow
            </h1>
            <p className="text-sm text-(--chi)">
              Gom thông báo học tập thành Lịch nháp để bạn duyệt nhanh
            </p>
          </div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-(--chu)">
          Kết nối Gmail một lần để UniFlow tự đọc hộp thư đến trong 14 ngày gần
          nhất (tối đa 50 thông báo) và lấy thông báo mới. Bạn cũng có thể dán
          thông báo từ Outlook hoặc Teams để lọc ra sự kiện, deadline kèm trích
          dẫn nguyên văn trước khi duyệt vào Lịch chính thức.
        </p>

        <section
          aria-label="Cách UniFlow xử lý dữ liệu trước khi kết nối"
          className="mt-5 rounded-lg border border-(--ke) bg-(--ban) p-4 text-xs leading-relaxed text-(--chi)"
        >
          <h2 className="text-xs font-bold uppercase tracking-wide text-(--chu)">
            Minh bạch trước khi kết nối
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-4">
            <li>
              <strong className="text-(--chu)">App đọc gì:</strong> Chỉ xin
              quyền <strong className="text-(--chu)">chỉ đọc Gmail</strong>{" "}
              cùng tên và địa chỉ email — không bao giờ gửi, sửa hay xóa thư của
              bạn. Lần đầu đọc hộp thư đến 14 ngày gần nhất (tối đa 50 thông
              báo), các lần sau chỉ đọc phần mới.
            </li>
            <li>
              <strong className="text-(--chu)">App lưu gì:</strong> Chỉ lưu các
              trường mục lịch đã trích xuất, câu trích dẫn nguyên văn, siêu dữ
              liệu (mã, nguồn, thời điểm gửi) và token đã mã hóa bằng khóa nằm
              ngoài cơ sở dữ liệu.{" "}
              <strong className="text-(--chu)">
                Không lưu tiêu đề, nội dung thư gốc hay tệp đính kèm.
              </strong>
            </li>
            <li>
              <strong className="text-(--chu)">Gửi tới Gemini để đọc:</strong>{" "}
              Nội dung thông báo được gửi tới Gemini để lọc và trích xuất lịch.{" "}
              <strong className="text-(--chu)">
                Gói miễn phí của Gemini cho phép Google dùng nội dung gửi lên để
                cải thiện sản phẩm
              </strong>{" "}
              — bản đầu khuyến nghị chỉ kết nối hộp thư thử nghiệm, không dùng
              hộp thư chứa thông tin nhạy cảm.
            </li>
          </ul>
        </section>

        {authErrorInfo ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-(--do)/30 bg-(--do-nhat) px-4 py-3 text-sm text-(--do)"
          >
            <p className="font-bold">{authErrorInfo.title}</p>
            <p className="mt-1 text-xs leading-relaxed">{authErrorInfo.detail}</p>
            {authErrorInfo.canRetryGmail ? (
              <div className="mt-3">
                <a
                  href="/api/auth/gmail/start"
                  className="inline-flex items-center justify-center rounded-full bg-(--do) px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                >
                  Kết nối lại Gmail
                </a>
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-lg bg-(--do-nhat) px-4 py-3 text-sm font-medium text-(--do)"
          >
            {error}
          </div>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <a
            href="/api/auth/gmail/start"
            className="inline-flex items-center justify-center rounded-full bg-(--muc) px-6 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            Kết nối Gmail
          </a>
          <button
            type="button"
            onClick={handleStartDemo}
            disabled={starting}
            className="inline-flex items-center justify-center rounded-full border border-(--muc) bg-(--giay) px-6 py-2.5 text-sm font-semibold text-(--muc) transition-colors hover:bg-(--muc-nhat) disabled:opacity-60"
          >
            {starting ? "Đang mở phiên Xem thử..." : "Xem thử"}
          </button>
        </div>
        <p className="mt-3 text-xs text-(--chi)">
          Xem thử dùng thông báo giả lập, không cần kết nối. Kết nối cùng một tài khoản Gmail trên điện thoại và máy tính để xem
          chung một lịch, tách biệt hoàn toàn với tài khoản khác.
        </p>
      </main>
    </div>
  );
}
