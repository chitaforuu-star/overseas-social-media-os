import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import {
  confirmAndBatchImport,
  createDeterministicImportId,
  dryRunCreatorImport,
  normalizeFollowers,
  parseCreatorImportFile,
} from "../lib/creator-import";
import type { CreatorRecord, ImportRow } from "../lib/os-types";
import type { CreatorImportInsert } from "../lib/creator-import";
import { summarizeProfileUrl } from "../lib/social-profile";

const headers = ["序号", "网红昵称", "网红性别", "账号类型", "主页链接", "国家", "粉丝量", "合作型号", "合作形式", "合作价格", "是否沟通", "日期", "备注", "联系方式", "进度"];

function importRow(rowNumber: number, values: string[], sheetName = "YouTube&Tik Tok"): ImportRow {
  return {
    rowNumber,
    sheetName,
    fileIdentity: "fixture-file-identity",
    values: Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])),
  };
}

function existingCreator(overrides: Partial<CreatorRecord> = {}): CreatorRecord {
  return {
    id: "existing-1", creatorName: "Same Name", handle: "known", platform: "TikTok",
    profileLink: "https://www.tiktok.com/@known", country: "US", language: "", niche: "",
    keyword: "", followers: "111000", averageViews: "", engagementRate: "", email: "known@example.com",
    whatsapp: "", instagram: "", tiktok: "", youtube: "", facebook: "", status: "new", rate: "",
    nextStep: "", notes: "", ...overrides,
  };
}

test("normalizes historical follower units and rejects malformed values", () => {
  const cases: Array<[string, number]> = [
    ["11.1W", 111000], ["7.9w", 79000], ["35.5K", 35500], ["339.9k", 339900],
    ["1.14W", 11400], ["3.22W", 32200], ["9.21w", 92100], ["1.5万", 15000],
    ["12.5K", 12500], ["1.2M", 1200000], ["6650", 6650], ["1.2 万", 12000],
    ["12,345", 12345], [" 6,650 ", 6650], ["  12,345  ", 12345],
  ];
  for (const [value, expected] of cases) assert.equal(normalizeFollowers(value).value, expected, value);
  assert.equal(normalizeFollowers(12345).value, 12345);
  assert.match(normalizeFollowers("many").error ?? "", /Invalid follower count/);
  assert.match(normalizeFollowers("1.2345K").error ?? "", /exact safe integer/);
  assert.match(normalizeFollowers("12.5B").error ?? "", /Invalid follower count/);
});

test("extracts Instagram handles from www profile URLs for Creator saves", () => {
  assert.deepEqual(summarizeProfileUrl("https://www.instagram.com/iamcorn_/"), {
    platform: "Instagram",
    handle: "iamcorn_",
    creatorName: "@iamcorn_",
  });
});

test("parses CSV rows, maps historical fields and preserves source row reference", async () => {
  const csv = [
    headers.join(","),
    ["1", "Ava", "女", "Home", "https://www.youtube.com/@ava", "US", "11.1W", "Mirror", "Gifted", "$200", "是", "2024-03-01", "Good fit", "ava@example.com", "已联系"].join(","),
  ].join("\n");
  const rows = await parseCreatorImportFile("history.csv", new TextEncoder().encode(csv).buffer);
  const preview = dryRunCreatorImport("history.csv", rows, [], "batch-1");
  assert.equal(preview.counts.NEW, 1);
  const row = preview.rows[0];
  assert.equal(row.creator.followers, 111000);
  assert.equal(row.creator.platform, "YouTube");
  assert.equal(row.creator.source, "historical:CSV");
  assert.equal(row.creator.sourceRowNumber, 2);
  assert.equal(row.creator.email, "ava@example.com");
  assert.equal(row.creator.contactMethod, "email");
  assert.equal(row.creator.contactDetails, "ava@example.com");
  assert.equal(row.creator.contacted, true);
});

test("creates stable import IDs from user, file identity, sheet, and source row", async () => {
  const id = await createDeterministicImportId("user-1", "file-sha-256", "Sheet A", 2);
  assert.equal(id, await createDeterministicImportId("user-1", "file-sha-256", "Sheet A", 2));
  assert.notEqual(id, await createDeterministicImportId("user-2", "file-sha-256", "Sheet A", 2));
  assert.notEqual(id, await createDeterministicImportId("user-1", "other-file", "Sheet A", 2));
  assert.notEqual(id, await createDeterministicImportId("user-1", "file-sha-256", "Sheet B", 2));
  assert.notEqual(id, await createDeterministicImportId("user-1", "file-sha-256", "Sheet A", 3));
});

test("re-uploading identical CSV bytes yields the same file identity", async () => {
  const csv = `${headers.join(",")}\n1,Ava,,,https://www.youtube.com/@ava,,,,,,,,,,`;
  const bytes = new TextEncoder().encode(csv).buffer;
  const first = await parseCreatorImportFile("history.csv", bytes);
  const second = await parseCreatorImportFile("history.csv", bytes.slice(0));
  assert.equal(first[0].fileIdentity, second[0].fileIdentity);
});

test("reads only usable XLSX sheets and keeps each source sheet", async () => {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet("Cover").addRow(["Summary"]);
  const sheet = workbook.addWorksheet("Instagram&Facebook");
  sheet.addRow(headers);
  sheet.addRow(["2", "Mia", "女", "Lifestyle", "https://instagram.com/mia/", "CA", "7.9w", "Lamp", "Paid", "300", "否", "", "", "@mia", "New"]);
  sheet.addRow(["3", "Numeric Cell", "", "Lifestyle", "https://instagram.com/numeric/", "CA", 12345, "", "", "", "否", "", "", "", "New"]);
  const buffer = await workbook.xlsx.writeBuffer();
  const rows = await parseCreatorImportFile("history.xlsx", buffer);
  const preview = dryRunCreatorImport("history.xlsx", rows, [], "batch-2");
  assert.equal(preview.rows.length, 2);
  assert.equal(preview.rows[0].sheetName, "Instagram&Facebook");
  assert.equal(preview.rows[0].creator.source, "historical:Instagram&Facebook");
  assert.equal(preview.rows[0].creator.followers, 79000);
  assert.equal(preview.rows[1].creator.followers, 12345);
});

test("uses XLSX YouTube hyperlink targets instead of display text", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("YouTube&Tik Tok");
  sheet.addRow(headers);
  const row = sheet.addRow(["1", "De Tranquis", "", "", "De Tranquis - YouTube", "ES", "1.14W"]);
  row.getCell(5).value = {
    text: "De Tranquis - YouTube",
    hyperlink: "https://www.youtube.com/@DeTranquis/videos",
  };

  const rows = await parseCreatorImportFile("youtube-links.xlsx", await workbook.xlsx.writeBuffer());
  const preview = dryRunCreatorImport("youtube-links.xlsx", rows, [], "youtube-link");
  assert.equal(preview.rows[0].creator.platform, "YouTube");
  assert.equal(preview.rows[0].creator.handle, "detranquis");
  assert.equal(preview.rows[0].creator.profileLink, "https://youtube.com/@detranquis/videos");
  assert.equal(preview.rows[0].classification, "NEW");
});

test("uses XLSX Instagram hyperlink targets instead of display text", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Instagram&Facebook");
  sheet.addRow(headers);
  const row = sheet.addRow(["1", "Corn", "", "", "Instagram profile", "US", "6650"]);
  row.getCell(5).value = {
    text: "Instagram profile",
    hyperlink: "https://www.instagram.com/iamcorn_/",
  };

  const rows = await parseCreatorImportFile("instagram-links.xlsx", await workbook.xlsx.writeBuffer());
  const preview = dryRunCreatorImport("instagram-links.xlsx", rows, [], "instagram-link");
  assert.equal(preview.rows[0].creator.platform, "Instagram");
  assert.equal(preview.rows[0].creator.handle, "iamcorn_");
  assert.equal(preview.rows[0].creator.profileLink, "https://instagram.com/iamcorn_");
  assert.equal(preview.rows[0].classification, "NEW");
});

test("keeps ordinary XLSX URL text and rejects plain text without a hyperlink", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Links");
  sheet.addRow(headers);
  sheet.addRow(["1", "Plain URL", "", "", "https://www.youtube.com/@plain", "US", "6650"]);
  sheet.addRow(["2", "Display Text", "", "", "Creator channel - YouTube", "US", "6650"]);

  const rows = await parseCreatorImportFile("plain-text.xlsx", await workbook.xlsx.writeBuffer());
  const preview = dryRunCreatorImport("plain-text.xlsx", rows, [], "plain-text");
  assert.equal(preview.rows[0].creator.platform, "YouTube");
  assert.equal(preview.rows[0].creator.handle, "plain");
  assert.equal(preview.rows[0].classification, "NEW");
  assert.equal(preview.rows[1].classification, "INVALID");
  assert.ok(preview.rows[1].validationErrors.some((error) => error.code === "invalid_profile_url"));
});

test("does not fall back to display text when an XLSX hyperlink target is invalid", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Invalid Link");
  sheet.addRow(headers);
  const row = sheet.addRow(["1", "Broken", "", "", "https://www.youtube.com/@valid-display", "US", "6650"]);
  row.getCell(5).value = {
    text: "https://www.youtube.com/@valid-display",
    hyperlink: "https://[invalid",
  };

  const rows = await parseCreatorImportFile("invalid-target.xlsx", await workbook.xlsx.writeBuffer());
  const preview = dryRunCreatorImport("invalid-target.xlsx", rows, [], "invalid-target");
  assert.equal(preview.rows[0].classification, "INVALID");
  assert.ok(preview.rows[0].validationErrors.some((error) => error.code === "invalid_profile_url"));
});

test("classifies invalid, possible duplicate and new rows without name-only matches", () => {
  const rows = [
    importRow(2, ["1", "Same Name", "", "", "https://www.tiktok.com/@known", "", "2K"]),
    importRow(3, ["2", "Same Name", "", "", "https://www.instagram.com/other/", "", "2K"]),
    importRow(4, ["3", "", "", "", "", "", "bad"]),
  ];
  const preview = dryRunCreatorImport("same.csv", rows, [existingCreator()], "batch-3");
  assert.deepEqual(preview.counts, { NEW: 1, POSSIBLE_DUPLICATE: 1, INVALID: 1 });
  assert.equal(preview.rows[0].duplicateMatches[0].matchedBy, "platform_handle");
  assert.equal(preview.rows[1].duplicateMatches.length, 0);
});

test("dry run handles a 10,000-row input", () => {
  const rows = Array.from({ length: 10_000 }, (_, index) => importRow(index + 2, [
    String(index + 1), "Shared display name", "", "", `https://www.tiktok.com/@creator${index}`,
    "", "6650", "", "", "", "否", "", "", "", "",
  ]));
  const preview = dryRunCreatorImport("10k.csv", rows, [], "batch-10k");
  assert.equal(preview.rows.length, 10_000);
  assert.equal(preview.counts.NEW, 10_000);
  assert.equal(preview.counts.POSSIBLE_DUPLICATE, 0);
});

test("confirm imports NEW rows only in batches and assigns the authenticated user", async () => {
  const rows = [
    importRow(2, ["1", "Fresh", "", "", "https://www.youtube.com/@fresh", "", "10K"]),
    importRow(3, ["2", "Duplicate", "", "", "https://www.tiktok.com/@known", "", "10K"]),
    importRow(4, ["3", "Invalid", "", "", "", "", "not-a-number"]),
  ];
  const preview = dryRunCreatorImport("batch.csv", rows, [existingCreator()], "batch-4");
  await assert.rejects(() => confirmAndBatchImport(preview, { confirmed: false, userId: "user-1" }, async () => 0), /Explicit confirmation/);
  const written: Array<{ user_id: string; source: string; source_row_number: number }> = [];
  const report = await confirmAndBatchImport(preview, { confirmed: true, userId: "user-1" }, async (batch) => {
    written.push(...batch);
    return batch.length;
  }, 1);
  assert.equal(report.inserted, 1);
  assert.equal(report.updated, 0);
  assert.equal(report.skipped, 2);
  assert.equal(report.skippedDuplicate, 1);
  assert.equal(report.skippedInvalid, 1);
  assert.equal(written[0].user_id, "user-1");
  assert.equal(written[0].source, "historical:YouTube&Tik Tok");
  assert.equal(written[0].source_row_number, 2);
});

function validImportPreview(rowCount = 1) {
  const rows = Array.from({ length: rowCount }, (_, index) => importRow(index + 2, [
    String(index + 1), `Creator ${index + 1}`, "", "", `https://www.youtube.com/@creator${index + 1}`, "", "6650",
  ]));
  return dryRunCreatorImport("history.csv", rows, [], "stable-batch");
}

test("repeating the same import skips existing stable IDs without creating duplicates", async () => {
  const preview = validImportPreview();
  const stored = new Map<string, CreatorImportInsert>();
  const writer = async (batch: CreatorImportInsert[]) => {
    let inserted = 0;
    for (const row of batch) {
      if (stored.has(row.id)) continue;
      stored.set(row.id, row);
      inserted += 1;
    }
    return inserted;
  };
  const first = await confirmAndBatchImport(preview, { confirmed: true, userId: "user-1" }, writer);
  const second = await confirmAndBatchImport(preview, { confirmed: true, userId: "user-1" }, writer);
  assert.equal(first.inserted, 1);
  assert.equal(second.inserted, 0);
  assert.equal(second.alreadyImported, 1);
  assert.equal(stored.size, 1);
});

test("a newly prepared preview recognizes rows imported by an earlier upload", async () => {
  const source = importRow(2, ["1", "Creator 1", "", "", "https://www.youtube.com/@creator1", "", "6650"]);
  const id = await createDeterministicImportId("user-1", source.fileIdentity ?? "", source.sheetName, source.rowNumber);
  const preview = dryRunCreatorImport("history.csv", [source], [existingCreator({ id })], "retry-batch", new Set([`${source.sheetName}\u0000${source.rowNumber}`]));
  let writerCalls = 0;
  const result = await confirmAndBatchImport(preview, { confirmed: true, userId: "user-1" }, async () => {
    writerCalls += 1;
    return 0;
  });
  assert.equal(writerCalls, 0);
  assert.equal(result.alreadyImported, 1);
  assert.equal(result.skippedDuplicate, 0);
});

test("partial import can be retried and inserts only rows missing after the first attempt", async () => {
  const preview = validImportPreview(3);
  const stored = new Map<string, CreatorImportInsert>();
  let failRowThreeOnce = true;
  const writer = async (batch: CreatorImportInsert[]) => {
    const row = batch[0];
    if (row.source_row_number === 3 && failRowThreeOnce) {
      failRowThreeOnce = false;
      throw new Error("temporary batch failure");
    }
    if (stored.has(row.id)) return 0;
    stored.set(row.id, row);
    return 1;
  };
  const first = await confirmAndBatchImport(preview, { confirmed: true, userId: "user-1" }, writer, 1);
  assert.equal(first.inserted, 2);
  assert.equal(first.failed, 1);
  assert.ok(first.errors.some((error) => error.code === "batch_insert_failed" && error.rowNumber === 3));
  const retry = await confirmAndBatchImport(preview, { confirmed: true, userId: "user-1" }, writer, 1);
  assert.equal(retry.inserted, 1);
  assert.equal(retry.alreadyImported, 2);
  assert.equal(retry.failed, 0);
  assert.equal(stored.size, 3);
});

test("re-import skips an existing row and preserves Creator CRM edits", async () => {
  const preview = validImportPreview();
  const stored = new Map<string, CreatorImportInsert>();
  const writer = async (batch: CreatorImportInsert[]) => {
    let inserted = 0;
    for (const row of batch) {
      if (stored.has(row.id)) continue;
      stored.set(row.id, row);
      inserted += 1;
    }
    return inserted;
  };
  await confirmAndBatchImport(preview, { confirmed: true, userId: "user-1" }, writer);
  const [id, original] = [...stored.entries()][0];
  stored.set(id, { ...original, name: "Manually edited in CRM", followers: 999_999 });
  const result = await confirmAndBatchImport(preview, { confirmed: true, userId: "user-1" }, writer);
  assert.equal(result.alreadyImported, 1);
  assert.equal(stored.get(id)?.name, "Manually edited in CRM");
  assert.equal(stored.get(id)?.followers, 999_999);
});

import { loadCreatorImportCandidates } from "../lib/creator-import-existing";
import type { SupabaseClient } from "@supabase/supabase-js";

function indexClient(total: number, cap = 500, failAt = -1) {
  const calls: number[] = [];
  const query = {
    select(columns: string, options: unknown) {
      assert.equal(columns, "id,platform,handle,profile_url,email");
      assert.deepEqual(options, { count: "exact" }); return query;
    },
    eq(column: string, value: string) { assert.equal(column, "user_id"); assert.equal(value, "current-user"); return query; },
    order(column: string, options: unknown) { assert.equal(column, "id"); assert.deepEqual(options, { ascending: true }); return query; },
    async range(from: number, to: number) {
      calls.push(from); assert.equal(to - from + 1, 500);
      if (from === failAt) return { data: null, count: total, error: { message: "offline" } };
      return { count: total, error: null, data: Array.from({ length: Math.min(cap, total - from) }, (_, i) => ({
        id: `id-${from + i}`, platform: "Instagram", handle: `creator${from + i}`, profile_url: null, email: null,
      })) };
    },
  };
  return { calls, client: { from(table: string) { assert.equal(table, "creator_crm_creators"); return query; } } as unknown as SupabaseClient };
}

test("duplicate index reads all 7433 / 20000 records with minimal user-scoped pages", async () => {
  for (const total of [0, 7433, 20000]) {
    const { client, calls } = indexClient(total);
    const records = await loadCreatorImportCandidates(client, "current-user");
    assert.equal(records.length, total);
    assert.equal(calls.length, Math.max(1, Math.ceil(total / 500)));
    if (total) {
      const row = importRow(2, ["", "Last creator", "", "", `https://instagram.com/creator${total - 1}/reels/`]);
      assert.equal(dryRunCreatorImport("different-file.xlsx", [row], records).counts.POSSIBLE_DUPLICATE, 1);
    }
  }
});

test("duplicate scan handles smaller API caps and rejects failed scans", async () => {
  const limited = indexClient(1201, 100);
  assert.equal((await loadCreatorImportCandidates(limited.client, "current-user")).length, 1201);
  await assert.rejects(loadCreatorImportCandidates(indexClient(2000, 500, 500).client, "current-user"), /offline/);
  await assert.rejects(loadCreatorImportCandidates(indexClient(1).client, ""), /Sign in/);
});

test("cross-file duplicate signals preserve case normalization, profile tabs and email-only warnings", () => {
  const cases = [
    { url: "https://instagram.com/KNOWN/reels/", existing: existingCreator({ platform: "INSTAGRAM", handle: "@Known" }), signal: "platform_handle" },
    { url: "https://instagram.com/known/videos/", existing: existingCreator({ platform: "", handle: "", profileLink: "https://www.instagram.com/KNOWN/" }), signal: "platform_handle" },
    { url: "https://example.com/Creator/", existing: existingCreator({ platform: "", handle: "", profileLink: "https://www.example.com/creator" }), signal: "profile_url" },
    { url: "https://instagram.com/unrelated/", existing: existingCreator({ email: "KNOWN@EXAMPLE.COM" }), signal: "email" },
  ];
  for (const item of cases) {
    const row = importRow(2, ["", "Another name", "", "", item.url, "", "", "", "", "", "", "", "", "known@example.com"]);
    row.fileIdentity = "a-different-file";
    const preview = dryRunCreatorImport("another.xlsx", [row], [item.existing]);
    assert.equal(preview.counts.POSSIBLE_DUPLICATE, 1);
    assert.equal(preview.rows[0].duplicateMatches[0].matchedBy, item.signal);
    if (item.signal === "email") assert.equal(preview.rows[0].duplicateMatches[0].confidence, "supporting");
  }
});

test("imports research workbook aliases across sheets, skips cover and blank rows", async () => {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet("Notes").addRow(["说明", "限制"]);
  const sheet = workbook.addWorksheet("候选名单");
  sheet.addRow(["平台", "国家", "达人ID", "主页链接", "粉丝量", "达人分类", "近10条短视频均播", "商务邮箱", "公开商务WhatsApp", "公开报价", "数据来源", "核查日期"]);
  sheet.addRow(["Instagram Reels", "美国（公开简介）", "@sample", "https://instagram.com/sample", "12.5K", "Lifestyle", "5000", "sample@example.com", "Unknown", "USD 100", "Public profile", "2026-12-31"]);
  sheet.addRow([]);
  sheet.addRow(["YouTube Shorts", "Unknown", "@other", "Unknown（未核验主页）", "34.6K claimed（来源冲突）", "Comedy", "Unknown", "Unknown", "Unknown"]);
  const rows = await parseCreatorImportFile("research.xlsx", await workbook.xlsx.writeBuffer());
  const preview = dryRunCreatorImport("research.xlsx", rows, []);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.rowNumber), [2, 4]);
  assert.deepEqual(preview.counts, { NEW: 2, POSSIBLE_DUPLICATE: 0, INVALID: 0 });
  const [first, second] = preview.rows;
  assert.equal(first.creator.platform, "Instagram");
  assert.equal(first.creator.creatorName, "@sample");
  assert.equal(first.creator.handle, "sample");
  assert.equal(first.creator.country, "US");
  assert.equal(first.creator.followers, 12500);
  assert.equal(first.creator.averageViews, 5000);
  assert.equal(first.creator.email, "sample@example.com");
  assert.equal(first.creator.rate, "USD 100");
  assert.match(first.creator.notes, /Public profile/);
  assert.equal(second.creator.platform, "YouTube");
  assert.equal(second.creator.profileLink, "");
  assert.equal(second.creator.followers, null);
  assert.equal(second.creator.averageViews, null);
  assert.match(second.creator.notes, /34\.6K claimed/);
  assert.ok(second.validationErrors.some((e) => e.code === "unverified_profile_url"));
  const duplicate = dryRunCreatorImport("research.xlsx", rows, [existingCreator({ platform: "YouTube", handle: "@other", profileLink: "", email: "" })]);
  assert.equal(duplicate.counts.POSSIBLE_DUPLICATE, 1);
  const written: CreatorImportInsert[] = [];
  await confirmAndBatchImport(preview, { confirmed: true, userId: "isolated-test-user" }, async (batch) => { written.push(...batch); return batch.length; });
  assert.equal(written[0].average_views, 5000);
  assert.equal(written[1].profile_url, null);
  assert.ok(written.every((r) => r.user_id === "isolated-test-user"));
});

test("unsupported header is reported rather than showing a successful zero-row preview", async () => {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet("Notes").addRow(["说明", "限制"]);
  await assert.rejects(parseCreatorImportFile("notes.xlsx", await workbook.xlsx.writeBuffer()), /No creator rows found/);
});
