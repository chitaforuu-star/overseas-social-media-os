"use client";

import { allWorkspaceRows, unwrap, workspaceDb } from "@/lib/workspace-db";

export type DeliveryTable = "campaign_samples" | "campaign_deliverables" | "campaign_performance";
export type DeliveryRecord = { id: string; campaign_creator_id: string } & Record<string, string | number | boolean | null>;

export function readCampaignRecords(table: DeliveryTable, owner: string, campaign: string) {
  return allWorkspaceRows<DeliveryRecord>((from, to) => workspaceDb().from(table).select("*").eq("user_id", owner)
    .eq("campaign_id", campaign).order("created_at", { ascending: false }).order("id").range(from,to));
}

export async function saveCampaignRecord(table: DeliveryTable, owner: string, campaign: string, input: Record<string, string | number | boolean | null>, id?: string) {
  const query = id
    ? workspaceDb().from(table).update(input).eq("user_id", owner).eq("campaign_id", campaign).eq("id", id)
    : workspaceDb().from(table).insert({ ...input, user_id: owner, campaign_id: campaign });
  return unwrap(await query.select("*").single()) as DeliveryRecord;
}

export async function removeCampaignRecord(table: DeliveryTable, owner: string, campaign: string, id: string) {
  unwrap(await workspaceDb().from(table).delete().eq("user_id", owner).eq("campaign_id", campaign).eq("id", id).select("id").single());
}
