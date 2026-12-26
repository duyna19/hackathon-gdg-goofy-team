"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type {
  QuickPasteResult,
  QuickPasteSource,
  ScheduleItemView,
  ScheduleView,
} from "@/core/types";
import { AppShell } from "./AppShell";
import { DraftSidebar } from "./DraftSidebar";

export interface QuickPasteWorkspaceProps {
  initialDraftItems: ScheduleItemView[];
  initialIgnoredItems: ScheduleItemView[];
  initialVietnamDateTimeLocal: string;
  isDemo: boolean;
  demoAiLimit: number;
  initialRemainingDemoAiCalls: number;
}

interface QuickPasteApiResponse {
  result?: QuickPasteResult;
  scheduleView?: ScheduleView;
  session?: {
    remainingDemoAiCalls: number;
    demoAiLimit: number;
  };
  error?: string;
}

function toVietnamIsoString(dateTimeLocal: string): string | undefined {
  const trimmed = dateTimeLocal.trim();
  if (!trimmed) return undefined;
  const normalized = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  const parsed = new Date(`${normalized}+07:00`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

export function QuickPasteWorkspace({
  initialDraftItems,
  initialIgnoredItems,
  initialVietnamDateTimeLocal,
  isDemo,
  demoAiLimit,
  initialRemainingDemoAiCalls,
}: QuickPasteWorkspaceProps) {
  const [source, setSource] = useState<QuickPasteSource>("teams");
  const [sentAtLocal, setSentAtLocal] = useState(initialVietnamDateTimeLocal);
  const [sender, setSender] = useState("");
  const [text, setText] = useState("");

  const [draftItems, setDraftItems] =
    useState<ScheduleItemView[]>(initialDraftItems);
  const [ignoredItems, setIgnoredItems] =
    useState<ScheduleItemView[]>(initialIgnoredItems);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [mobileDraftOpen, setMobileDraftOpen] = useState(false);

  const [remainingCalls, setRemainingCalls] = useState(
    initialRemainingDemoAiCalls
  );
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "info" | "error";
    title: string;
    detail?: string;
  } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const trimmed = text.trim();
    if (!trimmed) {
      setFeedback({
        tone: "error",
        title: "Vui lòng dán nội dung thông báo trước khi gửi.",
      });
      return;
    }

    const sentAtIso = toVietnamIsoString(sentAtLocal);
    if (sentAtLocal.trim() && !sentAtIso) {
      setFeedback({
        tone: "error",
        title: "Thời điểm gửi chưa hợp lệ. Vui lòng kiểm tra lại ngày giờ.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/quick-paste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source,
          text: trimmed,
          sentAt: sentAtIso,
          sender: sender.trim() || undefined,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | QuickPasteApiResponse
        | null;

      if (data?.scheduleView) {
        setDraftItems(data.scheduleView.draftItems);
        setIgnoredItems(data.scheduleView.ignoredItems);
      }
      if (data?.session) {
        setRemainingCalls(data.session.remainingDemoAiCalls);
      }

      if (!data?.result) {
        setFeedback({
          tone: "error",
          title:
            data?.error ??
            "Không thể đọc thông báo lúc này. Nội dung bạn dán vẫn được giữ nguyên để thử lại.",
        });
        return;
      }

      const { result } = data;
      if (result.status === "extracted") {
        setText("");
        setSender("");
        const firstCreated = result.createdItems[0];
        if (firstCreated) {
          setSelectedItemId(firstCreated.id);
        }
        setFeedback({
          tone: "success",
          title: result.message,
          detail:
            "Bấm vào từng mục ở cột Lịch nháp bên phải để xem chi tiết và câu trích dẫn nguyên văn.",
        });
      } else if (result.status === "duplicate") {
        setText("");
        setSender("");
        const firstActionable =
          result.updatedItems?.[0] ??
          result.mergedItems?.find(
            (item) =>
              item.status === "pending_review" || Boolean(item.pendingUpdate)
          );
        if (firstActionable) {
          setSelectedItemId(firstActionable.id);
        }
        const hasPendingUpdate = Boolean(
          result.updatedItems?.some((item) => Boolean(item.pendingUpdate))
        );
        const hasDraftUpdate = Boolean(
          result.updatedItems?.some(
            (item) => item.status === "pending_review"
          )
        );
        setFeedback({
          tone: result.updatedItems?.length ? "success" : "info",
          title: result.message,
          detail: hasPendingUpdate
            ? "Bản cập nhật đã xuất hiện ở cột Lịch nháp bên phải với giá trị cũ → mới để bạn duyệt hoặc chọn Giữ như cũ."
            : hasDraftUpdate
              ? "Mục lịch nháp đã được cập nhật trực tiếp ở cột bên phải kèm nhãn thay đổi."
              : firstActionable
                ? "Trích dẫn mới đã được gộp vào mục hiện có. Nếu AI gộp nhầm, bạn có thể bấm Tách ở phần trích dẫn."
                : "Mục lịch giữ nguyên trạng thái hiện tại và không tạo mục trùng mới.",
        });
      } else if (
        result.status === "filtered_no_schedule" ||
        result.status === "filtered_past_only"
      ) {
        setText("");
        setFeedback({
          tone: "info",
          title: result.message,
          detail:
            "Thông báo đã được ghi nhận vào danh sách Đã lọc (chỉ lưu mã, nguồn và thời điểm gửi, không lưu nội dung).",
        });
      } else if (result.status === "quota_exceeded") {
        // Keep pasted text intact
        setFeedback({
          tone: "error",
          title: result.message,
          detail: "Nội dung bạn dán vẫn được giữ nguyên trong ô.",
        });
      } else {
        // ai_error: Keep pasted text intact for retry
        setFeedback({
          tone: "error",
          title: result.message,
          detail: result.error,
        });
      }
    } catch {
      // Network error: Keep pasted text intact
      setFeedback({
        tone: "error",
        title:
          "Lỗi kết nối tới máy chủ. Nội dung bạn dán vẫn được giữ nguyên để gửi lại.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const headerRight = (
    <>
      <button
        type="button"
        onClick={() => setMobileDraftOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-(--vien-nhap) bg-(--nhap) px-3.5 py-1.5 text-xs font-semibold text-(--chu) xl:hidden"
      >
        <span>Chờ duyệt</span>
        <span>{draftItems.length}</span>
      </button>
      <Link
        href="/"
        className="rounded-full border border-(--muc) px-4 py-1.5 text-sm font-semibold text-(--muc) transition-colors hover:bg-(--muc-nhat)"
      >
        Về Lịch
      </Link>
    </>
  );

  return (
    <AppShell title="Dán nhanh" isDemo={isDemo} headerRight={headerRight}>
      <main className="min-w-0 flex-1 overflow-y-auto bg-(--giay) p-4 md:p-6">
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-(--chu)">
                Dán thông báo từ Teams hoặc Outlook
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-(--chi)">
                AI sẽ trích xuất sự kiện và deadline kèm trích dẫn nguyên văn
                vào Lịch nháp. Các mốc như “mai” hay “thứ Sáu tuần sau” được
                tính theo thời điểm gửi bên dưới.
              </p>
            </div>

            {isDemo ? (
              <span className="shrink-0 rounded-full border border-(--ke) bg-(--ban) px-3 py-1 text-xs font-semibold text-(--chu)">
                Còn {remainingCalls}/{demoAiLimit} lượt gọi AI
              </span>
            ) : null}
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-(--ke) bg-(--ban)/60 p-4 md:p-6"
          >
            {/* Source selection */}
            <fieldset>
              <legend className="text-xs font-bold uppercase tracking-wide text-(--chi)">
                Nguồn thông báo
              </legend>
              <div className="mt-2 inline-flex rounded-full border border-(--muc) bg-(--giay) p-1">
                {(
                  [
                    { value: "teams", label: "Teams" },
                    { value: "outlook", label: "Outlook" },
                  ] as const
                ).map((opt) => {
                  const active = source === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSource(opt.value)}
                      aria-pressed={active}
                      className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                        active
                          ? "bg-(--muc) text-white"
                          : "text-(--chu) hover:bg-(--muc-nhat)"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Sent time & optional sender */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="paste-sent-at"
                  className="block text-xs font-bold uppercase tracking-wide text-(--chi)"
                >
                  Thời điểm gửi (giờ Việt Nam)
                </label>
                <input
                  id="paste-sent-at"
                  type="datetime-local"
                  value={sentAtLocal}
                  onChange={(e) => setSentAtLocal(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-(--ke) bg-(--giay) px-3 py-2 text-sm text-(--chu) focus:border-(--muc) focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="paste-sender"
                  className="block text-xs font-bold uppercase tracking-wide text-(--chi)"
                >
                  Người gửi (không bắt buộc)
                </label>
                <input
                  id="paste-sender"
                  type="text"
                  value={sender}
                  onChange={(e) => setSender(e.target.value)}
                  placeholder="Ví dụ: TS. Nguyễn Văn A"
                  className="mt-1.5 w-full rounded-lg border border-(--ke) bg-(--giay) px-3 py-2 text-sm text-(--chu) placeholder:text-(--chi)/70 focus:border-(--muc) focus:outline-none"
                />
              </div>
            </div>

            {/* Notice text */}
            <div>
              <label
                htmlFor="paste-text"
                className="block text-xs font-bold uppercase tracking-wide text-(--chi)"
              >
                Nội dung thông báo
              </label>
              <textarea
                id="paste-text"
                rows={7}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Dán nguyên văn thông báo từ Teams hoặc Outlook tại đây..."
                className="mt-1.5 w-full resize-y rounded-lg border border-(--ke) bg-(--giay) p-3.5 text-sm leading-relaxed text-(--chu) placeholder:text-(--chi)/70 focus:border-(--muc) focus:outline-none"
              />
              <p className="mt-1.5 text-xs text-(--chi)">
                Nội dung dán vào không được lưu trong cơ sở dữ liệu; chỉ giữ lại
                câu trích dẫn nguyên văn và thông tin lịch đã trích xuất.
              </p>
            </div>

            {feedback ? (
              <div
                role={feedback.tone === "error" ? "alert" : "status"}
                className={`rounded-lg px-4 py-3 text-sm ${
                  feedback.tone === "error"
                    ? "bg-(--do-nhat) text-(--do)"
                    : feedback.tone === "success"
                      ? "bg-(--muc-nhat) text-(--chu)"
                      : "bg-(--da) text-(--chu)"
                }`}
              >
                <p className="font-semibold">{feedback.title}</p>
                {feedback.detail ? (
                  <p className="mt-1 text-xs opacity-90">{feedback.detail}</p>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="submit"
                disabled={submitting || text.trim().length === 0}
                className="inline-flex items-center justify-center rounded-full bg-(--muc) px-6 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {submitting
                  ? "Đang đọc thông báo..."
                  : "Trích xuất vào Lịch nháp"}
              </button>

              <span className="text-xs text-(--chi)">
                Mục lịch mới sẽ có nhãn <strong>AI đề xuất</strong>.
              </span>
            </div>
          </form>
        </div>
      </main>

      <DraftSidebar
        draftItems={draftItems}
        ignoredItems={ignoredItems}
        selectedItemId={selectedItemId}
        onSelectItem={setSelectedItemId}
        onScheduleUpdated={(nextView) => {
          setDraftItems(nextView.draftItems);
          setIgnoredItems(nextView.ignoredItems);
        }}
        mobileOpen={mobileDraftOpen}
        onCloseMobile={() => setMobileDraftOpen(false)}
        emptyActionHref=""
      />
    </AppShell>
  );
}
