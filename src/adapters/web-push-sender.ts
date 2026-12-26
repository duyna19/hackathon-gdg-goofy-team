import { sendNotification, type RequestOptions } from "web-push";
import type { PushSender } from "@/core/ports";
import type { PushPayload, PushSubscriptionRecord } from "@/core/types";

const PUSH_TIMEOUT_MS = 8_000;
const PUSH_TTL_SECONDS = 12 * 60 * 60;

/**
 * Push services used by current browsers. The server POSTs to whatever endpoint the
 * browser registered, so anything else is rejected to avoid server-side request forgery.
 */
const ALLOWED_PUSH_HOSTS = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "notify.windows.com",
  "push.apple.com",
];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port || url.username) return false;
  return ALLOWED_PUSH_HOSTS.some(
    (host) => url.hostname === host || url.hostname.endsWith(`.${host}`)
  );
}

export interface WebPushSenderOptions {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export class WebPushSender implements PushSender {
  private readonly requestOptions: RequestOptions;

  constructor(options: WebPushSenderOptions) {
    this.requestOptions = {
      vapidDetails: options,
      TTL: PUSH_TTL_SECONDS,
      urgency: "high",
      timeout: PUSH_TIMEOUT_MS,
    };
  }

  async send(
    subscription: PushSubscriptionRecord,
    payload: PushPayload
  ): Promise<{ ok: boolean; gone?: boolean; error?: string }> {
    try {
      await sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        JSON.stringify(payload),
        this.requestOptions
      );
      return { ok: true };
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode;
      return {
        ok: false,
        gone: statusCode === 404 || statusCode === 410,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
