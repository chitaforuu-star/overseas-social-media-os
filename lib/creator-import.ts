import type { CreatorDuplicateCandidate } from "./creator-import-existing";
import ExcelJS from "exceljs";
import type {
  CreatorRecord,
  DuplicateMatch,
  ImportClassification,
  ImportPreview,
  ImportPreviewRow,
  ImportResult,
  ImportRow,
  ImportValidationError,
  NormalizedCreator,
} from "@/lib/os-types";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_IMPORT_ROWS = 50_000;
const DEFAULT_BATCH_SIZE = 500;

const headers = {
  name: "网红昵称",
  gender: "网红性别",
  niche: "账号类型",
  profile: "主页链接",
  country: "国家",
  followers: "粉丝量",
  targetProduct: "合作型号",
  collaborationType: "合作形式",
  rate: "合作价格",
  contacted: "是否沟通",
  contactDate: "日期",
  note: "备注",
  contact: "联系方式",
  progress: "进度",
  handle: "达人ID",
  platform: "平台",
  averageViews: "近10条短视频均播",
  email: "商务邮箱",
  whatsapp: "公开商务WhatsApp",
} as const;

const headerAliases: Partial<Record<keyof typeof headers, readonly string[]>> = {
  name: ["达人昵称", "达人名称", "Creator Name", "Name"],
  niche: ["达人分类", "Niche", "Creator Type"],
  profile: ["Profile URL", "Profile Link"],
  country: ["Country", "国家/地区"],
  followers: ["Followers", "粉丝数"],
  rate: ["公开报价", "Rate"],
  handle: ["Handle", "Creator ID", "账号ID"],
  platform: ["Platform"],
  averageViews: ["Average Views", "均播", "平均播放量"],
  email: ["Email", "邮箱"],
  whatsapp: ["WhatsApp"],
};

function headerKey(value: string) {
  return value.normalize("NFKC").trim().toLowerCase();
}

function aliasesFor(field: keyof typeof headers) {
  return [headers[field], ...(headerAliases[field] ?? [])].map(headerKey);
}

export function sourceColumn(columns: readonly string[], field: keyof typeof headers) {
  const aliases = aliasesFor(field);
  return aliases.map((alias) => columns.find((column) => headerKey(column) === alias)).find(Boolean);
}

function isCreatorHeader(columns: string[]) {
  return Boolean(columns.some((column) => headerKey(column) === headerKey(headers.name)) ||
    (sourceColumn(columns, "name") && (sourceColumn(columns, "profile") || sourceColumn(columns, "platform") || sourceColumn(columns, "followers"))) ||
    (sourceColumn(columns, "handle") && sourceColumn(columns, "platform")));
}

function isUnknown(value: string) {
  return /^(?:unknown(?:\s|[（(]|$)|n\/a$|未知(?:\s|[（(]|$)|—$|-$)/i.test(value.trim());
}

function canonicalPlatform(value: string) {
  const key = headerKey(value).replace(/[\s_-]/g, "");
  if (key === "tiktok") return "TikTok";
  if (key === "instagram" || key === "instagramreels" || key === "reels") return "Instagram";
  if (key === "youtube" || key === "youtubeshorts") return "YouTube";
  if (key === "facebook") return "Facebook";
  return "";
}

export type CreatorImportInsert = {
  id: string;
  user_id: string;
  name: string;
  gender: string | null;
  handle: string | null;
  platform: string | null;
  profile_url: string | null;
  country: string | null;
  language: string | null;
  niche: string | null;
  keyword: string | null;
  followers: number | null;
  average_views: number | null;
  engagement_rate: number | null;
  email: string | null;
  contact_method: string | null;
  contact_details: string | null;
  whatsapp: string | null;
  status: CreatorRecord["status"];
  contacted: boolean | null;
  contact_date: string | null;
  progress: string | null;
  rate: string | null;
  target_product: string | null;
  collaboration_type: string | null;
  next_step: string | null;
  last_contacted_at: string | null;
  follow_up_date: string | null;
  note: string | null;
  source: string;
  source_row_number: number;
};

export type ImportWriter = (rows: CreatorImportInsert[]) => Promise<number>;

export async function createDeterministicImportId(
  userId: string,
  fileIdentity: string,
  sheetName: string,
  sourceRowNumber: number,
) {
  const identity = JSON.stringify([userId, fileIdentity, sheetName, sourceRowNumber]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `creator-import-${hex}`;
}

async function fileIdentityForBytes(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toCellString(value: ExcelJS.CellValue | undefined, preferHyperlinkTarget = false): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if (preferHyperlinkTarget && "hyperlink" in value && typeof value.hyperlink === "string") {
      return value.hyperlink.trim();
    }
    if ("text" in value && typeof value.text === "string") return value.text.trim();
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("").trim();
    }
    if ("result" in value) return toCellString(value.result as ExcelJS.CellValue);
    return "";
  }
  return String(value).trim();
}

function parseDelimited(text: string, delimiter = ",") {
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === delimiter && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  if (cell.length || row.length) {
    row.push(cell);
    records.push(row);
  }
  return records;
}

function rowsFromGrid(grid: string[][], sheetName: string): ImportRow[] {
  const headerIndex = grid.findIndex(isCreatorHeader);
  if (headerIndex < 0) return [];
  const headerRow = grid[headerIndex].map((header) => header.trim());
  const results: ImportRow[] = [];
  for (let rowIndex = headerIndex + 1; rowIndex < grid.length; rowIndex += 1) {
    const values = Object.fromEntries(headerRow.flatMap((header, index) => header ? [[header, grid[rowIndex][index] ?? ""]] : []));
    if (Object.values(values).every((value) => !value.trim()) || values[sourceColumn(headerRow, "name") ?? ""] === "序号" || (headerRow.filter(Boolean).length > 1 && headerRow.filter(Boolean).every((header) => headerKey(values[header]) === headerKey(header)))) continue;
    results.push({ sheetName, rowNumber: rowIndex + 1, values });
  }
  return results;
}

export async function parseCreatorImportFile(fileName: string, bytes: ArrayBuffer): Promise<ImportRow[]> {
  if (bytes.byteLength > MAX_FILE_BYTES) throw new Error("Import file exceeds the 25 MB safety limit.");
  const extension = fileName.toLowerCase().split(".").pop();
  let rows: ImportRow[];
  if (extension === "csv") {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes).replace(/^\uFEFF/, "");
    const grid = parseDelimited(text);
    rows = rowsFromGrid(grid, "CSV");
  } else if (extension === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes);
    rows = [];
    for (const sheet of workbook.worksheets) {
      const grid: string[][] = [];
      let headerRowNumber = 0;
      let profileColumn = 0;
      sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
        const values = Array.from({ length: row.cellCount }, (_, index) => toCellString(row.getCell(index + 1).value));
        if (headerRowNumber === 0 && isCreatorHeader(values)) {
          headerRowNumber = rowNumber;
          const profileHeader = sourceColumn(values, "profile");
          profileColumn = profileHeader ? values.indexOf(profileHeader) + 1 : 0;
        }
      });
      sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
        grid[rowNumber - 1] = Array.from({ length: row.cellCount }, (_, index) =>
          toCellString(
            row.getCell(index + 1).value,
            rowNumber > headerRowNumber && index + 1 === profileColumn,
          ),
        );
      });
      rows.push(...rowsFromGrid(grid, sheet.name));
    }
  } else {
    throw new Error("Choose a .csv or .xlsx file.");
  }
  if (!rows.length) throw new Error("No creator rows found. Use a sheet with 网红昵称 (Creator Name), or 平台 (Platform) and 达人ID (Handle), followed by data rows.");
  if (rows.length > MAX_IMPORT_ROWS) throw new Error(`Import exceeds the ${MAX_IMPORT_ROWS.toLocaleString()} row limit.`);
  const fileIdentity = await fileIdentityForBytes(bytes);
  return rows.map((row) => ({ ...row, fileIdentity }));
}

export function normalizeFollowers(value: string | number): { value: number | null; error?: string } {
  const raw = String(value).normalize("NFKC").trim();
  if (!raw) return { value: null };
  const match = raw.match(/^((?:\d+|\d{1,3}(?:,\d{3})+))(?:\.(\d+))?\s*(万|[wW]|[kK]|[mM])?$/);
  if (!match) return { value: null, error: `Invalid follower count: ${value}` };
  const integerDigits = match[1].replace(/,/g, "");
  const fractionDigits = match[2] ?? "";
  const suffix = match[3]?.toLowerCase();
  const scale = suffix === "万" || suffix === "w" ? BigInt(10_000) : suffix === "k" ? BigInt(1_000) : suffix === "m" ? BigInt(1_000_000) : BigInt(1);
  const decimalDenominator = BigInt(10) ** BigInt(fractionDigits.length);
  const decimalNumerator = BigInt(`${integerDigits}${fractionDigits}` || "0");
  const scaledNumerator = decimalNumerator * scale;
  if (scaledNumerator % decimalDenominator !== BigInt(0)) {
    return { value: null, error: `Follower count does not resolve to an exact safe integer: ${value}` };
  }
  const count = scaledNumerator / decimalDenominator;
  if (count > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { value: null, error: `Follower count exceeds the safe integer range: ${value}` };
  }
  return { value: Number(count) };
}

function normalizeProfileUrl(value: string) {
  const input = value.normalize("NFKC").trim();
  if (!input) return { url: "", platform: "", handle: "" };
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    let platform = "";
    if (host === "youtube.com" || host === "youtu.be") platform = "YouTube";
    else if (host === "tiktok.com") platform = "TikTok";
    else if (host === "instagram.com") platform = "Instagram";
    else if (host === "facebook.com" || host === "fb.com") platform = "Facebook";
    const parts = url.pathname.split("/").filter(Boolean);
    const handlePart = platform === "YouTube" && parts[0] === "channel" ? parts[1]
      : platform === "YouTube" && parts[0]?.startsWith("@") ? parts[0]
        : platform === "TikTok" && parts[0]?.startsWith("@") ? parts[0]
          : platform === "Instagram" ? parts[0]
            : platform === "Facebook" ? parts[0] : "";
    const handle = handlePart ? decodeURIComponent(handlePart).replace(/^@/, "").toLowerCase() : "";
    const normalizedUrl = `https://${host}${url.pathname.replace(/\/+$/, "")}`.toLowerCase();
    return { url: normalizedUrl, platform, handle };
  } catch {
    return { url: "!invalid", platform: "", handle: "" };
  }
}

function parseContact(value: string) {
  const raw = value.normalize("NFKC").trim();
  const email = raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]?.toLowerCase() ?? "";
  const phone = raw.match(/(?:\+?\d[\d\s().-]{6,}\d)/)?.[0]?.trim() ?? "";
  const whatsapp = phone && /\b(?:whatsapp|wa)\b/i.test(raw) ? phone : "";
  const methods = [email ? "email" : "", phone ? "phone" : "", /微信|wechat|weixin/i.test(raw) ? "wechat" : ""]
    .filter(Boolean).join(", ");
  return { email, phone, whatsapp, method: methods || (raw ? "unclassified" : "") };
}

function parseContacted(value: string) {
  const normalized = value.normalize("NFKC").trim().toLowerCase();
  if (!normalized) return { value: null, warning: "Contact status is blank." };
  if (["是", "已沟通", "已联系", "yes", "y", "true", "1", "contacted"].includes(normalized)) return { value: true };
  if (["否", "未沟通", "未联系", "no", "n", "false", "0", "not contacted"].includes(normalized)) return { value: false };
  return { value: null, warning: `Unrecognized contact status: ${value}` };
}

function parseHistoricalDate(value: string) {
  const raw = value.trim();
  if (!raw) return "";
  if (/^\d{5}(?:\.\d+)?$/.test(raw)) {
    const excelSerial = Number(raw);
    if (excelSerial >= 1 && excelSerial <= 100_000) {
      return new Date(Date.UTC(1899, 11, 30) + Math.floor(excelSerial) * 86_400_000).toISOString().slice(0, 10);
    }
  }
  if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(raw)) {
    const [year, month, day] = raw.split(/[-/.]/).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      return date.toISOString().slice(0, 10);
    }
  }
  return null;
}

export function normalizeCreatorImportRow(row: ImportRow) {
  const columns = Object.keys(row.values);
  const get = (key: keyof typeof headers) => row.values[sourceColumn(columns, key) ?? ""]?.normalize("NFKC").trim() ?? "";
  const rawProfile = get("profile");
  const profile = normalizeProfileUrl(isUnknown(rawProfile) ? "" : rawProfile);
  const explicitPlatform = canonicalPlatform(get("platform"));
  const rawHandle = get("handle");
  const explicitHandle = !isUnknown(rawHandle) && /^@?[a-z0-9_.-]+$/i.test(rawHandle) ? rawHandle.replace(/^@/, "").toLowerCase() : "";
  const platform = profile.platform || explicitPlatform;
  const handle = profile.handle || explicitHandle;
  const name = get("name") || (explicitHandle ? rawHandle : "");
  const notes = [get("note")];
  const keepEvidence = (key: string, value: string) => { if (value) notes.push(key + ": " + value); };
  const rawFollowers = get("followers");
  const rawViews = get("averageViews");
  const cleanMetric = (value: string) => isUnknown(value) || /\bclaimed\b/i.test(value) ? "" : value;
  const followerResult = normalizeFollowers(cleanMetric(rawFollowers));
  const viewsResult = normalizeFollowers(cleanMetric(rawViews));
  const contactDetails = [get("contact"), get("email"), get("whatsapp") && !isUnknown(get("whatsapp")) ? "WhatsApp: " + get("whatsapp") : ""]
    .filter((value) => value && !isUnknown(value)).join("; ");
  const contact = parseContact(contactDetails);
  const country = get("country");
  const countryValue = isUnknown(country) ? "" : /^(?:美国|United States|US|USA)(?:\s*(?:claimed|[（(])|$)/i.test(country) ? "US" : country;
  const contactedResult = parseContacted(get("contacted"));
  const date = parseHistoricalDate(get("contactDate"));
  const errors: ImportValidationError[] = [];
  const addError = (severity: ImportValidationError["severity"], code: string, message: string, field?: string) =>
    errors.push({ severity, code, message, field, sheetName: row.sheetName, rowNumber: row.rowNumber });

  if (rawProfile && isUnknown(rawProfile)) {
    keepEvidence("主页链接（待核验）", rawProfile);
    addError("warning", "unverified_profile_url", "Profile URL is unavailable; verify the account before outreach.", "profile_url");
  }
  if (rawFollowers && !cleanMetric(rawFollowers)) {
    keepEvidence("粉丝量（待核验）", rawFollowers);
    addError("warning", "unverified_followers", "Follower count is unverified; left blank.", "followers");
  }
  if (rawViews && !cleanMetric(rawViews)) keepEvidence("均播（待核验）", rawViews);
  if (viewsResult.error) {
    keepEvidence("均播（待核验）", rawViews);
    addError("warning", "invalid_average_views", viewsResult.error, "averageViews");
  }
  if (countryValue !== country) keepEvidence("国家（原始值）", country);
  if (get("rate") && isUnknown(get("rate"))) keepEvidence("公开报价（待核验）", get("rate"));
  for (const column of ["近10条中位播放", "均播样本明细", "最近发布时间", "历史APP合作案例", "案例链接", "建议植入场景", "推荐等级", "数据来源", "核查日期"]) {
    keepEvidence(column, row.values[column] ?? "");
  }
  if (explicitPlatform && profile.platform && explicitPlatform !== profile.platform) addError("error", "platform_mismatch", "Provided platform conflicts with the profile URL.", "platform");
  if (explicitHandle && profile.handle && explicitHandle !== profile.handle) addError("error", "handle_mismatch", "Provided handle conflicts with the profile URL.", "handle");
  if (rawHandle && !profile.platform && !explicitPlatform) addError("error", "missing_handle_platform", "A handle without a supported platform cannot be safely deduplicated.", "platform");
  if (rawHandle && !explicitHandle && !isUnknown(rawHandle)) addError("warning", "unparsed_handle", "Provided handle could not be safely normalized.", "handle");
  if (followerResult.error) addError("error", "invalid_followers", followerResult.error, "followers");
  if (profile.url === "!invalid") addError("error", "invalid_profile_url", "Profile URL is not valid.", "profile_url");
  if (name === "序号" || (!name && !handle && !profile.url)) {
    addError("error", "missing_identity", "Creator name or a valid profile URL is required.", "creatorName");
  }
  if (rawProfile && !isUnknown(rawProfile) && !profile.platform) {
    addError("warning", "unknown_platform", "Platform could not be reliably identified from the profile URL.", "platform");
  }
  if (!get("contacted")) addError("warning", "missing_contact_status", "Contact status is blank.", "contacted");
  else if (contactedResult.warning) addError("warning", "unknown_contact_status", contactedResult.warning, "contacted");
  if (get("contactDate") && date === null) addError("warning", "unparsed_contact_date", "Date could not be safely parsed; value was left blank.", "contactDate");
  if (contact.method === "unclassified") addError("warning", "unclassified_contact", "Contact value was retained but its method could not be identified.", "contactMethod");

  const creator: NormalizedCreator = {
    creatorName: name, gender: get("gender"),
    handle, platform, profileLink: profile.url === "!invalid" ? get("profile") : profile.url,
    country: countryValue, language: "", niche: get("niche"), keyword: "",
    followers: followerResult.value, averageViews: viewsResult.value, engagementRate: null,
    email: contact.email, contactMethod: contact.method, contactDetails, contacted: contactedResult.value,
    contactDate: date || "", progress: get("progress"), whatsapp: contact.whatsapp,
    instagram: profile.platform === "Instagram" ? profile.url : "",
    tiktok: profile.platform === "TikTok" ? profile.url : "",
    youtube: profile.platform === "YouTube" ? profile.url : "",
    facebook: profile.platform === "Facebook" ? profile.url : "",
    status: contactedResult.value ? "contacted" : "new", rate: isUnknown(get("rate")) ? "" : get("rate"),
    targetProduct: get("targetProduct"), collaborationType: get("collaborationType"),
    nextStep: "", lastContact: date || "", followUpDate: "", notes: notes.filter(Boolean).join("\n"),
    source: `historical:${row.sheetName}`, sourceRowNumber: row.rowNumber,
    normalizedPlatform: platform.toLowerCase(), normalizedHandle: handle,
    normalizedProfileUrl: profile.url === "!invalid" ? "" : profile.url,
    normalizedEmail: contact.email,
  };
  return { creator, errors };
}

function normalizedExisting(record: CreatorDuplicateCandidate) {
  const profile = normalizeProfileUrl(record.profileLink ?? "");
  return {
    platform: (canonicalPlatform(record.platform ?? "") || record.platform || profile.platform).normalize("NFKC").trim().toLowerCase(),
    handle: (record.handle || profile.handle).normalize("NFKC").replace(/^@/, "").trim().toLowerCase(),
    profileUrl: profile.url === "!invalid" ? "" : profile.url,
    email: (record.email ?? "").trim().toLowerCase(),
  };
}

export function detectCreatorDuplicates(rows: ImportPreviewRow[], existing: CreatorDuplicateCandidate[]): ImportPreviewRow[] {
  type Candidate = { creatorId?: string; matchedRowNumber?: number };
  const existingByHandle = new Map<string, Candidate[]>();
  const existingByUrl = new Map<string, Candidate[]>();
  const existingByEmail = new Map<string, Candidate[]>();
  const seenByHandle = new Map<string, Candidate[]>();
  const seenByUrl = new Map<string, Candidate[]>();
  const seenByEmail = new Map<string, Candidate[]>();
  const keyForHandle = (platform: string, handle: string) => platform && handle ? `${platform}\u0000${handle}` : "";
  const add = (index: Map<string, Candidate[]>, key: string, candidate: Candidate) => {
    if (!key) return;
    index.set(key, [...(index.get(key) ?? []), candidate]);
  };
  for (const creator of existing) {
    const keys = normalizedExisting(creator);
    const candidate = { creatorId: creator.id };
    add(existingByHandle, keyForHandle(keys.platform, keys.handle), candidate);
    add(existingByUrl, keys.profileUrl, candidate);
    add(existingByEmail, keys.email, candidate);
  }
  return rows.map((row) => {
    if (row.classification === "INVALID") return row;
    const value = row.creator;
    const keys = {
      platform: value.normalizedPlatform,
      handle: value.normalizedHandle,
      profileUrl: value.normalizedProfileUrl,
      email: value.normalizedEmail,
    };
    const handleKey = keyForHandle(keys.platform, keys.handle);
    const handleMatches = [...(existingByHandle.get(handleKey) ?? []), ...(seenByHandle.get(handleKey) ?? [])];
    const urlMatches = [...(existingByUrl.get(keys.profileUrl) ?? []), ...(seenByUrl.get(keys.profileUrl) ?? [])];
    const emailMatches = [...(existingByEmail.get(keys.email) ?? []), ...(seenByEmail.get(keys.email) ?? [])];
    const chosenMatches = handleMatches.length ? handleMatches.map((candidate) => ({ candidate, matchedBy: "platform_handle" as const, confidence: "high" as const }))
      : urlMatches.length ? urlMatches.map((candidate) => ({ candidate, matchedBy: "profile_url" as const, confidence: "high" as const }))
        : emailMatches.map((candidate) => ({ candidate, matchedBy: "email" as const, confidence: "supporting" as const }));
    const matches: DuplicateMatch[] = chosenMatches.map(({ candidate, matchedBy, confidence }) => ({
      rowNumber: row.sourceRowNumber, sheetName: row.sheetName, ...candidate, matchedBy, confidence,
    }));
    const candidate = { matchedRowNumber: row.sourceRowNumber };
    add(seenByHandle, handleKey, candidate);
    add(seenByUrl, keys.profileUrl, candidate);
    add(seenByEmail, keys.email, candidate);
    const classification: ImportClassification = matches.length ? "POSSIBLE_DUPLICATE" : "NEW";
    return { ...row, classification, duplicateMatches: matches };
  });
}

export function dryRunCreatorImport(
  fileName: string,
  rows: ImportRow[],
  existing: CreatorDuplicateCandidate[],
  batchId = crypto.randomUUID(),
  alreadyImportedRows: ReadonlySet<string> = new Set(),
): ImportPreview {
  const previewRows: ImportPreviewRow[] = rows.map((row) => {
    const normalized = normalizeCreatorImportRow(row);
    return {
      sheetName: row.sheetName,
      sourceRowNumber: row.rowNumber,
      sourceColumns: Object.keys(row.values),
      alreadyImported: alreadyImportedRows.has(`${row.sheetName}\u0000${row.rowNumber}`),
      creator: normalized.creator,
      classification: normalized.errors.some((error) => error.severity === "error") ? "INVALID" : "NEW",
      validationErrors: normalized.errors,
      duplicateMatches: [],
    };
  });
  const withDuplicates = detectCreatorDuplicates(previewRows, existing);
  const errors = withDuplicates.flatMap((row) => row.validationErrors);
  const duplicates = withDuplicates.flatMap((row) => row.duplicateMatches);
  const counts: Record<ImportClassification, number> = { NEW: 0, POSSIBLE_DUPLICATE: 0, INVALID: 0 };
  for (const row of withDuplicates) counts[row.classification] += 1;
  return {
    batchId,
    fileName,
    fileIdentity: rows.find((row) => row.fileIdentity)?.fileIdentity ?? "",
    rows: withDuplicates,
    errors,
    duplicates,
    counts,
    generatedAt: new Date().toISOString(),
  };
}

async function toInsert(row: ImportPreviewRow, userId: string, fileIdentity: string): Promise<CreatorImportInsert> {
  const c = row.creator;
  return {
    id: await createDeterministicImportId(userId, fileIdentity, row.sheetName, row.sourceRowNumber),
    user_id: userId, name: c.creatorName,
    gender: c.gender || null, handle: c.handle || null, platform: c.platform || null,
    profile_url: c.profileLink || null, country: c.country || null, language: c.language || null,
    niche: c.niche || null, keyword: c.keyword || null, followers: c.followers,
    average_views: c.averageViews, engagement_rate: c.engagementRate, email: c.email || null,
    contact_method: c.contactMethod || null, contact_details: c.contactDetails || null,
    whatsapp: c.whatsapp || null, status: c.status,
    contacted: c.contacted ?? null, contact_date: c.contactDate || null, progress: c.progress || null,
    rate: c.rate || null, target_product: c.targetProduct || null,
    collaboration_type: c.collaborationType || null, next_step: c.nextStep || null,
    last_contacted_at: c.lastContact || null, follow_up_date: c.followUpDate || null,
    note: c.notes || null, source: c.source || `historical:${row.sheetName}`,
    source_row_number: row.sourceRowNumber,
  };
}

export async function confirmAndBatchImport(
  preview: ImportPreview,
  confirmation: { confirmed: boolean; userId: string },
  writer: ImportWriter,
  batchSize = DEFAULT_BATCH_SIZE,
): Promise<ImportResult> {
  if (!confirmation.confirmed) throw new Error("Explicit confirmation is required before importing.");
  if (!confirmation.userId.trim()) throw new Error("An authenticated user ID is required.");
  if (!preview.fileIdentity.trim()) throw new Error("The import file identity is missing. Please upload the file again.");
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 1_000) throw new Error("Batch size must be between 1 and 1000.");
  const eligible = preview.rows.filter((row) => row.classification === "NEW" && !row.alreadyImported);
  const errors = [...preview.errors];
  let inserted = 0;
  let alreadyImported = preview.rows.filter((row) => row.alreadyImported).length;
  let failed = 0;
  for (let start = 0; start < eligible.length; start += batchSize) {
    const batch = eligible.slice(start, start + batchSize);
    try {
      const insertedCount = await writer(await Promise.all(batch.map((row) => toInsert(row, confirmation.userId, preview.fileIdentity))));
      if (!Number.isInteger(insertedCount) || insertedCount < 0 || insertedCount > batch.length) {
        throw new Error("Import writer returned an invalid inserted row count.");
      }
      inserted += insertedCount;
      alreadyImported += batch.length - insertedCount;
    } catch (error) {
      failed += batch.length;
      const message = error instanceof Error ? error.message : "Batch insert failed.";
      errors.push(...batch.map((row) => ({
        severity: "error" as const, rowNumber: row.sourceRowNumber, sheetName: row.sheetName,
        code: "batch_insert_failed", message,
      })));
    }
  }
  const sourceCounts = eligible.reduce<Record<string, number>>((result, row) => {
    const key = row.creator.source || `historical:${row.sheetName}`;
    result[key] = (result[key] ?? 0) + 1;
    return result;
  }, {});
  return {
    batchId: preview.batchId,
    userId: confirmation.userId,
    inserted,
    alreadyImported,
    skippedDuplicate: preview.rows.filter((row) => row.classification === "POSSIBLE_DUPLICATE" && !row.alreadyImported).length,
    skippedInvalid: preview.rows.filter((row) => row.classification === "INVALID" && !row.alreadyImported).length,
    updated: 0,
    skipped: preview.rows.length - eligible.length,
    failed,
    errors,
    sourceCounts,
    completedAt: new Date().toISOString(),
  };
}
