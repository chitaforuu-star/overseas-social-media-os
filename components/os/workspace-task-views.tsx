"use client";

import Link from "next/link";
import { useLanguage } from "@/components/os/language-context";
import { StatusLabel } from "@/components/os/ui/workspace-ui";
import { dateOffset, localDateKey, taskHref, taskIsOverdue, type WorkspaceTask } from "@/lib/workspace-tasks";
import { label } from "@/lib/workspace-navigation";

export const taskStatuses = {
  pending: label("Pending", "待处理"),
  in_progress: label("In progress", "进行中"),
  completed: label("Completed", "已完成"),
};

const priorities = {
  normal: label("Normal", "普通"),
  high: label("High", "高优先级"),
  urgent: label("Urgent", "紧急"),
};

const taskTypes = {
  creator_follow_up: label("Creator follow-up", "达人跟进"),
  campaign_deadline: label("Campaign deadline", "项目截止"),
  manual: label("Manual task", "手动任务"),
  outreach_follow_up: label("Outreach follow-up", "建联跟进"),
  outreach_reply: label("Review reply", "查看回复"),
  negotiation: label("Negotiation", "议价"),
  confirmation: label("Collaboration confirmation", "确认合作"),
  brief_review: label("Brief review", "简报审核"),
  sample_content_follow_up: label("Follow up on sample content", "跟进寄样内容"),
  delivery_review: label("Review delivery draft", "审核交付初稿"),
  delivery_revision: label("Check delivery revisions", "跟进内容修改"),
  delivery_reminder: label("Follow up on missing draft", "催交初稿"),
  delivery_publish_check: label("Check publication and tracking", "检查上线及追踪"),
};

export function taskTitle(task: WorkspaceTask, pick: (text: { en: string; zh: string }) => string) {
  return task.persisted && task.source_kind === "system" ? pick(taskTypes[task.task_type]) : task.title;
}

function TaskStatus({ task }: { task: WorkspaceTask }) {
  const { pick } = useLanguage();
  return <StatusLabel tone={task.status === "completed" ? "success" : "neutral"}>{pick(taskStatuses[task.status])}</StatusLabel>;
}

function TaskDue({ task, today }: { task: WorkspaceTask; today: string }) {
  const { pick } = useLanguage();
  return <div className="flex flex-wrap items-center gap-1.5">
    {task.due_date ? <time className="workspace-mono text-xs" dateTime={task.due_date}>{task.due_date}</time> : <span className="os-helper-text">{pick(label("No due date", "无截止日期"))}</span>}
    {taskIsOverdue(task, today) && <StatusLabel tone="danger">{pick(label("Overdue", "已逾期"))}</StatusLabel>}
  </div>;
}

function TaskPriority({ task }: { task: WorkspaceTask }) {
  const { pick } = useLanguage();
  return <StatusLabel tone={task.priority === "urgent" ? "danger" : task.priority === "high" ? "priority" : "neutral"}>
    {pick(priorities[task.priority])}
  </StatusLabel>;
}

export function TaskTable({ tasks, today, actions }: { tasks: WorkspaceTask[]; today: string; actions?: (task: WorkspaceTask) => React.ReactNode }) {
  const { pick } = useLanguage();
  const columns = [label("Task", "任务"), label("Client / Campaign", "客户 / 项目"), label("Type", "类型"),
    label("Priority", "优先级"), label("Due date", "截止日期"), label("Status", "状态")];
  return <>
    <ul className="divide-y divide-[var(--os-border)] md:hidden">
      {tasks.map((task) => <li key={task.id} className="space-y-2 px-4 py-3">
        <Link href={taskHref(task)} className="block break-words font-semibold hover:underline">{taskTitle(task, pick)}</Link>
        <p className="os-helper-text">{[task.client_name, task.campaign_name].filter(Boolean).join(" / ") || pick(label("Unassigned", "未关联"))}</p>
        {task.description && <p className="os-helper-text break-words">{task.description}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <span className="os-helper-text">{pick(taskTypes[task.task_type])}</span><TaskDue task={task} today={today} />
          <TaskPriority task={task} /><TaskStatus task={task} />
        </div>
        {actions?.(task)}
      </li>)}
    </ul>
    <div className="hidden overflow-x-auto md:block"><table className="workspace-table">
      <thead><tr>{columns.map((column) => <th scope="col" key={column.en}>{pick(column)}</th>)}{actions && <th scope="col">{pick(label("Actions", "操作"))}</th>}</tr></thead>
      <tbody>{tasks.map((task) => <tr key={task.id}>
        <td><Link href={taskHref(task)} className="font-semibold underline-offset-2 hover:underline">{taskTitle(task, pick)}</Link>
          {task.description && <p className="os-helper-text mt-1 max-w-[32ch] truncate" title={task.description}>{task.description}</p>}</td>
        <td>{[task.client_name, task.campaign_name].filter(Boolean).join(" / ") || pick(label("Unassigned", "未关联"))}</td>
        <td>{pick(taskTypes[task.task_type])}</td><td><TaskPriority task={task} /></td>
        <td><TaskDue task={task} today={today} /></td><td><TaskStatus task={task} /></td>
        {actions && <td>{actions(task)}</td>}
      </tr>)}</tbody>
    </table></div>
  </>;
}

export function TaskKanban({ tasks, today, actions }: { tasks: WorkspaceTask[]; today: string; actions?: (task: WorkspaceTask) => React.ReactNode }) {
  const { pick } = useLanguage();
  return <div className="grid gap-3 p-3 md:grid-cols-3">
    {(Object.keys(taskStatuses) as (keyof typeof taskStatuses)[]).map((status) => {
      const lane = tasks.filter((task) => task.status === status);
      return <section key={status} className="min-w-0 rounded-lg bg-[var(--os-secondary)] p-3">
        <h3 className="mb-2 font-semibold">{pick(taskStatuses[status])} <span className="workspace-mono text-xs">{lane.length}</span></h3>
        {lane.length ? lane.map((task) => <article key={task.id} className="workspace-panel mb-2 grid gap-2 p-3">
          <Link className="break-words font-medium underline-offset-2 hover:underline" href={taskHref(task)}>{taskTitle(task, pick)}</Link>
          <p className="os-helper-text">{pick(taskTypes[task.task_type])}</p>
          <div className="flex flex-wrap items-center gap-2"><TaskPriority task={task} /><TaskDue task={task} today={today} /></div>
          {actions?.(task)}
        </article>) : <p className="os-helper-text">{pick(label("No tasks", "暂无任务"))}</p>}
      </section>;
    })}
  </div>;
}

export function TaskCalendar({ tasks, month, today }: { tasks: WorkspaceTask[]; month: Date; today: string }) {
  const { locale, pick } = useLanguage();
  const offset = (month.getDay() + 6) % 7;
  const monthLength = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const col = new Intl.DateTimeFormat(locale, { weekday: "short" });
  return <div className="overflow-x-auto">
    <div className="grid min-w-[630px] grid-cols-7 gap-px bg-[var(--os-border)]">
      {Array.from({ length: 7 }, (_, i) => <p key={i} className="bg-[var(--os-secondary)] px-2 py-1 text-xs">{col.format(new Date(2024, 0, 1 + i))}</p>)}
      {Array.from({ length: Math.ceil((offset + monthLength) / 7) * 7 }, (_, i) => {
        const date = dateOffset(month, i - offset);
        const dateKey = localDateKey(date);
        const inMonth = date.getMonth() === month.getMonth();
        return <div key={dateKey} className={`min-h-20 min-w-0 px-2 py-1 ${inMonth ? "bg-white" : "bg-[var(--os-secondary)]"}`}>
          <time dateTime={dateKey} className={`workspace-mono text-xs ${dateKey === today ? "font-bold underline" : "text-neutral-600"}`}>{date.getDate()}</time>
          {inMonth && tasks.filter((task) => task.due_date === dateKey).map((task) => <Link key={task.id} href={taskHref(task)}
            className="mt-1 block truncate rounded border border-[var(--os-border)] px-1 text-xs hover:bg-[var(--os-secondary)]"
            title={taskTitle(task, pick)}>{taskTitle(task, pick)}{taskIsOverdue(task, today) && <span className="sr-only"> {pick(label("Overdue", "已逾期"))}</span>}</Link>)}
        </div>;
      })}
    </div>
  </div>;
}
