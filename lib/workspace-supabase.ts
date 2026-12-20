"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { loadCampaignsForUser } from "@/lib/campaign-supabase";
import type { CampaignCreatorStatus, CampaignRecordV2 } from "@/lib/campaign-types";
import type { WorkspaceTask, WorkspaceTaskSource } from "@/lib/workspace-tasks";

export async function loadWorkspaceCampaigns(owner: string) {
  return loadCampaignsForUser(owner);
}

export async function loadWorkspacePipeline(owner: string) {
  const totals: Partial<Record<CampaignCreatorStatus, number>> = {};
  const client = getSupabaseBrowserClient();
  for (let start = 0;;) {
    const { data, error } = await client.from("campaign_creators").select("project_status")
      .eq("user_id", owner).order("id").range(start, start + 199);
    if (error) throw new Error(error.message);
    if (!data?.length) return totals;
    for (const row of data) {
      const status = row.project_status as CampaignCreatorStatus;
      totals[status] = (totals[status] ?? 0) + 1;
    }
    start += data.length;
  }
}

export const crmTaskSource: WorkspaceTaskSource = {
  async list(owner, { from, through }) {
    const tasks: WorkspaceTask[] = [];
    const client = getSupabaseBrowserClient();
    for (let start = 0;;) {
      let query = client.from("creator_crm_creators")
        .select("id,name,next_step,follow_up_date,created_at")
        .eq("user_id", owner).not("follow_up_date", "is", null).lte("follow_up_date", through);
      if (from) query = query.gte("follow_up_date", from);
      const { data, error } = await query.order("follow_up_date").order("id").range(start, start + 199);
      if (error) throw new Error(error.message);
      if (!data?.length) return tasks;
      tasks.push(...data.map((row): WorkspaceTask => ({
        id: "creator:" + row.id, title: row.name, description: row.next_step ?? "",
        client_id: null, campaign_id: null, creator_id: row.id, task_type: "creator_follow_up",
        priority: "normal", status: "pending", due_date: row.follow_up_date, source_kind: "system",
        source_module: "creator_crm", source_record_id: row.id, assignee: null, created_at: row.created_at, completed_at: null,
      })));
      start += data.length;
    }
  },
};

export function campaignDeadlineTasks(campaigns: CampaignRecordV2[], through: string, from?: string): WorkspaceTask[] {
  return campaigns.filter((campaign) =>
    campaign.status !== "completed" && campaign.endDate && campaign.endDate <= through && (!from || campaign.endDate >= from),
  ).map((campaign) => ({
    id: "campaign:" + campaign.id, title: campaign.name, description: campaign.deliveryRequirements,
    client_id: campaign.clientId, client_name: campaign.clientName, campaign_id: campaign.id, campaign_name: campaign.name,
    creator_id: null, task_type: "campaign_deadline", priority: "normal",
    status: campaign.status === "active" ? "in_progress" : "pending", due_date: campaign.endDate,
    source_kind: "system", source_module: "campaigns", source_record_id: campaign.id,
    assignee: null, created_at: campaign.createdAt ?? null, completed_at: null,
  }));
}
