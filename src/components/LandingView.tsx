"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export interface LandingViewProps {
  /** Optional route to navigate to after starting a temporary session. Defaults to refreshing current route. */
  redirectTo?: string;
}

export function LandingView({ redirectTo }: LandingViewProps) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          Dán thông báo từ Teams hoặc Outlook, UniFlow sẽ lọc bỏ tin không có
          lịch, rút ra sự kiện và deadline kèm trích dẫn nguyên văn để bạn tự
          kiểm tra trước khi đưa vào Lịch chính thức.
        </p>

        <section
          aria-label="Cách UniFlow xử lý dữ liệu"
          className="mt-5 rounded-lg border border-(--ke) bg-(--ban) p-4 text-xs leading-relaxed text-(--chi)"
        >
          <h2 className="text-xs font-bold uppercase tracking-wide text-(--chu)">
            Minh bạch về dữ liệu
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-4">
            <li>
              <strong className="text-(--chu)">Không lưu nội dung gốc:</strong>{" "}
              UniFlow chỉ giữ lại các trường lịch đã trích xuất và câu trích dẫn
              nguyên văn. Thông báo bị lọc chỉ giữ mã, nguồn và thời điểm gửi.
            </li>
            <li>
              <strong className="text-(--chu)">Gửi tới Gemini để đọc:</strong>{" "}
              Nội dung thông báo được gửi tới Gemini để trích xuất lịch. Ở gói
              miễn phí, Google có thể dùng nội dung gửi lên để cải thiện sản
              phẩm — chỉ nên thử bằng thông báo mẫu hoặc không chứa thông tin
              nhạy cảm.
            </li>
            <li>
              <strong className="text-(--chu)">Phiên tạm tách biệt:</strong>{" "}
              Chế độ Xem thử tạo phiên riêng cho trình duyệt của bạn, luôn hiển
              thị nhãn <strong className="text-(--chu)">Dữ liệu giả lập</strong>{" "}
              và có giới hạn số lượt gọi AI theo phiên.
            </li>
          </ul>
        </section>

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-lg bg-(--do-nhat) px-4 py-3 text-sm font-medium text-(--do)"
          >
            {error}
          </div>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handleStartDemo}
            disabled={starting}
            className="inline-flex items-center justify-center rounded-full bg-(--muc) px-6 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {starting ? "Đang mở phiên Xem thử..." : "Xem thử"}
          </button>
          <span className="text-xs text-(--chi)">
            Vào ngay phiên tạm, không cần tạo tài khoản.
          </span>
        </div>
      </main>
    </div>
  );
}
