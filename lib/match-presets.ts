"use client";

import { creatorCountryFilterRegexPatterns, normalizeCreatorCountry } from "@/lib/creator-classification";
import type { CreatorDatabasePageQuery } from "@/lib/creator-crm-supabase";
import type { MatchCriteria } from "@/lib/creator-matching";
import { allWorkspaceRows, unwrap, workspaceDb } from "@/lib/workspace-db";

export type MatchRules = Omit<MatchCriteria, "marketMatches">;
type Row = {
  id: string; name: string | null; country: string | null; platform: string | null;
  points: number; maximum: number; reasons: string[]; missing: string[];
};
export type MatchPreset = { id: string; name: string; filters: CreatorDatabasePageQuery; weights: MatchRules };

export async function rankCreators(campaign: string, markets: string[], query: CreatorDatabasePageQuery, rules: MatchRules) {
  const patterns = [...new Set(markets.map(normalizeCreatorCountry).filter(Boolean))].flatMap(creatorCountryFilterRegexPatterns);
  return unwrap(await workspaceDb().rpc("rank_campaign_creators", {
    p_campaign: campaign, p_filters: { ...query, search: query.search.trim() }, p_rules: rules,
    p_market_patterns: patterns, p_country_patterns: query.country ? creatorCountryFilterRegexPatterns(query.country) : [], p_page: query.page,
  })) as { totalCount: number; rows: Row[] };
}

export function listMatchPresets(owner: string, campaign: string) {
  return allWorkspaceRows<MatchPreset>((from, to) => workspaceDb().from("campaign_match_presets").select("id,name,filters,weights")
    .eq("user_id", owner).eq("campaign_id", campaign).order("name").order("id").range(from,to));
}

export async function loadMatchCandidates(owner: string, preset: string) {
  const rows = await allWorkspaceRows((from, to) => workspaceDb().from("campaign_match_candidates")
    .select("creator_id,creator:creator_crm_creators(name)").eq("user_id", owner).eq("preset_id", preset).order("creator_id").range(from,to));
  return Object.fromEntries((rows as unknown as { creator_id: string; creator: { name: string } | null }[])
    .map((row) => [row.creator_id, row.creator?.name || row.creator_id]));
}

export async function saveMatchPreset(campaign: string, name: string, filters: CreatorDatabasePageQuery, weights: MatchRules, ids: string[]) {
  unwrap(await workspaceDb().rpc("save_matching_preset", {
    p_campaign: campaign, p_name: name, p_filters: filters, p_weights: weights, p_creators: ids,
  }));
}
