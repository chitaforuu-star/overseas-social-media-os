"use client";

import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  CampaignCreatorRecord,
  CampaignInput,
  CampaignRecordV2,
  ClientInput,
  ClientRecord,
  CampaignCreatorStatus,
} from "@/lib/campaign-types";

const CLIENTS_TABLE = "clients";
const CAMPAIGNS_TABLE = "campaigns";
const CAMPAIGN_CREATORS_TABLE = "campaign_creators";

type ClientRow = {
  id: string;
  user_id: string;
  name: string;
  company_name: string | null;
  contact_name: string | null;
  contact_email: string | null;
  notes: string | null;
  status: "active" | "archived";
  created_at?: string;
  updated_at?: string;
};

type CampaignRow = {
  client?: { name: string } | null;
  creator_count?: { count: number }[];
  id: string;
  user_id: string;
  client_id: string;
  name: string;
  objective: string | null;
  status: CampaignRecordV2["status"];
  budget_amount: number | null;
  budget_currency: string;
  target_markets: string[] | null;
  product_summary: string | null;
  product_materials: string | null;
  delivery_requirements: string | null;
  start_date: string | null;
  end_date: string | null;
  tracking_link: string | null;
  discount_code: string | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
};

type CampaignCreatorRow = {
  agency_name?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  creator?: { name: string; platform: string | null } | null;
  id: string;
  campaign_id: string;
  creator_id: string;
  project_status: CampaignCreatorStatus;
  proposed_rate: string | null;
  agreed_rate: string | null;
  rate_currency: string;
  deliverables: string | null;
  next_step: string | null;
  follow_up_date: string | null;
  notes: string | null;
};

function empty(value: string | null | undefined) {
  return value ?? "";
}

function mapClient(row: ClientRow): ClientRecord {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    companyName: empty(row.company_name),
    contactName: empty(row.contact_name),
    contactEmail: empty(row.contact_email),
    notes: empty(row.notes),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCampaign(row: CampaignRow): CampaignRecordV2 {
  return {
    id: row.id,
    userId: row.user_id,
    clientId: row.client_id,
    clientName: row.client?.name,
    creatorCount: row.creator_count?.[0]?.count ?? 0,
    name: row.name,
    objective: empty(row.objective),
    status: row.status,
    budgetAmount: row.budget_amount,
    budgetCurrency: row.budget_currency,
    targetMarkets: row.target_markets ?? [],
    productSummary: empty(row.product_summary),
    productMaterials: empty(row.product_materials),
    deliveryRequirements: empty(row.delivery_requirements),
    startDate: empty(row.start_date),
    endDate: empty(row.end_date),
    trackingLink: empty(row.tracking_link),
    discountCode: empty(row.discount_code),
    notes: empty(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCreatorLink(row: CampaignCreatorRow): CampaignCreatorRecord {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    creatorId: row.creator_id,
    projectStatus: row.project_status,
    proposedRate: empty(row.proposed_rate),
    agreedRate: empty(row.agreed_rate),
    rateCurrency: row.rate_currency,
    deliverables: empty(row.deliverables),
    nextStep: empty(row.next_step),
    followUpDate: empty(row.follow_up_date),
    agencyName: empty(row.agency_name),
    contactName: empty(row.contact_name),
    contactEmail: empty(row.contact_email),
    notes: empty(row.notes),
    creator: row.creator ? { creatorName: row.creator.name, platform: row.creator.platform ?? "" } : null,
  };
}

function ensureConfigured() {
  if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
  return getSupabaseBrowserClient();
}

const PAGE_SIZE = 200;
const CAMPAIGN_SELECT = "*,client:clients!campaigns_client_owner_fk(name),creator_count:campaign_creators!campaign_creators_campaign_owner_fk(count)";
const LINK_SELECT = "*,creator:creator_crm_creators!campaign_creators_creator_owner_fk(name,platform)";

async function readPages<Row>(fetchPage: (from: number, to: number) => PromiseLike<{
  data: Row[] | null;
  error: { message: string } | null;
}>) {
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await fetchPage(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    if (!data?.length) return rows;
    rows.push(...data);
  }
}

async function confirmDeletion(query: PromiseLike<{ data: { id: string } | null; error: { message: string; code: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Record not found or no longer accessible.");
}

export async function loadClientsForUser(userId: string) {
  const rows = await readPages<ClientRow>((from, to) => ensureConfigured()
    .from(CLIENTS_TABLE).select("*").eq("user_id", userId).order("name").order("id").range(from, to));
  return rows.map(mapClient);
}

export async function saveClientForUser(userId: string, input: ClientInput) {
  const supabase = ensureConfigured();
  const payload = {
    ...(input.id ? { id: input.id } : {}),
    user_id: userId,
    name: input.name.trim(),
    company_name: input.companyName.trim() || null,
    contact_name: input.contactName.trim() || null,
    contact_email: input.contactEmail.trim() || null,
    notes: input.notes.trim() || null,
    status: input.status,
  };
  const query = input.id
    ? supabase.from(CLIENTS_TABLE).update(payload).eq("id", input.id).eq("user_id", userId)
    : supabase.from(CLIENTS_TABLE).insert(payload);
  const { data, error } = await query.select("*").single();
  if (error) throw new Error(error.message);
  return mapClient(data as ClientRow);
}

export async function deleteClientForUser(userId: string, clientId: string) {
  await confirmDeletion(ensureConfigured().from(CLIENTS_TABLE).delete()
    .eq("id", clientId).eq("user_id", userId).select("id").maybeSingle());
}

export async function loadCampaignsForUser(userId: string) {
  const rows = await readPages((from, to) => ensureConfigured().from(CAMPAIGNS_TABLE)
    .select(CAMPAIGN_SELECT).eq("user_id", userId)
    .order("created_at", { ascending: false }).order("id").range(from, to));
  return rows.map((row) => mapCampaign(row as unknown as CampaignRow));
}

export async function getCampaignForUser(userId: string, campaignId: string) {
  if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(campaignId)) return null;
  const { data, error } = await ensureConfigured().from(CAMPAIGNS_TABLE)
    .select(CAMPAIGN_SELECT).eq("id", campaignId).eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapCampaign(data as unknown as CampaignRow) : null;
}

export async function saveCampaignForUser(userId: string, input: CampaignInput) {
  const supabase = ensureConfigured();
  const payload = {
    ...(input.id ? { id: input.id } : {}),
    user_id: userId,
    client_id: input.clientId,
    name: input.name.trim(),
    objective: input.objective.trim() || null,
    status: input.status,
    budget_amount: input.budgetAmount,
    budget_currency: input.budgetCurrency.trim().toUpperCase() || "USD",
    target_markets: input.targetMarkets.map((market) => market.trim()).filter(Boolean),
    product_summary: input.productSummary.trim() || null,
    product_materials: input.productMaterials.trim() || null,
    delivery_requirements: input.deliveryRequirements.trim() || null,
    start_date: input.startDate || null,
    end_date: input.endDate || null,
    tracking_link: input.trackingLink.trim() || null,
    discount_code: input.discountCode.trim() || null,
    notes: input.notes.trim() || null,
  };
  const query = input.id
    ? supabase.from(CAMPAIGNS_TABLE).update(payload).eq("id", input.id).eq("user_id", userId)
    : supabase.from(CAMPAIGNS_TABLE).insert(payload);
  const { data, error } = await query.select("*").single();
  if (error) throw new Error(error.message);
  return mapCampaign(data as CampaignRow);
}

export async function deleteCampaignForUser(userId: string, campaignId: string) {
  await confirmDeletion(ensureConfigured().from(CAMPAIGNS_TABLE).delete()
    .eq("id", campaignId).eq("user_id", userId).select("id").maybeSingle());
}

export async function loadCampaignCreatorsForUser(userId: string, campaignId: string) {
  const rows = await readPages((from, to) => ensureConfigured()
    .from(CAMPAIGN_CREATORS_TABLE)
    .select(LINK_SELECT)
    .eq("user_id", userId)
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true }).range(from, to));
  return rows.map((row) => mapCreatorLink(row as unknown as CampaignCreatorRow));
}

export async function addCreatorToCampaign(userId: string, campaignId: string, creatorId: string) {
  const supabase = ensureConfigured();
  const { data, error } = await supabase.from(CAMPAIGN_CREATORS_TABLE).insert({
    user_id: userId,
    campaign_id: campaignId,
    creator_id: creatorId,
  }).select(LINK_SELECT).single();
  if (!error) return mapCreatorLink(data as unknown as CampaignCreatorRow);
  if (error.code === "23505") {
    const { data: existing, error: existingError } = await supabase.from(CAMPAIGN_CREATORS_TABLE)
      .select(LINK_SELECT).eq("user_id", userId).eq("campaign_id", campaignId).eq("creator_id", creatorId).single();
    if (existingError) throw new Error(existingError.message);
    return mapCreatorLink(existing as unknown as CampaignCreatorRow);
  }
  throw new Error(error.message);
}

export async function updateCampaignCreatorForUser(
  userId: string,
  linkId: string,
  patch: Partial<Pick<CampaignCreatorRecord, "projectStatus" | "proposedRate" | "agreedRate" | "rateCurrency" | "deliverables" | "nextStep" | "followUpDate" | "notes" | "agencyName" | "contactName" | "contactEmail">>,
) {
  const payload = {
    ...(patch.agencyName !== undefined ? { agency_name: patch.agencyName.trim() || null } : {}),
    ...(patch.contactName !== undefined ? { contact_name: patch.contactName.trim() || null } : {}),
    ...(patch.contactEmail !== undefined ? { contact_email: patch.contactEmail.trim() || null } : {}),
    ...(patch.projectStatus ? { project_status: patch.projectStatus } : {}),
    ...(patch.proposedRate !== undefined ? { proposed_rate: patch.proposedRate.trim() || null } : {}),
    ...(patch.agreedRate !== undefined ? { agreed_rate: patch.agreedRate.trim() || null } : {}),
    ...(patch.rateCurrency ? { rate_currency: patch.rateCurrency.trim().toUpperCase() } : {}),
    ...(patch.deliverables !== undefined ? { deliverables: patch.deliverables.trim() || null } : {}),
    ...(patch.nextStep !== undefined ? { next_step: patch.nextStep.trim() || null } : {}),
    ...(patch.followUpDate !== undefined ? { follow_up_date: patch.followUpDate || null } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes.trim() || null } : {}),
  };
  const supabase = ensureConfigured();
  const { data, error } = await supabase.from(CAMPAIGN_CREATORS_TABLE).update(payload).eq("id", linkId).eq("user_id", userId).select(LINK_SELECT).single();
  if (error) throw new Error(error.message);
  return mapCreatorLink(data as unknown as CampaignCreatorRow);
}

export async function removeCreatorFromCampaign(userId: string, linkId: string) {
  await confirmDeletion(ensureConfigured().from(CAMPAIGN_CREATORS_TABLE).delete()
    .eq("id", linkId).eq("user_id", userId).select("id").maybeSingle());
}
