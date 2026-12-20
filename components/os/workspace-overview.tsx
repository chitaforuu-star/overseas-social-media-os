"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageShell } from "@/components/os/page-shell";
import { useLanguage } from "@/components/os/language-context";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { MetricSummary, StatusLabel, WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { TaskTable } from "@/components/os/workspace-task-views";
import { campaignDeadlineTasks, loadWorkspaceCampaigns, loadWorkspacePipeline } from "@/lib/workspace-supabase";
import { loadPendingBriefReviews, loadTaskWorkspace } from "@/lib/task-store";
import { dateOffset, localDateKey } from "@/lib/workspace-tasks";
import { campaignStatusLabels, campaignCreatorStatusLabels } from "@/lib/campaign-types";
import { copy } from "@/lib/translations";
import { label } from "@/lib/workspace-navigation";

export function WorkspaceOverview() {
  const { locale, pick } = useLanguage();
  const [date] = useState(() => new Date());
  const today = localDateKey(date);
  const horizon = localDateKey(dateOffset(date, 14));
  const loadTasks = useCallback((owner: string) => loadTaskWorkspace(owner, { through: horizon }, true), [horizon]);
  const campaigns = useWorkspaceData(loadWorkspaceCampaigns);
  const taskSource = useWorkspaceData(loadTasks, horizon);
  const reviews = useWorkspaceData(loadPendingBriefReviews);
  const pipeline = useWorkspaceData(loadWorkspacePipeline);
  const campaignItems = campaigns.status === "ready" ? campaigns.data : [];
  const active = campaignItems.filter((item) => item.status === "active");
  const tasks = taskSource.status === "ready" ? taskSource.data.tasks.filter((task) => task.status !== "completed") : [];
  const complete = taskSource.status === "ready" && taskSource.data.complete;
  const taskStatus = taskSource.status === "ready" ? "error" : taskSource.status;
  const followUps = tasks.filter((task) => task.task_type === "creator_follow_up" || task.task_type === "outreach_follow_up");
  const deadlines = campaignDeadlineTasks(campaignItems, horizon, today).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const sourceLabel = (status: string) => pick(status === "loading" ? label("Loading", "加载中")
    : status === "disconnected" ? label("Sign in required", "需要登录") : label("Source unavailable", "数据源不可用"));
  const action = (href: string, text: string) => <Link className="os-btn os-btn-text" href={href}>{text}<ArrowUpRight size={13} aria-hidden="true" /></Link>;

  return <PageShell title={pick(label("Overview", "工作概览"))}
    description={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(date)}
    headerAction={<Link className="os-btn os-btn-secondary" href="/campaigns">{pick(label("View campaigns", "查看项目"))}</Link>}>
    <div className="workspace-panel grid grid-cols-2 divide-x divide-[var(--os-border)] lg:grid-cols-4">
      <MetricSummary title={pick(label("Active Campaigns", "进行中的项目"))} value={campaigns.status === "ready" ? active.length : null} href="/campaigns"
        detail={campaigns.status === "ready" ? pick(label("Campaigns marked active", "状态为进行中")) : sourceLabel(campaigns.status)} />
      <MetricSummary title={pick(label("Tasks Due Today", "今日待办"))} value={complete ? tasks.filter((task) => task.due_date === today).length : null}
        href="/tasks" detail={complete ? pick(label("Open tasks due today", "今天到期的未完成事项")) : sourceLabel(taskStatus)} />
      <MetricSummary title={pick(label("Creator Follow-ups", "达人跟进"))} value={complete ? followUps.length : null} href="/tasks"
        detail={complete ? pick(label("Overdue and next 14 days", "已逾期及未来 14 天")) : sourceLabel(taskStatus)} />
      <MetricSummary title={pick(label("Pending Brief Reviews", "待审核简报"))} value={reviews.status === "ready" ? reviews.data : null}
        href="/briefs" detail={reviews.status === "ready" ? pick(label("Brief versions in review", "审核中的简报版本")) : sourceLabel(reviews.status)} />
    </div>

    <WorkspacePanel title={pick(label("Upcoming Tasks", "近期跟进"))} action={action("/tasks", pick(label("Open My Tasks", "打开我的任务")))}>
      {tasks.length ? <TaskTable tasks={tasks.slice(0, 8)} today={today} /> : null}
      {complete
        ? !tasks.length && <WorkspaceState kind="empty" detail={pick(label("No follow-ups or deadlines in this window.", "此时间范围内暂无跟进或截止事项。"))} />
        : <WorkspaceState kind={taskStatus} detail={pick(label("Some task sources may be unavailable.", "部分任务来源可能无法读取。"))} />}
    </WorkspacePanel>

    <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
      <WorkspacePanel title={pick(label("Campaign Progress", "项目进度"))} action={action("/campaigns", pick(label("All campaigns", "全部项目")))}>
        {campaigns.status !== "ready" ? <WorkspaceState kind={campaigns.status} /> : active.length
          ? <ul>{active.slice(0, 6).map((item) => <li className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--os-border)] px-4 py-3 last:border-0" key={item.id}>
              <div><Link className="font-semibold hover:underline" href={`/campaigns/${item.id}`}>{item.name}</Link><p className="os-helper-text">{item.clientName}</p></div>
              <StatusLabel>{pick(copy.campaigns.status[campaignStatusLabels[item.status]])}</StatusLabel>
              <span className="workspace-mono text-xs">{item.creatorCount ?? 0} {pick(label("creator links", "达人关联"))}</span>
            </li>)}</ul>
          : <WorkspaceState kind="empty" detail={pick(label("No active campaigns.", "暂无进行中的项目。"))} />}
      </WorkspacePanel>
      <WorkspacePanel title={pick(label("Creator Pipeline", "跨项目合作进度"))}>
        {pipeline.status !== "ready" ? <WorkspaceState kind={pipeline.status} /> : Object.keys(pipeline.data).length
          ? <dl className="workspace-panel-body grid grid-cols-2 gap-3">{Object.entries(pipeline.data).map(([status, count]) => <div key={status} className="flex justify-between gap-2">
              <dt><StatusLabel>{pick(campaignCreatorStatusLabels[status as keyof typeof campaignCreatorStatusLabels] ?? label(status, status))}</StatusLabel></dt>
              <dd className="workspace-mono">{count}</dd>
            </div>)}</dl>
          : <WorkspaceState kind="empty" detail={pick(label("No project creator links yet.", "暂无项目达人关联。"))} />}
      </WorkspacePanel>
    </div>
    <WorkspacePanel title={pick(label("Upcoming Deadlines", "即将到期的交付节点"))}>
      {campaigns.status !== "ready" ? <WorkspaceState kind={campaigns.status} /> : deadlines.length
        ? <TaskTable tasks={deadlines.slice(0, 6)} today={today} />
        : <WorkspaceState kind="empty" detail={pick(label("No campaign end dates in the next 14 days.", "未来 14 天暂无项目结束日期。"))} />}
    </WorkspacePanel>
  </PageShell>;
}
