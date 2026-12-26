"use client";

import { useEffect, useState } from "react";

type PushState =
  | "checking"
  | "unsupported"
  | "needs_home_screen"
  | "denied"
  | "off"
  | "on";

export interface PushSettingsProps {
  isDemo: boolean;
  /** Null when the server has no VAPID keys. */
  vapidPublicKey: string | null;
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function isIosDevice(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

async function sendSubscription(
  method: "POST" | "DELETE",
  body: unknown
): Promise<void> {
  const res = await fetch("/api/push", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(data?.error ?? "Máy chủ chưa lưu được cài đặt push.");
  }
}

async function detectPushState(): Promise<PushState> {
  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  if (!supported) {
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    return isIosDevice() && !standalone ? "needs_home_screen" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";

  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription || Notification.permission !== "granted") return "off";

  // Re-save it: the server may have dropped it, or another account used this browser.
  await sendSubscription("POST", subscription.toJSON());
  return "on";
}

export function PushSettings({ isDemo, vapidPublicKey }: PushSettingsProps) {
  const available = !isDemo && vapidPublicKey !== null;
  const [state, setState] = useState<PushState>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!available) return;
    let cancelled = false;
    detectPushState()
      .then((next) => {
        if (!cancelled) setState(next);
      })
      .catch(() => {
        if (!cancelled) setState("off");
      });
    return () => {
      cancelled = true;
    };
  }, [available]);

  async function enablePush() {
    if (!vapidPublicKey) return;
    // Ask first, while still inside the click, as Safari requires.
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setState(permission === "denied" ? "denied" : "off");
      return;
    }

    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const registration = await navigator.serviceWorker.ready;
    // Drop any leftover subscription so a changed VAPID key cannot block subscribing.
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(vapidPublicKey),
    });
    try {
      await sendSubscription("POST", subscription.toJSON());
    } catch (err) {
      await subscription.unsubscribe();
      throw err;
    }
    setState("on");
  }

  async function disablePush() {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) {
      await sendSubscription("DELETE", { endpoint: subscription.endpoint });
      await subscription.unsubscribe();
    }
    setState("off");
  }

  async function handleToggle() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await (state === "on" ? disablePush() : enablePush());
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Chưa đổi được cài đặt push."
      );
    } finally {
      setBusy(false);
    }
  }

  const isOn = state === "on";
  const showSwitch = available && (state === "on" || state === "off");

  let hint: string | null = null;
  if (isDemo) {
    hint = "Xem thử không gửi push. Kết nối Gmail để dùng tính năng này.";
  } else if (!vapidPublicKey) {
    hint = "Máy chủ này chưa cấu hình khóa VAPID nên chưa bật được push.";
  } else if (state === "needs_home_screen") {
    hint =
      "Trên iPhone và iPad, hãy mở menu Chia sẻ của Safari, chọn “Thêm vào MH chính”, rồi mở UniFlow từ màn hình chính và bật push tại đây.";
  } else if (state === "denied") {
    hint =
      "Trình duyệt đang chặn push từ UniFlow. Bấm biểu tượng cạnh thanh địa chỉ, mở quyền của trang, đổi Thông báo thành Cho phép, rồi tải lại trang. Nếu đã thêm app vào màn hình chính, hãy đổi trong phần Cài đặt của máy.";
  } else if (state === "unsupported") {
    hint = "Trình duyệt này không hỗ trợ push.";
  }

  return (
    <section className="rounded-lg border border-(--ke) bg-(--giay) p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-(--chu)">
            Push trên thiết bị này
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-(--chi)">
            Báo khi đồng bộ tìm thấy mục mới, đổi giờ, đổi địa điểm hoặc báo
            hủy. Push chỉ ghi tiêu đề và giờ. Trên máy tính, trình duyệt cần
            đang chạy.
          </p>
        </div>
        {showSwitch ? (
          <button
            type="button"
            role="switch"
            aria-checked={isOn}
            aria-label="Push trên thiết bị này"
            aria-busy={busy}
            disabled={busy}
            onClick={() => void handleToggle()}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
              isOn ? "bg-(--muc)" : "bg-(--nhap)"
            }`}
          >
            <span
              className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                isOn ? "translate-x-5" : ""
              }`}
            />
          </button>
        ) : null}
      </div>
      {hint ? (
        <p className="mt-3 rounded-md bg-(--ban) px-3 py-2 text-xs leading-relaxed text-(--chu)">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-md bg-(--do-nhat) px-3 py-2 text-xs text-(--do)"
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}
