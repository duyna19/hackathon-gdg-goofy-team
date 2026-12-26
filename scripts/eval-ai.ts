/**
 * Đo AI trên dữ liệu mẫu, qua đúng module lõi mà Xem thử dùng.
 *   npm run eval:ai            gọi Gemini thật và lưu báo cáo vào docs/ai-eval/
 *   npm run eval:ai -- --dry   dùng đáp án thay cho AI, để kiểm tra chính phép đo
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { DEFAULT_GEMINI_MODEL, GeminiAiReader } from "@/adapters/gemini-reader";
import { FakeAiReader, FakeNoticeSource, FakePushSender } from "@/adapters/fakes";
import { MemoryStore } from "@/adapters/memory-store";
import { createUniFlowCore } from "@/core/engine";
import type { AiReader } from "@/core/ports";
import { makeNoticeKey } from "@/core/rules";
import { buildSampleDataset, type SampleDataset } from "@/core/sample-data";
import {
  formatVietnamTimestamp,
  getVietnamDateString,
  getVietnamTimeString,
} from "@/core/time";
import type { AiExtractedItem, ScheduleItemView } from "@/core/types";

interface ExpectedItem {
  key: string;
  noticeIds: string[];
  value: AiExtractedItem;
  isUpdate: boolean;
}

const CATEGORIES = [
  "Lọc",
  "Loại mục",
  "Ngày giờ",
  "Địa điểm",
  "Gộp",
  "Cập nhật",
  "Báo hủy",
  "Lịch lặp",
  "Trích dẫn nguyên văn",
] as const;
type Category = (typeof CATEGORIES)[number];

const NOT_FOUND = "không có mục lịch nào";

/** Final value of each schedule item: official value first, then each notice in order. */
function buildExpectedItems(dataset: SampleDataset): ExpectedItem[] {
  const byKey = new Map<string, ExpectedItem>();
  for (const { notice, expected } of dataset.notices) {
    for (const { itemKey, ...fields } of expected) {
      const official = dataset.officialItems.find((o) => o.itemKey === itemKey);
      const entry = byKey.get(itemKey) ?? {
        key: itemKey,
        noticeIds: [],
        value: official?.extracted ?? fields,
        isUpdate: Boolean(official),
      };
      const stated = Object.fromEntries(
        Object.entries(fields).filter(([, v]) => v !== undefined)
      );
      entry.value = { ...entry.value, ...stated };
      entry.noticeIds.push(notice.externalId);
      byKey.set(itemKey, entry);
    }
  }
  return [...byKey.values()];
}

/** An AI reader that answers with the answer key. */
function createAnswerKeyReader(dataset: SampleDataset): AiReader {
  return new FakeAiReader(({ notices, existingItems }) => ({
    results: notices.map((notice) => {
      const expected =
        dataset.notices.find((n) => n.notice.externalId === notice.externalId)
          ?.expected ?? [];
      return {
        externalId: notice.externalId,
        hasSchedule: expected.length > 0,
        items: expected.map(({ itemKey, ...fields }) => ({
          ...fields,
          batchGroupKey: itemKey,
          matchedItemId: existingItems.find(
            (e) =>
              e.title ===
              dataset.officialItems.find((o) => o.itemKey === itemKey)
                ?.extracted.title
          )?.id,
        })),
      };
    }),
  }));
}

function effective(item: ScheduleItemView) {
  const p = item.pendingUpdate;
  return {
    date: p?.date ?? item.date,
    startTime: p?.startTime ?? item.startTime,
    endTime: p?.endTime ?? item.endTime,
    location: p?.location ?? item.location,
    isCancelled: p?.isCancelled ?? item.isCancelled,
  };
}

function formatWhen(v: { date?: string; startTime?: string; endTime?: string }) {
  if (!v.date && !v.startTime) return "không có ngày giờ";
  const time = [v.startTime, v.endTime].filter(Boolean).join("–");
  return `${v.date ?? "không có ngày"}${time ? ` ${time}` : ", không có giờ"}`;
}

/** "Phòng B204" and "B204" are the same place. */
function normalizeLocation(value?: string): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/^phòng\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function main() {
  const dry = process.argv.includes("--dry");
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!dry && !apiKey) {
    throw new Error("Thiếu GEMINI_API_KEY trong .env.local.");
  }

  const startedAt = new Date();
  const model = dry
    ? "đáp án (chạy khô)"
    : process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const dataset = buildSampleDataset(startedAt);
  const store = new MemoryStore();
  const core = createUniFlowCore({
    noticeSource: new FakeNoticeSource(),
    aiReader: dry
      ? createAnswerKeyReader(dataset)
      : new GeminiAiReader({ apiKey: apiKey!, model }),
    store,
    pushSender: new FakePushSender(),
    clock: { now: () => startedAt },
  });

  const user = await core.startDemoSession();
  const result = await core.loadSampleData(user.id);
  if (result.status !== "loaded") {
    throw new Error(`${result.message} ${result.error ?? ""}`.trim());
  }
  const elapsedSeconds = (Date.now() - startedAt.getTime()) / 1000;

  const view = await core.getScheduleView(user.id);
  const filtered = new Set(
    (await core.listFilteredNotices(user.id)).map((f) => f.externalId)
  );
  const items = [
    ...new Map(
      [...view.officialItems, ...view.draftItems].map((i) => [i.id, i])
    ).values(),
  ];
  const citedSamples = (item: ScheduleItemView) =>
    item.citations
      .map((c) => c.externalId)
      .filter((id) => dataset.notices.some((n) => n.notice.externalId === id));

  const score = new Map<Category, { ok: number; total: number }>(
    CATEGORIES.map((c) => [c, { ok: 0, total: 0 }])
  );
  const mistakes: string[] = [];
  const check = (
    category: Category,
    ok: boolean,
    where: string,
    expected: string,
    actual: string
  ) => {
    const entry = score.get(category)!;
    entry.total += 1;
    if (ok) entry.ok += 1;
    else {
      mistakes.push(
        `**${category}**, ${where}: mong đợi ${expected}, nhận được ${actual}`
      );
    }
  };

  for (const { notice, expected } of dataset.notices) {
    const shouldFilter = expected.length === 0;
    const wasFiltered = filtered.has(notice.externalId);
    check(
      "Lọc",
      shouldFilter === wasFiltered,
      notice.externalId,
      shouldFilter ? "bị lọc" : "có lịch",
      wasFiltered ? "bị lọc" : "có lịch"
    );
  }

  const used = new Set<string>();
  for (const expected of buildExpectedItems(dataset)) {
    const where = `${expected.noticeIds.join(" + ")} (${expected.value.title})`;
    const officialSeed = dataset.officialItems.find(
      (o) => o.itemKey === expected.key
    );
    const candidates = items.filter(
      (item) =>
        !used.has(item.id) &&
        citedSamples(item).some((id) => expected.noticeIds.includes(id))
    );
    const found =
      candidates.find(
        (item) =>
          officialSeed &&
          item.citations.some(
            (c) =>
              c.noticeKey ===
              makeNoticeKey(
                officialSeed.notice.source,
                officialSeed.notice.externalId
              )
          )
      ) ??
      candidates.find((item) => item.kind === expected.value.kind) ??
      candidates[0];
    if (found) used.add(found.id);
    const actual = found ? effective(found) : undefined;

    check(
      "Loại mục",
      found?.kind === expected.value.kind,
      where,
      expected.value.kind,
      found?.kind ?? NOT_FOUND
    );
    check(
      "Ngày giờ",
      actual !== undefined &&
        actual.date === expected.value.date &&
        actual.startTime === expected.value.startTime &&
        actual.endTime === expected.value.endTime,
      where,
      formatWhen(expected.value),
      actual ? formatWhen(actual) : NOT_FOUND
    );
    check(
      "Địa điểm",
      actual !== undefined &&
        normalizeLocation(actual.location) ===
          normalizeLocation(expected.value.location),
      where,
      expected.value.location ?? "không có địa điểm",
      actual ? (actual.location ?? "không có địa điểm") : NOT_FOUND
    );

    const cited = found ? [...new Set(citedSamples(found))].sort() : [];
    check(
      "Gộp",
      cited.join() === [...expected.noticeIds].sort().join(),
      where,
      `mục lịch gồm đúng ${expected.noticeIds.join(" + ")}`,
      cited.length > 0 ? `mục lịch gồm ${cited.join(" + ")}` : NOT_FOUND
    );

    if (expected.isUpdate) {
      const isCancellation = expected.value.isCancelled === true;
      check(
        isCancellation ? "Báo hủy" : "Cập nhật",
        Boolean(found?.pendingUpdate) &&
          Boolean(found?.pendingUpdate?.isCancelled) === isCancellation,
        where,
        `${isCancellation ? "báo hủy" : "bản cập nhật"} chờ duyệt trên mục chính thức`,
        found?.pendingUpdate
          ? found.pendingUpdate.isCancelled
            ? "báo hủy"
            : "bản cập nhật"
          : "không có bản cập nhật"
      );
    } else if (actual?.isCancelled) {
      check("Báo hủy", false, where, "không hủy", "báo hủy");
    }

    if (expected.value.isRecurring || found?.isRecurring) {
      check(
        "Lịch lặp",
        Boolean(expected.value.isRecurring) === Boolean(found?.isRecurring),
        where,
        expected.value.isRecurring ? "lịch lặp" : "không lặp",
        found?.isRecurring ? "lịch lặp" : "không lặp"
      );
    }

    for (const noticeId of expected.noticeIds) {
      const citation = found?.citations.find((c) => c.externalId === noticeId);
      check(
        "Trích dẫn nguyên văn",
        Boolean(citation?.quote),
        `${noticeId} (${expected.value.title})`,
        "câu trích có nguyên văn trong thông báo",
        citation ? "câu trích không khớp nguyên văn" : "không có trích dẫn"
      );
    }
  }

  const extras = items.filter(
    (item) => !used.has(item.id) && citedSamples(item).length > 0
  );
  for (const item of extras) {
    mistakes.push(
      `**Mục thừa**, ${citedSamples(item).join(" + ")}: tạo thêm “${item.title}” (${item.displayTime})`
    );
  }

  const report = [
    "# Kết quả đo AI trên dữ liệu mẫu",
    "",
    `- Đo lúc: ${formatVietnamTimestamp(startedAt.toISOString())} (giờ Việt Nam)`,
    `- Model: ${model}`,
    `- Số thông báo: ${dataset.notices.length}, gửi trong một lần gọi AI`,
    `- Thời gian xử lý: ${elapsedSeconds.toFixed(1)} giây`,
    "",
    "Đây là dữ liệu giả lập do nhóm tự soạn. Kết quả của một lần chạy này không cho biết AI đọc đúng bao nhiêu trên hộp thư thật, và có thể khác ở lần chạy sau.",
    "",
    "| Phần | Đúng / tổng |",
    "|---|---|",
    ...CATEGORIES.map((c) => {
      const { ok, total } = score.get(c)!;
      return `| ${c} | ${ok}/${total} |`;
    }),
    "",
    "Lọc tính theo thông báo, trích dẫn tính theo từng lần một thông báo được dẫn, các phần còn lại tính theo mục lịch. Địa điểm bỏ qua chữ “Phòng” và hoa thường.",
    "",
    "## Chỗ sai",
    "",
    ...(mistakes.length > 0
      ? mistakes.map((m) => `- ${m}`)
      : ["Không có chỗ sai nào trong lần đo này."]),
    "",
  ].join("\n");

  console.log(report);
  if (dry) {
    if (mistakes.length > 0) process.exitCode = 1;
    return;
  }

  const stamp = `${getVietnamDateString(startedAt)}-${getVietnamTimeString(startedAt).replace(":", "")}`;
  const file = `docs/ai-eval/${stamp}-${model.replace(/[^\w.-]/g, "_")}.md`;
  mkdirSync("docs/ai-eval", { recursive: true });
  writeFileSync(file, report, "utf8");
  console.log(`Đã lưu ${file}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
