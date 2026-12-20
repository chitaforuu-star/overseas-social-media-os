export type TaskStatus = "pending" | "in_progress" | "completed";
export type TaskPriority = "normal" | "high" | "urgent";
export type WorkspaceTask = {
  id: string;
  title: string;
  description: string;
  client_id: string | null;
  client_name?: string;
  campaign_id: string | null;
  campaign_name?: string;
  creator_id: string | null;
  task_type: "creator_follow_up" | "campaign_deadline" | "manual";
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string;
  source_kind: "manual" | "system";
  source_module: "tasks" | "creator_crm" | "campaigns";
  source_record_id: string;
  assignee: string | null;
  created_at: string | null;
  completed_at: string | null;
};

// The Phase 0 adapter provides read-only projections from existing modules.
// A task engine can supply the same contract with explicit task records later.
export interface WorkspaceTaskSource {
  list: (owner: string, dates: { from?: string; through: string }) => Promise<WorkspaceTask[]>;
}

export function localDateKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function dateOffset(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function taskHref(task: WorkspaceTask) {
  if (task.source_module === "creator_crm") return "/creator-crm/" + encodeURIComponent(task.source_record_id);
  if (task.source_module === "campaigns") return "/campaigns/" + encodeURIComponent(task.source_record_id);
  return "/tasks";
}

export function taskIsOverdue(task: WorkspaceTask, today: string) {
  return task.status !== "completed" && task.due_date !== "" && task.due_date < today;
}
