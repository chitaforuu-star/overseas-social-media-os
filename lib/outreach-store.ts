"use client";

import { allWorkspaceRows, unwrap, workspaceDb } from "@/lib/workspace-db";
import type { OutreachDraft } from "@/lib/outreach-templates";

export type OutreachThread = { id: string; campaign_creator_id: string; subject: string; created_at: string };
export type OutreachEvent = OutreachDraft & { id: string; event_type: "draft" | "sent" | "reply"; created_at: string };

export function loadOutreachThreads(owner: string, campaignId: string) {
  return allWorkspaceRows<OutreachThread>((from, to) => workspaceDb().from("campaign_outreach_threads").select("*")
    .eq("user_id", owner).eq("campaign_id", campaignId).order("created_at", { ascending: false }).order("id").range(from, to));
}

export function loadOutreachHistory(owner: string, threadId: string) {
  return allWorkspaceRows<OutreachEvent>((from, to) => workspaceDb().from("campaign_outreach_messages").select("*")
    .eq("user_id", owner).eq("thread_id", threadId).order("created_at", { ascending: false }).order("id").range(from, to));
}

export async function recordOutreach(campaignId: string, linkId: string, threadId: string | null, event: OutreachEvent["event_type"], draft: OutreachDraft) {
  return unwrap(await workspaceDb().rpc("record_campaign_outreach", {
    p_campaign_id: campaignId, p_campaign_creator_id: linkId, p_thread_id: threadId,
    p_event_type: event, p_subject: draft.subject.trim(), p_body: draft.body,
  })) as string;
}
