"use client";

import { allWorkspaceRows, unwrap, workspaceDb } from "@/lib/workspace-db";
import type { BriefFormat, BriefLanguage } from "@/lib/brief-templates";

export type BriefVersion = {
  id: string; campaign_id: string; brief_key: string; version: number; title: string;
  language: BriefLanguage; platform: string; content_format: BriefFormat; body: string;
  review_status: "draft" | "in_review" | "approved" | "changes_requested"; created_at: string;
};
const table = "campaign_brief_versions";

export async function loadBriefMaterials(owner: string, campaign: string) {
  return unwrap(await workspaceDb().from("campaign_brief_materials").select("language,material")
    .eq("campaign_id", campaign).eq("user_id", owner)) as { language: BriefLanguage; material: string }[];
}

export async function saveBriefMaterial(owner: string, campaign: string, language: BriefLanguage, material: string) {
  unwrap(await workspaceDb().from("campaign_brief_materials").upsert({
    user_id: owner, campaign_id: campaign, language, material,
  }, { onConflict: "campaign_id,language" }));
}

export function loadBriefVersions(owner: string, campaignId: string) {
  return allWorkspaceRows<BriefVersion>((from, to) => workspaceDb().from(table).select("*").eq("user_id", owner)
    .eq("campaign_id", campaignId).order("created_at", { ascending: false }).order("id").range(from, to));
}

export async function saveBriefVersion(owner: string, draft: Omit<BriefVersion, "id" | "review_status" | "created_at">) {
  return unwrap(await workspaceDb().from(table).insert({ ...draft, user_id: owner }).select("*").single()) as BriefVersion;
}

export async function setBriefReview(owner: string, id: string, status: BriefVersion["review_status"]) {
  unwrap(await workspaceDb().from(table).update({ review_status: status }).eq("user_id", owner).eq("id", id).select("id").single());
}
