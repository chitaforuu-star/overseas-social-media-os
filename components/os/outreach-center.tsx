"use client";

import { useCallback, useState } from "react";
import { AppButton } from "@/components/os/ui/app-button";
import { AppInput } from "@/components/os/ui/app-input";
import { AppSelect } from "@/components/os/ui/app-select";
import { StatusLabel, WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { useLanguage } from "@/components/os/language-context";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { loadCampaignCreatorsForUser, updateCampaignCreatorForUser } from "@/lib/campaign-supabase";
import { campaignCreatorStatusLabels, type CampaignCreatorStatus, type CampaignRecordV2 } from "@/lib/campaign-types";
import { generateOutreachDraft, outreachTemplates, type OutreachTemplate } from "@/lib/outreach-templates";
import { loadOutreachHistory, loadOutreachThreads, recordOutreach, type OutreachEvent } from "@/lib/outreach-store";
import { label } from "@/lib/workspace-navigation";

const eventLabels = { draft: label("Draft", "草稿"), sent: label("Sent (manual)", "已发送（手动）"), reply: label("Reply (manual)", "回复（手动）") };

export function OutreachCenter({ campaign, owner, initialThreadId, onStatusChanged }: { campaign: CampaignRecordV2; owner: string; initialThreadId?: string | null; onStatusChanged?: () => void }) {
  const { pick } = useLanguage();
  const t = (en: string, zh: string) => pick(label(en, zh));
  const [creatorId, setCreatorId] = useState("");
  const [threadOverride, setThreadId] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [template, setTemplate] = useState<OutreachTemplate>("gifted");
  const [language, setLanguage] = useState<"en" | "zh">("en");
  const [draft, setDraft] = useState({ subject: "", body: "" });
  const [preview, setPreview] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const loadCreators = useCallback((id: string) => loadCampaignCreatorsForUser(id, campaign.id), [campaign.id]);
  const loadThreads = useCallback((id: string) => loadOutreachThreads(id, campaign.id), [campaign.id]);
  const creators = useWorkspaceData(loadCreators, campaign.id + revision);
  const threads = useWorkspaceData(loadThreads, campaign.id + revision);
  const requested = threads.status === "ready" ? threads.data.find((item) => item.id === initialThreadId) : undefined;
  const threadId = threadOverride ?? requested?.id ?? "";
  const loadEvents = useCallback((id: string) => threadId ? loadOutreachHistory(id, threadId) : Promise.resolve([]), [threadId]);
  const events = useWorkspaceData(loadEvents, threadId + revision);
  const creator = creators.status === "ready" ? creators.data.find((item) => item.id === (creatorId || requested?.campaign_creator_id)) ?? creators.data[0] : undefined;
  const threadRows = threads.status === "ready" ? threads.data.filter((item) => item.campaign_creator_id === creator?.id) : [];
  const run = async (action: () => Promise<void>) => {
    setPending(true); setNotice("");
    try { await action(); }
    catch (error) { setNotice(error instanceof Error ? error.message : String(error)); }
    finally { setPending(false); }
  };
  function generate() {
    if (!creator || (draft.body && !window.confirm(t("Replace the editor contents with a new draft?", "用新草稿替换当前编辑内容？")))) return;
    setDraft(generateOutreachDraft({ template, language, context: {
      creator: creator.creator?.creatorName || t("there", "达人"), contact: creator.contactName,
      campaign: campaign.name, client: campaign.clientName ?? "", platform: creator.creator?.platform ?? "",
      product: campaign.productSummary, markets: campaign.targetMarkets,
      deliverables: creator.deliverables || campaign.deliveryRequirements, closingDate: campaign.endDate,
    } }));
  }
  function save(event: OutreachEvent["event_type"]) {
    if (!creator) return;
    if (event !== "draft" && !window.confirm(t("Record this message as an event that already happened?", "将此消息记为已发生的沟通？"))) return;
    void run(async () => {
      const saved = await recordOutreach(campaign.id, creator.id, threadId || null, event, draft);
      setThreadId(saved); setRevision((value) => value + 1); setNotice(t("Message recorded.", "沟通记录已保存。"));
    });
  }
  return <WorkspacePanel title={t("Outreach Center", "建联中心")}>
    <div className="workspace-panel-body space-y-3">
      <p className="os-helper-text">{t("Prepare, copy and manually log emails here. Sending takes place in your own email client.", "在这里准备、复制并手动记录邮件，实际发送在你的邮件客户端完成。")}</p>
      {creators.status !== "ready" ? <WorkspaceState kind={creators.status} /> : !creator ? <WorkspaceState kind="empty" detail={t("Add a creator to the campaign first.", "请先关联项目达人。")} /> : <>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label>{t("Campaign creator", "项目达人")}<AppSelect disabled={pending} value={creator.id} onChange={(event) => {
            if (draft.body && !window.confirm(t("Clear the editor before switching creators?", "切换达人并清空编辑区？"))) return;
            setCreatorId(event.target.value); setThreadId(""); setDraft({ subject: "", body: "" });
          }}>{creators.data.map((item) => <option key={item.id} value={item.id}>{item.creator?.creatorName || item.creatorId}</option>)}</AppSelect></label>
          <label>{t("Email thread", "沟通线程")}<AppSelect disabled={pending || threads.status !== "ready"} value={threadId} onChange={(event) => {
            if (draft.body && !window.confirm(t("Clear the editor before switching threads?", "切换线程并清空编辑区？"))) return;
            setThreadId(event.target.value);
            setDraft({ subject: threadRows.find((item) => item.id === event.target.value)?.subject ?? "", body: "" });
          }}><option value="">{t("New thread", "新线程")}</option>{threadRows.map((item) => <option key={item.id} value={item.id}>{item.subject}</option>)}</AppSelect></label>
          <label>{t("Email template", "邮件模板")}<AppSelect value={template} onChange={(event) => setTemplate(event.target.value as OutreachTemplate)}>
            {Object.entries(outreachTemplates).map(([key, name]) => <option key={key} value={key}>{pick(name)}</option>)}
          </AppSelect></label>
          <label>{t("Email language", "邮件语言")}<AppSelect value={language} onChange={(event) => setLanguage(event.target.value as "en" | "zh")}><option value="en">English</option><option value="zh">中文</option></AppSelect></label>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="w-full max-w-xs">{t("Project status", "项目状态")}<AppSelect value={creator.projectStatus} disabled={pending} onChange={(event) => {
            const status = event.target.value as CampaignCreatorStatus;
            void run(async () => {
              await updateCampaignCreatorForUser(owner, creator.id, { projectStatus: status });
              setRevision((value) => value + 1); onStatusChanged?.();
            });
          }}>{Object.entries(campaignCreatorStatusLabels).map(([key, text]) => <option key={key} value={key}>{pick(text)}</option>)}</AppSelect></label>
          <AppButton onClick={generate} disabled={pending}>{t("Generate email", "生成邮件")}</AppButton>
          <AppButton onClick={() => setPreview(!preview)}>{preview ? t("Edit email", "编辑邮件") : t("Preview email", "预览邮件")}</AppButton>
          <AppButton disabled={!draft.body} onClick={() => void run(async () => {
            await navigator.clipboard.writeText(draft.subject + "\n\n" + draft.body); setNotice(t("Email copied.", "邮件已复制。"));
          })}>{t("Copy email", "复制邮件")}</AppButton>
        </div>
        {creator.contactEmail && <p>{t("Project contact", "项目联系人")} · {creator.contactEmail}</p>}
        {preview ? <article className="rounded border p-3"><h3 className="font-semibold break-words">{draft.subject}</h3><p className="mt-2 whitespace-pre-wrap break-words">{draft.body}</p></article> : <>
          <label className="block">{t("Subject", "主题")}<AppInput maxLength={240} value={draft.subject} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} /></label>
          <label className="block">{t("Email body", "邮件正文")}<textarea className="os-textarea min-h-56" maxLength={40000} value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} /></label>
        </>}
        <div className="flex flex-wrap gap-2">
          {([["draft", t("Save draft", "保存草稿")], ["sent", t("Log as sent", "记录已发送")], ["reply", t("Log reply", "记录回复")]] as const).map(([event, title]) =>
            <AppButton key={event} variant={event === "draft" ? "primary" : "secondary"} disabled={pending || !draft.subject.trim() || !draft.body.trim()} onClick={() => save(event)}>{title}</AppButton>)}
        </div>
        {threads.status === "error" && <WorkspaceState kind="error" detail={t("Threads could not be loaded.", "无法读取沟通线程。")} />}
        {threadId && <section className="border-t pt-3"><h3 className="font-semibold">{t("Communication history", "沟通历史")}</h3>
          {events.status !== "ready" ? <WorkspaceState kind={events.status} /> : <ul className="divide-y">{events.data.map((item) => <li key={item.id} className="py-2">
            <details><summary className="cursor-pointer break-words"><StatusLabel>{pick(eventLabels[item.event_type])}</StatusLabel> {item.subject} <time className="os-helper-text">{new Date(item.created_at).toLocaleString()}</time></summary>
              <p className="my-2 whitespace-pre-wrap break-words">{item.body}</p>
              <AppButton variant="text" onClick={() => { setDraft({ subject: item.subject, body: item.body }); setPreview(false); }}>{t("Load in editor", "载入编辑器")}</AppButton>
            </details>
          </li>)}</ul>}
        </section>}
      </>}
      {notice && <p role="status">{notice}</p>}
    </div>
  </WorkspacePanel>;
}
