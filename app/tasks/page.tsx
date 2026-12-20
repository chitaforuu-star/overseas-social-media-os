"use client";

import { useCallback, useState } from "react";
import { PageShell } from "@/components/os/page-shell";
import { useLanguage } from "@/components/os/language-context";
import { AppButton } from "@/components/os/ui/app-button";
import { WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { TaskCalendar, TaskKanban, TaskTable } from "@/components/os/workspace-task-views";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { campaignDeadlineTasks, crmTaskSource, loadWorkspaceCampaigns } from "@/lib/workspace-supabase";
import { dateOffset, localDateKey } from "@/lib/workspace-tasks";
import { label } from "@/lib/workspace-navigation";

const views = {
  list: label("List", "列表"),
  kanban: label("Kanban", "看板"),
  calendar: label("Calendar", "日历"),
} as const;

export default function TasksPage() {
  const { locale, pick } = useLanguage();
  const [date] = useState(() => new Date());
  const [view, setView] = useState<keyof typeof views>("list");
  const [month, setMonth] = useState(() => new Date(date.getFullYear(), date.getMonth(), 1));
  const today = localDateKey(date);
  const from = view === "calendar" ? localDateKey(month) : undefined;
  const through = view === "calendar"
    ? localDateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0))
    : localDateKey(dateOffset(date, 14));
  const loadFollowUps = useCallback((owner: string) => crmTaskSource.list(owner, { from, through }), [from, through]);
  const crm = useWorkspaceData(loadFollowUps, JSON.stringify([from, through]));
  const campaigns = useWorkspaceData(loadWorkspaceCampaigns);
  const tasks = [
    ...(crm.status === "ready" ? crm.data : []),
    ...campaignDeadlineTasks(campaigns.status === "ready" ? campaigns.data : [], through, from),
  ].sort((a, b) => a.due_date.localeCompare(b.due_date));
  const moveMonth = (delta: number) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));

  return <PageShell title={pick(label("My Tasks", "我的任务"))}
    description={pick(label("CRM follow-ups and campaign deadlines", "集中查看 CRM 跟进和项目截止事项"))}>
    <WorkspacePanel title={pick(label("Task views", "任务视图"))}>
      <div className="workspace-tabs" role="group" aria-label={pick(label("Task views", "任务视图"))}>
        {(Object.keys(views) as (keyof typeof views)[]).map((key) => <button key={key} type="button" className="workspace-tab"
          aria-pressed={view === key} onClick={() => setView(key)}>{pick(views[key])}</button>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--os-border)] px-4 py-2">
        <p className="os-helper-text">{view === "calendar"
          ? new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(month)
          : pick(label("Overdue and next 14 days", "已逾期及未来 14 天"))}</p>
        {view === "calendar" && <div className="flex flex-wrap gap-1">
          <AppButton onClick={() => moveMonth(-1)}>{pick(label("Previous month", "上个月"))}</AppButton>
          <AppButton onClick={() => moveMonth(1)}>{pick(label("Next month", "下个月"))}</AppButton>
        </div>}
      </div>
      {(crm.status !== "ready" || campaigns.status !== "ready") && <WorkspaceState
        kind={crm.status === "error" || campaigns.status === "error" ? "error" : crm.status === "disconnected" ? "disconnected" : "loading"}
        detail={pick(label("One or more task sources could not be loaded yet.", "部分任务来源尚未加载。"))} />}
      {view === "list" && (tasks.length > 0 ? <TaskTable tasks={tasks} today={today} />
        : crm.status === "ready" && campaigns.status === "ready" && <WorkspaceState kind="empty" />)}
      {view === "kanban" && <TaskKanban tasks={tasks} today={today} />}
      {view === "calendar" && <TaskCalendar tasks={tasks} month={month} today={today} />}
    </WorkspacePanel>
    <p className="os-helper-text">{pick(label("Read-only view of existing reminders. Manual tasks and automated workflows are not configured.", "当前为现有提醒的只读视图。手动任务和自动任务流程尚未配置。"))}</p>
  </PageShell>;
}
