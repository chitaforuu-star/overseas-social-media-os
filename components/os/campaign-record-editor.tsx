"use client";

import { useCallback, useState } from "react";
import { AppButton } from "@/components/os/ui/app-button";
import { AppInput } from "@/components/os/ui/app-input";
import { AppSelect } from "@/components/os/ui/app-select";
import { WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { useLanguage } from "@/components/os/language-context";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { loadCampaignCreatorsForUser } from "@/lib/campaign-supabase";
import type { CampaignRecordV2 } from "@/lib/campaign-types";
import { readCampaignRecords, saveCampaignRecord, removeCampaignRecord, type DeliveryRecord, type DeliveryTable } from "@/lib/campaign-records";
import { label } from "@/lib/workspace-navigation";

type Text = ReturnType<typeof label>;
export type RecordField = {
  key: string; title: Text; type?: "date" | "url" | "number" | "integer" | "textarea" | "boolean";
  options?: Record<string, Text>; required?: boolean; default?: string;
};
export type RecordModule = {
  table: DeliveryTable; title: Text; fields: RecordField[]; columns: string[];
  details?: (row: DeliveryRecord) => React.ReactNode;
  summary?: (rows: DeliveryRecord[], names: ReadonlyMap<string, string>) => React.ReactNode;
};

export function CampaignRecordEditor({ campaign, owner, module, record }: {
  campaign: CampaignRecordV2; owner: string; module: RecordModule; record?: string | null;
}) {
  const { pick } = useLanguage();
  const t = (en: string, zh: string) => pick(label(en, zh));
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [openDetail, setOpenDetail] = useState<string | null>(record ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const read = useCallback((id: string) => readCampaignRecords(module.table, id, campaign.id), [module.table, campaign.id]);
  const readCreators = useCallback((id: string) => loadCampaignCreatorsForUser(id, campaign.id), [campaign.id]);
  const list = useWorkspaceData(read, campaign.id + ":" + revision);
  const creators = useWorkspaceData(readCreators, campaign.id);
  const names = new Map(creators.status === "ready" ? creators.data.map((creator) => [creator.id, creator.creator?.creatorName || creator.creatorId]) : []);
  const rows = list.status === "ready" ? list.data : [];
  const initialize = (row?: DeliveryRecord) => {
    setSelected(row?.id ?? null); setError("");
    setForm({ campaign_creator_id: row?.campaign_creator_id ?? "",
      ...Object.fromEntries(module.fields.map((field) => [field.key, row ? String(row[field.key] ?? "") : field.default ?? ""])) });
  };
  const change = (key: string, value: string) => setForm((old) => old ? { ...old, [key]: value } : old);
  async function run(action: () => Promise<void>) {
    setBusy(true); setError("");
    try { await action(); setRevision((value) => value + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  }
  const display = (row: DeliveryRecord, key: string) => {
    const value = row[key];
    const options = module.fields.find((field) => field.key === key)?.options;
    const option = typeof value === "string" ? options?.[value] : undefined;
    return typeof value === "boolean" ? (value ? t("Checked", "已确认") : t("Pending", "待确认")) :
      option ? pick(option) : value === null || value === undefined || value === "" ? "–" : String(value);
  };
  return <WorkspacePanel title={pick(module.title)} action={<AppButton variant="primary" disabled={busy || !names.size} onClick={() => initialize()}>{t("New record", "新增记录")}</AppButton>}>
    <div className="workspace-panel-body space-y-3">
      {!names.size && creators.status === "ready" && <p className="os-helper-text">{t("Link a creator to this campaign first.", "请先在项目中关联达人。")}</p>}
      {creators.status !== "ready" && <WorkspaceState kind={creators.status} />}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {form && <form className="grid gap-3 rounded border p-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const values: Record<string, string | number | boolean | null> = { campaign_creator_id: form.campaign_creator_id };
          for (const field of module.fields) {
            const value = form[field.key].trim();
            if (field.type === "url" && value && !/^https?:\/\//i.test(value)) throw new Error(t("Links must start with http:// or https://.", "链接必须使用 http:// 或 https://。"));
            values[field.key] = field.type === "boolean" ? value === "true" :
              field.type === "number" || field.type === "integer" ? (value ? Number(value) : null) : field.type === "date" ? value || null : value;
          }
          const saved = await saveCampaignRecord(module.table, owner, campaign.id, values, selected ?? undefined);
          if (module.details) setOpenDetail(saved.id);
          setForm(null);
        });
      }}>
        <label>{t("Campaign creator", "项目达人")}<AppSelect required value={form.campaign_creator_id} onChange={(event) => change("campaign_creator_id", event.target.value)}>
          <option value="">{t("Select creator", "选择达人")}</option>{[...names].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</AppSelect></label>
        {module.fields.map((field) => <label key={field.key} className={field.type === "textarea" ? "sm:col-span-2" : undefined}>{pick(field.title)}
          {field.type === "boolean" ? <input className="ml-2" type="checkbox" checked={form[field.key] === "true"} onChange={(event) => change(field.key, String(event.target.checked))} />
            : field.options ? <AppSelect required={field.required} value={form[field.key]} onChange={(event) => change(field.key, event.target.value)}>
            {Object.entries(field.options).map(([value, title]) => <option key={value} value={value}>{pick(title)}</option>)}</AppSelect>
            : field.type === "textarea" ? <textarea className="os-textarea" required={field.required} value={form[field.key]} onChange={(event) => change(field.key, event.target.value)} />
            : <AppInput required={field.required} type={field.type === "integer" ? "number" : field.type ?? "text"}
              min={field.type === "number" || field.type === "integer" ? (field.key === "quantity" ? 1 : 0) : undefined}
              step={field.type === "integer" ? 1 : field.type === "number" ? "0.01" : undefined}
              value={form[field.key]} onChange={(event) => change(field.key, event.target.value)} />}
        </label>)}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <AppButton variant="primary" type="submit" disabled={busy}>{t("Save record", "保存记录")}</AppButton>
          <AppButton type="button" disabled={busy} onClick={() => setForm(null)}>{t("Cancel", "取消")}</AppButton>
        </div>
      </form>}
      {list.status !== "ready" ? <WorkspaceState kind={list.status} /> : rows.length > 0 && <div className="overflow-x-auto">
        <table className="workspace-table"><thead><tr><th>{t("Creator", "达人")}</th>
          {module.columns.map((key) => <th key={key}>{pick(module.fields.find((field) => field.key === key)!.title)}</th>)}<th>{t("Actions", "操作")}</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}>
            <td>{names.get(row.campaign_creator_id) ?? row.campaign_creator_id}</td>
            {module.columns.map((key) => <td key={key}>{display(row,key)}</td>)}
            <td><div className="flex flex-wrap gap-1">
              {module.details && <AppButton variant="text" onClick={() => setOpenDetail(row.id)}>{t("Details", "详情")}</AppButton>}
              <AppButton variant="text" disabled={busy} onClick={() => initialize(row)}>{t("Edit", "编辑")}</AppButton>
              <AppButton variant="text" disabled={busy} onClick={() => {
                if (window.confirm(t("Delete this record?", "确认删除此记录？"))) void run(async () => {
                  await removeCampaignRecord(module.table, owner, campaign.id, row.id);
                  setForm(null); if (openDetail === row.id) setOpenDetail(null);
                });
              }}>{t("Delete", "删除")}</AppButton>
            </div></td>
          </tr>)}</tbody></table>
      </div>}
      {list.status === "ready" && !rows.length && <WorkspaceState kind="empty" />}
      {list.status === "ready" && module.summary?.(rows, names)}
      {module.details && rows.filter((row) => row.id === openDetail).map((row) => <div key={row.id} className="space-y-2 rounded border p-3">
        <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{module.fields.map((field) => <div key={field.key}>
          <dt className="os-helper-text">{pick(field.title)}</dt><dd className="whitespace-pre-wrap break-words">{display(row,field.key)}</dd>
        </div>)}</dl>
        {module.details?.(row)}
      </div>)}
    </div>
  </WorkspacePanel>;
}
