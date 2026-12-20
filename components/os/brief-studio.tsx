"use client";

import { useCallback, useState } from "react";
import { AppButton } from "@/components/os/ui/app-button";
import { AppInput } from "@/components/os/ui/app-input";
import { AppSelect } from "@/components/os/ui/app-select";
import { StatusLabel, WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { useLanguage } from "@/components/os/language-context";
import { briefFormats, briefPlatforms, briefHtml, generateBrief, type BriefFormat, type BriefLanguage } from "@/lib/brief-templates";
import { loadBriefMaterials, saveBriefMaterial, loadBriefVersions, saveBriefVersion, setBriefReview, type BriefVersion } from "@/lib/brief-store";
import type { CampaignRecordV2 } from "@/lib/campaign-types";
import { label } from "@/lib/workspace-navigation";

const reviews = {
  draft: label("Draft", "草稿"), in_review: label("In review", "待审核"),
  approved: label("Approved", "已通过"), changes_requested: label("Changes requested", "需修改"),
};

function download(title: string, extension: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: extension === "html" ? "text/html;charset=utf-8" : "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = (title.trim().replace(/[<>:"/\\|?*\u0000-\u001F]+/g, "-") || "brief") + "." + extension;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BriefStudio({ campaign, owner, initialVersionId }: { campaign: CampaignRecordV2; owner: string; initialVersionId?: string | null }) {
  const { pick } = useLanguage();
  const t = (en: string, zh: string) => pick(label(en, zh));
  const [revision, setRevision] = useState(0);
  const [active, setActive] = useState<BriefVersion | null>(null);
  const [title, setTitle] = useState(campaign.name);
  const [options, setOptions] = useState({ language: "en" as BriefLanguage, platform: "Instagram", format: "short_video" as BriefFormat, sellingPoints: "" });
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [materials, setMaterials] = useState<Partial<Record<BriefLanguage, string>>>({});
  const [materialRevision, setMaterialRevision] = useState(0);
  const materialsLoader = useCallback((id: string) => loadBriefMaterials(id, campaign.id), [campaign.id]);
  const storedMaterials = useWorkspaceData(materialsLoader, campaign.id + ":" + materialRevision);
  const material = (language: BriefLanguage) => materials[language] ?? (storedMaterials.status === "ready"
    ? storedMaterials.data.find((row) => row.language === language)?.material ?? "" : "");
  const load = useCallback((id: string) => loadBriefVersions(id, campaign.id), [campaign.id]);
  const versions = useWorkspaceData(load, `${campaign.id}:${revision}`);
  const rows = versions.status === "ready" ? versions.data : [];
  const current = rows.find((item) => item.id === active?.id) ?? active;
  const requested = rows.find((item) => item.id === initialVersionId);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setNotice("");
    try { await action(); setRevision((value) => value + 1); }
    catch (error) { setNotice(error instanceof Error ? error.message : String(error)); setRevision((value) => value + 1); }
    finally { setBusy(false); }
  };
  const open = (row: BriefVersion) => {
    setActive(row); setTitle(row.title); setBody(row.body);
    setOptions({ language: row.language, platform: row.platform, format: row.content_format, sellingPoints: "" });
  };
  const save = () => run(async () => {
    const key = active?.brief_key ?? crypto.randomUUID();
    const version = Math.max(active?.version ?? 0, ...rows.filter((item) => item.brief_key === key).map((item) => item.version)) + 1;
    const saved = await saveBriefVersion(owner, { campaign_id: campaign.id, brief_key: key, version,
      title: title.trim(), language: options.language, platform: options.platform, content_format: options.format, body });
    setActive(saved); setNotice(t("Version saved.", "版本已保存。"));
  });
  return <WorkspacePanel title={t("Brief Studio", "简报工作室")}>
    <div className="workspace-panel-body space-y-3">
      {requested && requested.id !== current?.id && <AppButton onClick={() => { open(requested); setPreview(true); }}>{t("Open linked review version", "打开关联审核版本")} · v{requested.version}</AppButton>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label>{t("Brief title", "简报标题")}<AppInput maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label>{t("Brief language", "简报语言")}<AppSelect value={options.language} onChange={(event) => setOptions({ ...options, language: event.target.value as BriefLanguage })}><option value="en">English</option><option value="zh">中文</option></AppSelect></label>
        <label>{t("Platform", "平台")}<AppSelect value={options.platform} onChange={(event) => setOptions({ ...options, platform: event.target.value })}>{briefPlatforms.map((platform) => <option key={platform}>{platform}</option>)}</AppSelect></label>
        <label>{t("Content format", "内容形式")}<AppSelect value={options.format} onChange={(event) => setOptions({ ...options, format: event.target.value as BriefFormat })}>{Object.entries(briefFormats).map(([key, value]) => <option key={key} value={key}>{pick(value)}</option>)}</AppSelect></label>
      </div>
      <label className="block">{t("Key selling points", "核心卖点")}<AppInput value={options.sellingPoints} onChange={(event) => setOptions({ ...options, sellingPoints: event.target.value })} /></label>
      <details>
        <summary className="cursor-pointer font-medium">{t("Bilingual product materials", "双语产品资料")}</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {(["en", "zh"] as const).map((language) => <div key={language} className="space-y-2">
            <label className="block">{language === "en" ? t("English product material", "英文产品资料") : t("Chinese product material", "中文产品资料")}
              <textarea aria-label={language === "en" ? t("English product material", "英文产品资料") : t("Chinese product material", "中文产品资料")}
                className="os-textarea" maxLength={50000} value={material(language)}
                onChange={(event) => setMaterials({ ...materials, [language]: event.target.value })} /></label>
            <AppButton disabled={busy || storedMaterials.status !== "ready" || materials[language] === undefined}
              onClick={() => void run(async () => {
                await saveBriefMaterial(owner, campaign.id, language, material(language).trim());
                setMaterialRevision((value) => value + 1); setNotice(t("Product material saved.", "产品资料已保存。"));
              })}>{language === "en" ? t("Save English material", "保存英文资料") : t("Save Chinese material", "保存中文资料")}</AppButton>
          </div>)}
        </div>
      </details>
      <p className="os-helper-text">{t("When the selected language has no material, the brief labels the campaign source text as untranslated.", "所选语言缺少资料时，简报会明确标记尚未翻译的项目原文。")}</p>
      <div className="flex flex-wrap gap-2">
        <AppButton disabled={storedMaterials.status === "loading"} onClick={() => {
          if (!body || window.confirm(t("Replace the current editor contents with a template?", "用模板替换当前编辑内容？"))) {
            setBody(generateBrief(campaign, { ...options, localizedMaterial: material(options.language) }));
          }
        }}>{t("Generate from campaign", "从项目生成")}</AppButton>
        <AppButton onClick={() => setPreview(!preview)}>{preview ? t("Back to editor", "返回编辑") : t("Preview", "预览")}</AppButton>
        <AppButton variant="primary" disabled={busy || !title.trim() || !body.trim() || versions.status !== "ready"} onClick={() => void save()}>{t("Save version", "保存版本")}</AppButton>
        <AppButton disabled={!body.trim()} onClick={() => download(title, "md", body)}>{t("Export Markdown", "导出 Markdown")}</AppButton>
        <AppButton disabled={!body.trim()} onClick={() => download(title, "html", briefHtml(title, body, options.language))}>{t("Export HTML", "导出 HTML")}</AppButton>
      </div>
      {preview ? <iframe title={t("Brief preview", "简报预览")} sandbox="" srcDoc={briefHtml(title, body, options.language)} className="h-96 w-full rounded border" />
        : <textarea className="os-textarea w-full min-h-72" aria-label={t("Brief editor", "简报编辑器")} maxLength={100000} value={body} onChange={(event) => setBody(event.target.value)} />}
      {current && <div className="flex flex-wrap items-center gap-2">
        <StatusLabel>v{current.version} · {pick(reviews[current.review_status])}</StatusLabel>
        {(["in_review", "approved", "changes_requested"] as const).map((status) => <AppButton key={status} variant="text" disabled={busy || current.review_status === status}
          onClick={() => void run(async () => {
            await setBriefReview(owner, current.id, status); setActive({ ...current, review_status: status });
          })}>{pick(reviews[status])}</AppButton>)}
      </div>}
      {notice && <p role="status">{notice}</p>}
      <div className="border-t pt-3"><h3 className="font-semibold">{t("Version history", "版本历史")}</h3>
        {versions.status !== "ready" ? <WorkspaceState kind={versions.status} /> : rows.length ? <ul className="divide-y">
          {rows.map((row) => <li key={row.id} className="flex flex-wrap items-center gap-2 py-2">
            <AppButton variant="text" onClick={() => open(row)}>v{row.version} · {row.title}</AppButton>
            <StatusLabel tone={row.review_status === "approved" ? "success" : row.review_status === "in_review" ? "review" : "neutral"}>{pick(reviews[row.review_status])}</StatusLabel>
            <span className="os-helper-text">{row.language.toUpperCase()} · {row.platform} · {new Date(row.created_at).toLocaleString()}</span>
          </li>)}
        </ul> : <WorkspaceState kind="empty" />}
        <AppButton variant="text" onClick={() => { setActive(null); setTitle(campaign.name); setBody(""); setNotice(""); }}>{t("New brief", "新建简报")}</AppButton>
      </div>
    </div>
  </WorkspacePanel>;
}
