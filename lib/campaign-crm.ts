"use client";

import { allWorkspaceRows, unwrap, workspaceDb } from "@/lib/workspace-db";

export const quoteKinds = ["asking", "offer", "counter", "agreed", "note"] as const;
export type Quote = {
  id: string;
  kind: typeof quoteKinds[number];
  amount: number | null;
  currency: string;
  note: string;
  created_at: string;
};

export async function loadQuotes(owner: string, linkId: string) {
  return allWorkspaceRows<Quote>((from, to) => workspaceDb().from("campaign_creator_quotes")
    .select("id,kind,amount,currency,note,created_at").eq("user_id", owner)
    .eq("campaign_creator_id", linkId).order("created_at", { ascending: false }).order("id").range(from, to));
}

export async function addQuote(owner: string, linkId: string, input: Pick<Quote, "kind" | "amount" | "currency" | "note">) {
  unwrap(await workspaceDb().from("campaign_creator_quotes").insert({
    user_id: owner, campaign_creator_id: linkId, ...input,
  }));
}

export async function addCampaignCandidates(owner: string, campaignId: string, ids: string[]) {
  if (!ids.length) return;
  unwrap(await workspaceDb().from("campaign_creators").upsert([...new Set(ids)].map((id) => ({
    user_id: owner, campaign_id: campaignId, creator_id: id,
  })), { onConflict: "campaign_id,creator_id", ignoreDuplicates: true }));
}
