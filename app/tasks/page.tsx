"use client";

import { useCallback, useState } from "react";
import { PageShell } from "@/components/os/page-shell";
import { useLanguage } from "@/components/os/language-context";
import { AppButton } from "@/components/os/ui/app-button";
import { WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { TaskCalendar, TaskKanban, TaskTable } from "@/components/os/workspace-task-views";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { loadWorkspaceCampaigns } from "@/lib/workspace-supabase";
import { dateOffset, localDateKey, taskIsOverdue, type WorkspaceTask } from "@/lib/workspace-tasks";
import { deleteManualTask, loadTaskWorkspace, updateTaskStatus } from "@/lib/task-store";
import { useSupabaseAuth } from "@/components/os/supabase-auth-context";
import { TaskEditor } from "@/components/os/task-editor";
import { AppSelect } from "@/components/os/ui/app-select";
import { label } from "@/lib/workspace-navigation";
import { WorkspaceHistoryInit } from "@/components/os/workspace-history-init";

const views = {
  list: label("List", "列表"),
  kanban: label("Kanban", "看板"),
  calendar: label("Calendar", "日历"),
} as const;

export default function TasksPage() {
  const { locale, pick } = useLanguage();
  const { userId } = useSupabaseAuth();
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<WorkspaceTask | "new" | null>(null);
  const [campaignFilter, setCampaignFilter] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [date] = useState(() => new Date());
  const [view, setView] = useState<keyof typeof views>("list");
  const [month, setMonth] = useState(() => new Date(date.getFullYear(), date.getMonth(), 1));
  const today = localDateKey(date);
  const from = view === "calendar" ? localDateKey(month) : undefined;
  const through = view === "calendar"
    ? localDateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0))
    : localDateKey(dateOffset(date, 14));
  const load = useCallback((owner: string) => loadTaskWorkspace(owner, { from, through }, Boolean(from)), [from, through]);
  const source = useWorkspaceData(load, JSON.stringify([from, through, revision]));
  const campaigns = useWorkspaceData(loadWorkspaceCampaigns);
  const tasks = (source.status === "ready" ? source.data.tasks : []).filter((task) =>
    (!campaignFilter || task.campaign_id === campaignFilter) && (!overdue || taskIsOverdue(task, today)));
  const moveMonth = (delta: number) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  const refresh = () => setRevision((value) => value + 1);
  async function run(action: () => Promise<void>) {
    setBusy(true); setError("");
    try { await action(); refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  }
  const actions = (task: WorkspaceTask) => !userId || !task.persisted ? null : <div className="flex flex-wrap gap-1">
    <AppButton variant="text" disabled={busy} onClick={() => void run(() => updateTaskStatus(userId, task.id, task.status === "completed" ? "pending" : "completed"))}>
      {pick(task.status === "completed" ? label("Reopen", "重新打开") : label("Complete", "完成"))}
    </AppButton>
    {task.source_kind === "manual" && <>
      <AppButton variant="text" onClick={() => setEditor(task)}>{pick(label("Edit", "编辑"))}</AppButton>
      <AppButton variant="text" disabled={busy} onClick={() => {
        if (window.confirm(pick(label("Delete this task?", "删除此任务？")))) void run(() => deleteManualTask(userId, task.id));
      }}>{pick(label("Delete", "删除"))}</AppButton>
    </>}
  </div>;

  return <PageShell title={pick(label("My Tasks", "我的任务"))}
    description={pick(label("Manual tasks, collaboration follow-ups and campaign deadlines", "手动任务、合作跟进和项目截止事项"))}
    headerAction={userId && <AppButton variant="primary" onClick={() => setEditor("new")}>{pick(label("New task", "新建任务"))}</AppButton>}>
    {editor && userId && <TaskEditor key={userId + (editor === "new" ? "new" : editor.id)} owner={userId}
      task={editor === "new" ? null : editor} done={() => { setEditor(null); refresh(); }} />}
    {userId && <WorkspaceHistoryInit key={userId} refreshed={refresh} />}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="flex flex-wrap items-end gap-3">
      <label className="w-full sm:w-64">{pick(label("Filter by campaign", "按项目筛选"))}<AppSelect value={campaignFilter} onChange={(event) => setCampaignFilter(event.target.value)}>
        <option value="">{pick(label("All campaigns", "全部项目"))}</option>{campaigns.status === "ready" && campaigns.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </AppSelect></label>
      <label className="flex items-center gap-2 py-2"><input type="checkbox" checked={overdue} onChange={(event) => setOverdue(event.target.checked)} />{pick(label("Overdue only", "仅显示逾期"))}</label>
    </div>
    <WorkspacePanel title={pick(label("Task views", "任务视图"))}>
      <div className="workspace-tabs" role="group" aria-label={pick(label("Task views", "任务视图"))}>
        {(Object.keys(views) as (keyof typeof views)[]).map((key) => <button key={key} type="button" className="workspace-tab"
          aria-pressed={view === key} onClick={() => setView(key)}>{pick(views[key])}</button>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--os-border)] px-4 py-2">
        <p className="os-helper-text">{view === "calendar"
          ? new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(month)
          : pick(label("All stored tasks and upcoming reminders", "全部已保存任务以及近期提醒"))}</p>
        {view === "calendar" && <div className="flex flex-wrap gap-1">
          <AppButton onClick={() => moveMonth(-1)}>{pick(label("Previous month", "上个月"))}</AppButton>
          <AppButton onClick={() => moveMonth(1)}>{pick(label("Next month", "下个月"))}</AppButton>
        </div>}
      </div>
      {(source.status !== "ready" || !source.data.complete) && <WorkspaceState
        kind={source.status === "ready" ? "error" : source.status}
        detail={pick(label("One or more task sources could not be loaded yet.", "部分任务来源尚未加载。"))} />}
      {view === "list" && (tasks.length > 0 ? <TaskTable tasks={tasks} today={today} actions={actions} />
        : source.status === "ready" && <WorkspaceState kind="empty" />)}
      {view === "kanban" && <TaskKanban tasks={tasks} today={today} actions={actions} />}
      {view === "calendar" && <TaskCalendar tasks={tasks} month={month} today={today} />}
    </WorkspacePanel>
  </PageShell>;
}
