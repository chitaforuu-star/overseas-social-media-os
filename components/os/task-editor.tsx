"use client";

import { useCallback, useState } from "react";
import { useLanguage } from "@/components/os/language-context";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { AppInput } from "@/components/os/ui/app-input";
import { AppSelect } from "@/components/os/ui/app-select";
import { AppButton } from "@/components/os/ui/app-button";
import { WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { taskStatuses } from "@/components/os/workspace-task-views";
import { loadCampaignsForUser, loadClientsForUser } from "@/lib/campaign-supabase";
import { getCreatorCrmRecord, loadCreatorDatabasePage } from "@/lib/creator-crm-supabase";
import { saveManualTask, type TaskInput } from "@/lib/task-store";
import type { WorkspaceTask } from "@/lib/workspace-tasks";
import { label } from "@/lib/workspace-navigation";

const empty: TaskInput = { title: "", description: "", client_id: null, campaign_id: null, creator_id: null,
  priority: "normal", status: "pending", due_date: "", assignee: null };

export function TaskEditor({ task, owner, done }: { task: WorkspaceTask | null; owner: string; done: () => void }) {
  const { pick } = useLanguage();
  const t = (en: string, zh: string) => pick(label(en, zh));
  const [input, setInput] = useState<TaskInput>(task ? {
    title: task.title, description: task.description, client_id: task.client_id, campaign_id: task.campaign_id, creator_id: task.creator_id,
    priority: task.priority, status: task.status, due_date: task.due_date, assignee: task.assignee,
  } : empty);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clients = useWorkspaceData(loadClientsForUser);
  const campaigns = useWorkspaceData(loadCampaignsForUser);
  const lookup = useCallback(async (id: string) => {
    if (!query) return [];
    return (await loadCreatorDatabasePage(id, { page: 1, pageSize: 50, search: query, platform: "",
      country: "", creatorType: "", status: "", sortKey: "creatorName", sortDirection: "asc" })).creators;
  }, [query]);
  const results = useWorkspaceData(lookup, query);
  const savedCreator = useCallback((id: string) => input.creator_id ? getCreatorCrmRecord(id, input.creator_id) : Promise.resolve(null), [input.creator_id]);
  const currentCreator = useWorkspaceData(savedCreator, input.creator_id ?? "");
  const campaign = campaigns.status === "ready" ? campaigns.data.find((item) => item.id === input.campaign_id) : undefined;
  const set = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => setInput((old) => ({ ...old, [key]: value }));
  return <WorkspacePanel title={task ? t("Edit task", "编辑任务") : t("New task", "新建任务")}>
    <form className="workspace-panel-body space-y-3" onSubmit={(event) => {
      event.preventDefault();
      if (!input.title.trim()) return;
      setBusy(true); setError("");
      void saveManualTask(owner, { ...input, client_id: campaign?.clientId ?? input.client_id }, task?.id)
        .then(done, (error: Error) => setError(error.message)).finally(() => setBusy(false));
    }}>
      <label className="block">{t("Task title", "任务标题")}<AppInput required maxLength={240} value={input.title} onChange={(event) => set("title", event.target.value)} /></label>
      <label className="block">{t("Description", "任务说明")}<textarea className="os-textarea" value={input.description} onChange={(event) => set("description", event.target.value)} /></label>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <label>{t("Due date", "截止日期")}<AppInput type="date" value={input.due_date} onChange={(event) => set("due_date", event.target.value)} /></label>
        <label>{t("Priority", "优先级")}<AppSelect value={input.priority} onChange={(event) => set("priority", event.target.value as TaskInput["priority"])}>
          <option value="normal">{t("Normal", "普通")}</option><option value="high">{t("High", "高")}</option><option value="urgent">{t("Urgent", "紧急")}</option>
        </AppSelect></label>
        <label>{t("Status", "状态")}<AppSelect value={input.status} onChange={(event) => set("status", event.target.value as TaskInput["status"])}>
          {Object.entries(taskStatuses).map(([value, title]) => <option key={value} value={value}>{pick(title)}</option>)}
        </AppSelect></label>
        <label>{t("Campaign", "项目")}<AppSelect disabled={campaigns.status !== "ready"} value={input.campaign_id ?? ""} onChange={(event) => {
          const id = event.target.value || null;
          setInput((old) => ({ ...old, campaign_id: id, client_id: campaigns.status === "ready" ? campaigns.data.find((item) => item.id === id)?.clientId ?? old.client_id : old.client_id }));
        }}><option value="">{t("No campaign", "未关联项目")}</option>{campaigns.status === "ready" && campaigns.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</AppSelect></label>
        <label>{t("Client", "客户")}<AppSelect disabled={Boolean(campaign) || clients.status !== "ready"} value={campaign?.clientId ?? input.client_id ?? ""} onChange={(event) => set("client_id", event.target.value || null)}>
          <option value="">{t("No client", "未关联客户")}</option>{clients.status === "ready" && clients.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </AppSelect></label>
        <label>{t("Assignee label", "负责人备注")}<AppInput value={input.assignee ?? ""} onChange={(event) => set("assignee", event.target.value || null)} /></label>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="w-full max-w-sm">{t("Find creator", "搜索关联达人")}<AppInput value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <AppButton type="button" onClick={() => setQuery(search.trim())}>{t("Find", "搜索")}</AppButton>
        {input.creator_id && <AppButton type="button" variant="text" onClick={() => set("creator_id", null)}>{t("Remove creator link", "取消关联达人")}</AppButton>}
      </div>
      {input.creator_id && <p className="os-helper-text">{t("Creator", "达人")} · {currentCreator.status === "ready" ? currentCreator.data?.creatorName ?? input.creator_id : input.creator_id}</p>}
      {query && (results.status !== "ready" ? <WorkspaceState kind={results.status} /> : <AppSelect aria-label={t("Creator results", "达人搜索结果")} value={results.data.some((item) => item.id === input.creator_id) ? input.creator_id ?? "" : ""}
        onChange={(event) => set("creator_id", event.target.value || null)}><option value="">{t("Select a creator", "选择达人")}</option>
        {results.data.map((item) => <option key={item.id} value={item.id}>{item.creatorName || item.id} · {item.platform}</option>)}</AppSelect>)}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex gap-2"><AppButton variant="primary" type="submit" disabled={busy}>{t("Save task", "保存任务")}</AppButton>
        <AppButton type="button" variant="text" disabled={busy} onClick={done}>{t("Close", "关闭")}</AppButton></div>
    </form>
  </WorkspacePanel>;
}
