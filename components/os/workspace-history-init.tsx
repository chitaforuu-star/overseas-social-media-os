"use client";

import { useState } from "react";
import { AppButton } from "@/components/os/ui/app-button";
import { useLanguage } from "@/components/os/language-context";
import { unwrap, workspaceDb } from "@/lib/workspace-db";
import { label } from "@/lib/workspace-navigation";

type Preview = { count: number; created: number; changed: boolean; fingerprint: string; items: { kind: string; title: string; detail: string; due: string }[] };

export function WorkspaceHistoryInit({ refreshed }: { refreshed: () => void }) {
  const { pick } = useLanguage();
  const t = (en: string, zh: string) => pick(label(en, zh));
  const [preview, setPreview] = useState<Preview>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(expected?: string) {
    setBusy(true);
    setNotice("");
    try {
      const result = unwrap(await workspaceDb().rpc("initialize_workspace_history", { p_expected_preview: expected ?? null })) as Preview;
      if (expected === undefined || result.changed) {
        setPreview(result);
        if (result.changed) setNotice(t("Source records changed. Review the new preview.", "来源记录已变化，请核对新预览。"));
      } else {
        setPreview(undefined);
        setNotice(t(`Created ${result.created} tasks.`, `已创建 ${result.created} 条任务。`));
        refreshed();
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }
  return <details className="workspace-panel workspace-panel-body">
    <summary className="cursor-pointer font-medium">{t("Initialize tasks from history", "从历史记录初始化任务")}</summary>
    <p className="os-helper-text mt-2">{t("Preview missing reminders from creator milestones, outreach and brief review. Preview does not write data.", "预览达人合作进度、建联和简报审核中缺少的待办。预览不会写入数据。")}</p>
    <div className="mt-2 flex flex-wrap gap-2">
      <AppButton disabled={busy} onClick={() => void run()}>{t("Dry run", "预览初始化")}</AppButton>
      {Boolean(preview?.count) && <AppButton variant="primary" disabled={busy} onClick={() => {
        if (preview && window.confirm(t(`Create ${preview.count} missing tasks?`, `确认创建 ${preview.count} 条任务？`))) void run(preview.fingerprint);
      }}>{t("Confirm initialization", "确认初始化")}</AppButton>}
    </div>
    {preview && <div className="mt-2">
      <p>{t(`${preview.count} missing tasks (up to 50 previewed)`, `${preview.count} 条缺失待办（最多预览 50 条）`)}</p>
      <ul className="mt-1 space-y-1 text-sm">{preview.items.map((item, i) => <li key={i}>{item.due} · {item.title} · {item.detail}</li>)}</ul>
    </div>}
    {notice && <p role="status" className="mt-2">{notice}</p>}
  </details>;
}
