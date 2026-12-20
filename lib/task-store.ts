"use client";

import { allWorkspaceRows, unwrap, workspaceDb } from "@/lib/workspace-db";
import { campaignDeadlineTasks, crmTaskSource, loadWorkspaceCampaigns } from "@/lib/workspace-supabase";
import type { WorkspaceTask } from "@/lib/workspace-tasks";

type TaskRow = Omit<WorkspaceTask, "client_name" | "campaign_name" | "due_date" | "source_record_id"> & {
  client: { name: string } | null; campaign: { name: string; client: { name: string } | null } | null;
  due_date: string | null; source_record_id: string | null;
};
const table = "workspace_tasks";
const select = "*,client:clients!workspace_tasks_client_id_user_id_fkey(name),campaign:campaigns!workspace_tasks_campaign_id_user_id_fkey(name,client:clients!campaigns_client_owner_fk(name))";

export type TaskInput = Pick<WorkspaceTask, "title" | "description" | "client_id" | "campaign_id" | "creator_id" | "priority" | "status" | "due_date" | "assignee">;

export async function loadStoredTasks(owner: string, dates?: { from?: string; through: string }, campaignId?: string) {
  const rows = await allWorkspaceRows((from, to) => {
    let query = workspaceDb().from(table).select(select).eq("user_id", owner);
    if (dates) {
      query = query.lte("due_date", dates.through);
      if (dates.from) query = query.gte("due_date", dates.from);
    }
    if (campaignId) query = query.eq("campaign_id", campaignId);
    return query.order("due_date", { nullsFirst: false }).order("id").range(from, to);
  });
  return (rows as unknown as TaskRow[]).map(({ client, campaign, ...item }): WorkspaceTask => ({
    ...item, client_name: client?.name ?? campaign?.client?.name, campaign_name: campaign?.name,
    due_date: item.due_date ?? "", source_record_id: item.source_record_id ?? item.id, persisted: true,
  }));
}

export async function loadTaskWorkspace(owner: string, dates: { from?: string; through: string }, bounded: boolean) {
  const sources = await Promise.allSettled([
    loadStoredTasks(owner, bounded ? dates : undefined), crmTaskSource.list(owner, dates), loadWorkspaceCampaigns(owner),
  ]);
  const [tasks, crm, campaigns] = sources;
  return {
    complete: sources.every((source) => source.status === "fulfilled"),
    tasks: [
      ...(tasks.status === "fulfilled" ? tasks.value : []),
      ...(crm.status === "fulfilled" ? crm.value : []),
      ...campaignDeadlineTasks(campaigns.status === "fulfilled" ? campaigns.value : [], dates.through, dates.from),
    ].sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999") || a.id.localeCompare(b.id)),
  };
}

export async function saveManualTask(owner: string, input: TaskInput, id?: string) {
  const payload = { ...input, title: input.title.trim(), due_date: input.due_date || null };
  const query = id
    ? workspaceDb().from(table).update(payload).eq("id", id).eq("user_id", owner).eq("source_kind", "manual")
    : workspaceDb().from(table).insert({ ...payload, user_id: owner, task_type: "manual" });
  unwrap(await query.select("id").single());
}

export async function deleteManualTask(owner: string, id: string) {
  unwrap(await workspaceDb().from(table).delete().eq("id", id).eq("user_id", owner).eq("source_kind", "manual").select("id").single());
}

export async function updateTaskStatus(owner: string, id: string, status: WorkspaceTask["status"]) {
  unwrap(await workspaceDb().from(table).update({ status }).eq("id", id).eq("user_id", owner).select("id").single());
}

export async function loadPendingBriefReviews(owner: string) {
  const { error, count } = await workspaceDb().from("campaign_brief_versions").select("id", { head: true, count: "exact" })
    .eq("user_id", owner).eq("review_status", "in_review");
  if (error) throw new Error(error.message);
  return count ?? 0;
}
