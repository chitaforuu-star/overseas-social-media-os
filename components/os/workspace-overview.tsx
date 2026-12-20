"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageShell } from "@/components/os/page-shell";
import { useLanguage } from "@/components/os/language-context";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { MetricSummary, StatusLabel, WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { TaskTable } from "@/components/os/workspace-task-views";
import { campaignDeadlineTasks, crmTaskSource, loadWorkspaceCampaigns, loadWorkspacePipeline } from "@/lib/workspace-supabase";
import { dateOffset, localDateKey } from "@/lib/workspace-tasks";
import { campaignStatusLabels, campaignCreatorStatusLabels } from "@/lib/campaign-types";
import { copy } from "@/lib/translations";
import { label } from "@/lib/workspace-navigation";

export function WorkspaceOverview() {
  const { locale, pick } = useLanguage();
  const [date] = useState(() => new Date());
  const today = localDateKey(date);
  const horizon = localDateKey(dateOffset(date, 14));
  const loadFollowUps = useCallback((owner: string) => crmTaskSource.list(owner, { through: horizon }), [horizon]);
  const campaigns = useWorkspaceData(loadWorkspaceCampaigns);
  const crm = useWorkspaceData(loadFollowUps, horizon);
  const pipeline = useWorkspaceData(loadWorkspacePipeline);
  const campaignItems = campaigns.status === "ready" ? campaigns.data : [];
  const active = campaignItems.filter((item) => item.status === "active");
  const followUps = crm.status === "ready" ? crm.data : [];
  const deadlines = campaignDeadlineTasks(campaignItems, horizon, today).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const tasks = [...followUps, ...campaignDeadlineTasks(campaignItems, horizon)].sort((a, b) => a.due_date.localeCompare(b.due_date));
  const sourceLabel = (status: string) => pick(status === "loading" ? label("Loading", "加载中")
    : status === "disconnected" ? label("Sign in required", "需要登录") : label("Source unavailable", "数据源不可用"));
  const action = (href: string, text: string) => <Link className="os-btn os-btn-text" href={href}>{text}<ArrowUpRight size={13} aria-hidden="true" /></Link>;

  return <PageShell title={pick(label("Overview", "工作概览"))}
    description={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(date)}
    headerAction={<Link className="os-btn os-btn-secondary" href="/campaigns">{pick(label("View campaigns", "查看项目"))}</Link>}>
    <div className="workspace-panel grid grid-cols-2 divide-x divide-[var(--os-border)] lg:grid-cols-4">
      <MetricSummary title={pick(label("Active Campaigns", "进行中的项目"))} value={campaigns.status === "ready" ? active.length : null} href="/campaigns"
        detail={campaigns.status === "ready" ? pick(label("Campaigns marked active", "状态为进行中")) : sourceLabel(campaigns.status)} />
      <MetricSummary title={pick(label("Tasks Due Today", "今日待办"))} value={crm.status === "ready" && campaigns.status === "ready" ? tasks.filter((task) => task.due_date === today).length : null}
        href="/tasks" detail={crm.status === "ready" && campaigns.status === "ready"
          ? pick(label("CRM follow-ups and campaign deadlines", "CRM 跟进和项目截止事项"))
          : sourceLabel(crm.status === "ready" ? campaigns.status : crm.status)} />
      <MetricSummary title={pick(label("Creator Follow-ups", "达人跟进"))} value={crm.status === "ready" ? followUps.length : null} href="/tasks"
        detail={crm.status === "ready" ? pick(label("Overdue and next 14 days", "已逾期及未来 14 天")) : sourceLabel(crm.status)} />
      <MetricSummary title={pick(label("Pending Reviews", "待审核内容"))} value={null} href="/content-hub" detail={pick(label("Review source not configured", "审核数据源尚未配置"))} />
    </div>

    <WorkspacePanel title={pick(label("Upcoming Tasks", "近期跟进"))} action={action("/tasks", pick(label("Open My Tasks", "打开我的任务")))}>
      {tasks.length ? <TaskTable tasks={tasks.slice(0, 8)} today={today} /> : null}
      {crm.status === "ready" && campaigns.status === "ready"
        ? !tasks.length && <WorkspaceState kind="empty" detail={pick(label("No follow-ups or deadlines in this window.", "此时间范围内暂无跟进或截止事项。"))} />
        : <WorkspaceState kind={crm.status === "error" || campaigns.status === "error" ? "error" : crm.status === "disconnected" ? "disconnected" : "loading"}
          detail={pick(label("This list uses CRM reminder dates and Campaign end dates.", "此列表读取 CRM 跟进日期及项目结束日期。"))} />}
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
