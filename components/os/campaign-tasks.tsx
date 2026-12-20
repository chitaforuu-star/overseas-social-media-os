"use client";

import { useCallback } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/os/language-context";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { TaskTable } from "@/components/os/workspace-task-views";
import { loadStoredTasks } from "@/lib/task-store";
import { campaignDeadlineTasks } from "@/lib/workspace-supabase";
import { dateOffset, localDateKey } from "@/lib/workspace-tasks";
import type { CampaignRecordV2 } from "@/lib/campaign-types";
import { label } from "@/lib/workspace-navigation";

export function CampaignTasks({ campaign, date }: { campaign: CampaignRecordV2; date: Date }) {
  const { pick } = useLanguage();
  const load = useCallback((owner: string) => loadStoredTasks(owner, undefined, campaign.id), [campaign.id]);
  const tasks = useWorkspaceData(load, campaign.id);
  const deadline = campaignDeadlineTasks([campaign], localDateKey(dateOffset(date, 14)));
  const items = tasks.status === "ready" ? [...tasks.data, ...deadline] : deadline;
  return <WorkspacePanel title={pick(label("Campaign tasks", "项目任务"))} action={<Link href="/tasks" className="os-btn os-btn-text">{pick(label("Open My Tasks", "打开我的任务"))}</Link>}>
    {items.length > 0 && <TaskTable tasks={items} today={localDateKey(date)} />}
    {tasks.status !== "ready" ? <WorkspaceState kind={tasks.status} /> : !items.length && <WorkspaceState kind="empty" />}
  </WorkspacePanel>;
}
