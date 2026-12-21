"use client";

import type { CreatorRecord, CreatorStatus, OSDataState } from "@/lib/os-types";
import type { CreatorImportInsert } from "@/lib/creator-import";
import { createEmptyState } from "@/lib/os-demo-data";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  creatorCountryFilterRegexPatterns,
} from "@/lib/creator-classification";

import type { CreatorDatabaseRecord } from "./creator-database-display";

const TABLE_NAME = "creator_crm_creators";
const OS_STORAGE_KEY = "overseas_social_media_os_state_v2";

type CreatorRow = {
  id: string;
  user_id: string;
  name: string;
  gender: string | null;
  contact_method: string | null;
  contact_details: string | null;
  contacted: boolean | null;
  contact_date: string | null;
  progress: string | null;
  platform: string;
  country: string | null;
  niche: string | null;
  followers: number | null;
  average_views: number | null;
  engagement_rate: number | string | null;
  status: CreatorStatus;
  email: string | null;
  whatsapp: string | null;
  note: string | null;
  profile_url: string | null;
  instagram: string | null;
  tiktok: string | null;
  youtube: string | null;
  facebook: string | null;
  handle: string | null;
  language: string | null;
  last_contacted_at: string | null;
  next_step: string | null;
  rate: string | null;
  target_product: string | null;
  collaboration_type: string | null;
  follow_up_date: string | null;
  source: string | null;
  source_row_number: number | null;
  archived_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

type CreatorInput = Partial<CreatorRecord> & { id?: string };

export type CreatorDatabaseSortKey = "creatorName" | "platform" | "country" | "creatorType" | "followers" | "status" | "lastContact";
export type CreatorDatabasePageQuery = {
  page: number;
  pageSize: 50 | 100;
  search: string;
  platform: string;
  country: string;
  creatorType: string;
  topic?: string;
  format?: string;
  archived?: boolean;
  status: string;
  sortKey: CreatorDatabaseSortKey;
  sortDirection: "asc" | "desc";
  minFollowers?: number | null;
  maxFollowers?: number | null;
};

export type CreatorCrmPageQuery = {
  page: number;
  pageSize: 50 | 100;
  search: string;
  country: string;
  status: string;
  archived?: boolean;
};

function quotePostgrestValue(value: string) {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, "\\\"")}"`;
}

function escapeLikeSearch(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function orRegex(column: string, patterns: string[]) {
  return patterns.map((pattern) => `${column}.imatch.${quotePostgrestValue(pattern)}`).join(",");
}

const CREATOR_SEARCH_COLUMNS = [
  "name", "gender", "handle", "platform", "country", "language", "niche", "email",
  "contact_method", "contact_details", "whatsapp", "progress", "rate", "target_product",
  "collaboration_type", "note", "profile_url",
] as const;

const CREATOR_SORT_COLUMNS: Record<CreatorDatabaseSortKey, string> = {
  creatorName: "name",
  platform: "platform",
  country: "country",
  creatorType: "creator_type",
  followers: "followers",
  status: "status",
  lastContact: "last_contacted_at",
};

export function buildCreatorDatabaseFilterExpression(filters: CreatorDatabasePageQuery): string | null {
  const conditions: string[] = [];
  const search = filters.search.trim();
  if (search) {
    const pattern = quotePostgrestValue(`%${escapeLikeSearch(search)}%`);
    conditions.push(`or(${CREATOR_SEARCH_COLUMNS.map((column) => `${column}.ilike.${pattern}`).join(",")})`);
  }
  if (filters.platform) conditions.push(`platform.ilike.${quotePostgrestValue(filters.platform)}`);
  if (filters.country) {
    conditions.push(`or(${orRegex("country", creatorCountryFilterRegexPatterns(filters.country))})`);
  }
  if (filters.creatorType) conditions.push(`creator_type.eq.${quotePostgrestValue(filters.creatorType)}`);
  for (const [column, value] of [["content_topics", filters.topic], ["content_formats", filters.format]]) {
    if (value) {
      if (!/^[a-z_]+$/.test(value)) throw new Error("Invalid classification filter.");
      conditions.push(`${column}.cs.{${value}}`);
    }
  }
  if (filters.status) conditions.push(`status.eq.${quotePostgrestValue(filters.status)}`);
  return conditions.length ? `and(${conditions.join(",")})` : null;
}

/** Fetches only one page; exact count is calculated by PostgREST before range is applied. */
export async function loadCreatorDatabasePage(userId: string, filters: CreatorDatabasePageQuery) {
  if (!isSupabaseConfigured()) {
    return { creators: [] as CreatorDatabaseRecord[], totalCount: 0, message: "Supabase is not configured." };
  }

  const supabase = getSupabaseBrowserClient();
  const from = Math.max(0, filters.page - 1) * filters.pageSize;
  const to = from + filters.pageSize - 1;
  let query = supabase
    .from(TABLE_NAME)
    .select("*", { count: "exact" })
    .eq("user_id", userId);
  query = filters.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  const filterExpression = buildCreatorDatabaseFilterExpression(filters);
  if (filterExpression) query = query.or(filterExpression);
  if (filters.minFollowers !== undefined && filters.minFollowers !== null) query = query.gte("followers", filters.minFollowers);
  if (filters.maxFollowers !== undefined && filters.maxFollowers !== null) query = query.lte("followers", filters.maxFollowers);

  const { data, error, count } = await query
    .order(CREATOR_SORT_COLUMNS[filters.sortKey], {
      ascending: filters.sortDirection === "asc",
      nullsFirst: false,
    })
    .order("id", { ascending: true })
    .range(from, to);

  if (error) throw new Error(error.message);
  return {
    creators: (data ?? []).map((row): CreatorDatabaseRecord => ({ ...creatorRowToRecord(row as CreatorRow), creatorType: row.creator_type ?? "unknown" })),
    totalCount: count ?? 0,
    message: null as string | null,
  };
}

/** CRM uses the same owner-scoped server query, with its own relationship filters. */
export async function loadCreatorCrmPage(userId: string, filters: CreatorCrmPageQuery) {
  return loadCreatorDatabasePage(userId, {
    page: filters.page,
    pageSize: filters.pageSize,
    search: filters.search,
    platform: "",
    country: filters.country,
    creatorType: "",
    status: filters.status,
    archived: filters.archived,
    sortKey: "creatorName",
    sortDirection: "asc",
  });
}

function generateId(prefix: string) {
  const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10);
  return `${prefix}-${random}`;
}

function normalizeText(value: string | undefined | null) {
  return value?.trim() ?? "";
}

function normalizeFollowers(value: string | number | undefined | null) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("Followers must be a non-negative safe integer.");
    return value;
  }
  const cleaned = value.replace(/[\s,]/g, "");
  const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*(万|[wW]|[kKmM])?$/);
  if (!match) throw new Error(`Invalid followers value: ${value}`);
  const multiplier = match[2]?.toLowerCase() === "万" || match[2]?.toLowerCase() === "w" ? 10_000
    : match[2]?.toLowerCase() === "k" ? 1_000
      : match[2]?.toLowerCase() === "m" ? 1_000_000 : 1;
  const parsed = Number(match[1]) * multiplier;
  if (!Number.isSafeInteger(parsed)) throw new Error(`Followers value is out of range: ${value}`);
  return parsed;
}

function normalizeNullableNumber(value: string | number | undefined | null, field: string) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const parsed = typeof value === "number" ? value : Number(String(value).trim().replace(/%$/, ""));
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`${field} must be a non-negative number.`);
  return parsed;
}

function creatorRowToRecord(row: CreatorRow): CreatorRecord {
  return {
    id: row.id,
    creatorName: row.name ?? "",
    gender: row.gender ?? "",
    contactMethod: row.contact_method ?? "",
    contactDetails: row.contact_details ?? "",
    contacted: row.contacted,
    contactDate: row.contact_date ?? "",
    progress: row.progress ?? "",
    handle: row.handle ?? "",
    platform: row.platform ?? "",
    profileLink: row.profile_url ?? "",
    country: row.country ?? "",
    language: row.language ?? "",
    niche: row.niche ?? "",
    keyword: "",
    followers: row.followers === null ? "" : String(row.followers),
    averageViews: row.average_views === null ? "" : String(row.average_views),
    engagementRate: row.engagement_rate === null ? "" : String(row.engagement_rate),
    email: row.email ?? "",
    whatsapp: row.whatsapp ?? "",
    instagram: row.instagram ?? "",
    tiktok: row.tiktok ?? "",
    youtube: row.youtube ?? "",
    facebook: row.facebook ?? "",
    status: row.status ?? "new",
    rate: row.rate ?? "",
    targetProduct: row.target_product ?? "",
    collaborationType: (row.collaboration_type ?? "") as CreatorRecord["collaborationType"],
    nextStep: row.next_step ?? "",
    lastContact: row.last_contacted_at ?? "",
    followUpDate: row.follow_up_date ?? "",
    notes: row.note ?? "",
    source: row.source ?? "manual",
    sourceRowNumber: row.source_row_number ?? undefined,
    archivedAt: row.archived_at ?? undefined,
  };
}

function recordToCreatorRow(userId: string, creator: CreatorInput): CreatorRow {
  return {
    id: creator.id?.trim() || generateId("creator"),
    user_id: userId,
    name: normalizeText(creator.creatorName),
    gender: normalizeText(creator.gender) || null,
    contact_method: normalizeText(creator.contactMethod) || null,
    contact_details: normalizeText(creator.contactDetails) || null,
    contacted: creator.contacted ?? null,
    contact_date: normalizeText(creator.contactDate) || null,
    progress: normalizeText(creator.progress) || null,
    platform: normalizeText(creator.platform),
    country: normalizeText(creator.country) || null,
    niche: normalizeText(creator.niche) || null,
    followers: normalizeFollowers(creator.followers),
    average_views: normalizeFollowers(creator.averageViews),
    engagement_rate: normalizeNullableNumber(creator.engagementRate, "Engagement rate"),
    status: creator.status ?? "new",
    email: normalizeText(creator.email) || null,
    whatsapp: normalizeText(creator.whatsapp) || null,
    note: normalizeText(creator.notes) || null,
    profile_url: normalizeText(creator.profileLink) || null,
    instagram: normalizeText(creator.instagram) || null,
    tiktok: normalizeText(creator.tiktok) || null,
    youtube: normalizeText(creator.youtube) || null,
    facebook: normalizeText(creator.facebook) || null,
    handle: normalizeText(creator.handle) || null,
    language: normalizeText(creator.language) || null,
    last_contacted_at: normalizeText(creator.lastContact) || null,
    next_step: normalizeText(creator.nextStep) || null,
    rate: normalizeText(creator.rate) || null,
    target_product: normalizeText(creator.targetProduct) || null,
    collaboration_type: normalizeText(creator.collaborationType) || null,
    follow_up_date: normalizeText(creator.followUpDate) || null,
    source: normalizeText(creator.source) || null,
    source_row_number: creator.sourceRowNumber ?? null,
  };
}

function readLocalBackupState(): OSDataState {
  if (typeof window === "undefined") {
    return createEmptyState();
  }

  const cached = window.localStorage.getItem(OS_STORAGE_KEY);
  if (!cached) {
    return createEmptyState();
  }

  try {
    const parsed = JSON.parse(cached) as Partial<OSDataState>;
    return { ...createEmptyState(), ...parsed };
  } catch {
    return createEmptyState();
  }
}

function writeLocalBackupCreators(creators: CreatorRecord[]) {
  if (typeof window === "undefined") {
    return;
  }

  const state = readLocalBackupState();
  window.localStorage.setItem(
    OS_STORAGE_KEY,
    JSON.stringify({
      ...state,
      creators,
    }),
  );
}

export function isSupabaseReady() {
  return isSupabaseConfigured();
}

export async function loadCreatorCrmForUser(userId: string) {
  if (!isSupabaseConfigured()) {
    return {
      creators: [] as CreatorRecord[],
      message: "Supabase is not configured.",
    };
  }

  const supabase = getSupabaseBrowserClient();
  const { data: existingRows, error: readError } = await supabase
    .from(TABLE_NAME)
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (readError) {
    throw new Error(readError.message);
  }

  const legacyLocalCreators = (existingRows?.length ?? 0) === 0 && readLocalBackupState().creators.length > 0;

  return {
    creators: (existingRows ?? []).map(creatorRowToRecord),
    message: legacyLocalCreators ? "Legacy local creator data detected." : null as string | null,
  };
}

export async function saveCreatorCrmRecord(userId: string, creator: CreatorInput) {
  const supabase = getSupabaseBrowserClient();
  const payload = recordToCreatorRow(userId, creator);

  const { data, error } = await supabase
    .from(TABLE_NAME)
    .upsert(payload, { onConflict: "id" })
    .select("*")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const saved = creatorRowToRecord(data as CreatorRow);
  const backup = readLocalBackupState();
  const nextCreators = [...backup.creators.filter((item) => item.id !== saved.id), saved];
  writeLocalBackupCreators(nextCreators);
  return saved;
}

export async function setCreatorArchive(creatorIds: string[], archive: boolean) {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.rpc("set_creator_archive", { p_ids: creatorIds, p_archive: archive });
  if (error) {
    throw new Error(error.message);
  }
}

export async function insertCreatorCrmRows(rows: CreatorImportInsert[]) {
  if (rows.length === 0) return 0;
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase
    .from(TABLE_NAME)
    .upsert(rows, { onConflict: "id", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

export async function getCreatorCrmRecord(userId: string, creatorId: string) {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase
    .from(TABLE_NAME)
    .select("*")
    .eq("user_id", userId)
    .eq("id", creatorId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? creatorRowToRecord(data as CreatorRow) : null;
}

