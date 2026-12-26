import type {
  AiReader,
  Clock,
  NoticeSource,
  PushSender,
} from "@/core/ports";
import type {
  AiBatchOutput,
  ConnectionRecord,
  ExistingItemSummary,
  PushPayload,
  PushSubscriptionRecord,
  RawNotice,
} from "@/core/types";

export class FakeClock implements Clock {
  private current: Date;

  constructor(initial: Date | string = "2027-01-05T02:00:00.000Z") {
    this.current = typeof initial === "string" ? new Date(initial) : new Date(initial.getTime());
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  set(next: Date | string): void {
    this.current = typeof next === "string" ? new Date(next) : new Date(next.getTime());
  }

  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export class FakeNoticeSource implements NoticeSource {
  private notices: RawNotice[];
  private subjects: Record<string, { subject?: string; webUrl?: string }>;
  public revokedConnectionIds: string[] = [];
  public fetchCalls: Array<{
    connectionId: string;
    since?: Date;
    limit: number;
    isInitial: boolean;
  }> = [];

  constructor(
    notices: RawNotice[] = [],
    subjects: Record<string, { subject?: string; webUrl?: string }> = {}
  ) {
    this.notices = notices;
    this.subjects = subjects;
  }

  setNotices(notices: RawNotice[]): void {
    this.notices = notices;
  }

  async fetchNotices(
    connection: ConnectionRecord,
    opts: { since?: Date; limit: number; isInitial: boolean }
  ): Promise<{ notices: RawNotice[]; nextCursor?: string }> {
    this.fetchCalls.push({
      connectionId: connection.id,
      since: opts.since,
      limit: opts.limit,
      isInitial: opts.isInitial,
    });
    return { notices: this.notices.slice(0, opts.limit) };
  }

  async fetchLiveSubjects(
    _connection: ConnectionRecord,
    externalIds: string[]
  ): Promise<Record<string, { subject?: string; webUrl?: string }>> {
    const out: Record<string, { subject?: string; webUrl?: string }> = {};
    for (const id of externalIds) {
      if (this.subjects[id]) {
        out[id] = this.subjects[id];
      }
    }
    return out;
  }

  async revokeAccess(connection: ConnectionRecord): Promise<void> {
    this.revokedConnectionIds.push(connection.id);
  }
}

export type FakeAiHandler = (input: {
  notices: RawNotice[];
  existingItems: ExistingItemSummary[];
  nowIso: string;
}) => AiBatchOutput | Promise<AiBatchOutput>;

export class FakeAiReader implements AiReader {
  private handler: FakeAiHandler;
  public calls: Array<{
    notices: RawNotice[];
    existingItems: ExistingItemSummary[];
    nowIso: string;
  }> = [];

  constructor(handler?: FakeAiHandler) {
    this.handler =
      handler ??
      (({ notices }) => ({
        results: notices.map((n) => ({
          externalId: n.externalId,
          hasSchedule: false,
          items: [],
        })),
      }));
  }

  setHandler(handler: FakeAiHandler): void {
    this.handler = handler;
  }

  async extractBatch(input: {
    notices: RawNotice[];
    existingItems: ExistingItemSummary[];
    nowIso: string;
  }): Promise<AiBatchOutput> {
    this.calls.push(input);
    return this.handler(input);
  }
}

export class FakePushSender implements PushSender {
  public sent: Array<{
    subscription: PushSubscriptionRecord;
    payload: PushPayload;
  }> = [];
  private goneEndpoints = new Set<string>();

  markEndpointGone(endpoint: string): void {
    this.goneEndpoints.add(endpoint);
  }

  async send(
    subscription: PushSubscriptionRecord,
    payload: PushPayload
  ): Promise<{ ok: boolean; gone?: boolean; error?: string }> {
    if (this.goneEndpoints.has(subscription.endpoint)) {
      return { ok: false, gone: true, error: "410 Gone" };
    }
    this.sent.push({ subscription, payload });
    return { ok: true };
  }
}
