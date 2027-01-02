"use client";

import { useEffect, useState } from "react";
import { AppButton } from "@/components/os/ui/app-button";
import { AppInput } from "@/components/os/ui/app-input";
import { useLanguage } from "@/components/os/language-context";
import { workspaceDb, unwrap } from "@/lib/workspace-db";
import { defaultQualification, marketQuotas, parseQualification, scoreKeys, tierKeys, type QualificationConfig } from "@/lib/campaign-qualification";

type Props = { owner: string; campaignId: string; markets: string[] };
const textClass = "w-full rounded-md border border-[var(--os-border)] bg-white p-2 text-sm";
export function CampaignQualificationSettings({owner,campaignId,markets}: Props) {
  const { pick } = useLanguage();
  const t = (en:string, zh:string) => pick({en,zh});
  const [draft,setDraft] = useState(() => defaultQualification(markets));
  const [state,setState] = useState<"loading"|"ready"|"error">("loading");
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState("");
  const [savedAt,setSavedAt] = useState<string|null>(null);
  const [revision,setRevision] = useState(0);
  const [importText,setImportText] = useState("");
  const marketsKey = JSON.stringify(markets);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = unwrap(await workspaceDb().from("campaign_qualification_configs").select("config,updated_at").eq("user_id",owner).eq("campaign_id",campaignId).maybeSingle());
        if (!active) return;
        setDraft(result ? parseQualification(result.config) : defaultQualification(JSON.parse(marketsKey) as string[]));
        setSavedAt(result?.updated_at ?? null);
        setFeedback("");
        setState("ready");
      } catch (error) {
        if (!active) return;
        setFeedback(error instanceof Error ? error.message : String(error));
        setState("error");
      }
    }
    void load();
    return () => { active = false; };
  },[owner,campaignId,marketsKey,revision]);
  function update<K extends keyof QualificationConfig>(key:K,value:QualificationConfig[K]) { setDraft(old=>({...old,[key]:value})); }
  async function save() {
    setBusy(true); setFeedback("");
    try {
      const config = parseQualification(draft);
      // Optimistic concurrency: do not overwrite a config edited on another device.
      const updated_at = new Date().toISOString();
      const table = workspaceDb().from("campaign_qualification_configs");
      const result = savedAt
        ? unwrap(await table.update({config,updated_at}).eq("user_id",owner).eq("campaign_id",campaignId).eq("updated_at",savedAt).select("updated_at").maybeSingle())
        : unwrap(await table.insert({user_id:owner,campaign_id:campaignId,config,updated_at}).select("updated_at").single());
      if (!result) throw Error(t("Updated elsewhere. Reload before saving.","其他设备已更新，请重新载入。"));
      setDraft(config); setSavedAt(result.updated_at); setFeedback(t("Saved to this campaign.","已保存到当前项目。"));
    } catch(error) { setFeedback(error instanceof Error ? error.message : String(error)); }
    finally {setBusy(false);}
  }
  let quotas: ReturnType<typeof marketQuotas> = [];
  try { quotas = marketQuotas(parseQualification(draft)); } catch { /* show explicit invalid totals; do not pretend to allocate */ }
  const numeric = (title:string,key:"dailyCandidates"|"dailyOutreach"|"gradeA"|"gradeB") =>
    <label className="grid gap-1 text-sm">{title}<AppInput type="number" min={0} value={draft[key]} onChange={e=>update(key,Number(e.target.value))}/></label>;
  const optional = (title:string,key:"minFollowers"|"minViews") =>
    <label className="grid gap-1 text-sm">{title}<AppInput type="number" min={0} value={draft[key]??""} onChange={e=>update(key,e.target.value===""?null:Number(e.target.value))}/></label>;
  const lines = (title:string,key:"platforms"|"includedTopics"|"excludedTopics") =>
    <label className="grid gap-1 text-sm">{title}<textarea className={textClass} rows={3} value={draft[key].join("\n")} onChange={e=>update(key,e.target.value.split("\n"))}/></label>;
  const guidance = (title:string,key:"budgetGuidance"|"emailGuidance") =>
    <label className="grid gap-1 text-sm">{title}<textarea className={textClass} rows={3} value={draft[key]} onChange={e=>update(key,e.target.value)}/></label>;
  const scoreLabels={content:t("Content fit","内容匹配"),commerce:t("Commercial evidence","商业证据"),views:t("Views","播放表现"),audience:t("Audience market","受众市场"),quality:t("Quality","内容质量")};
  return <section className="space-y-3 rounded-xl border border-[var(--os-border)] p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">{t("Sourcing & qualification rules","开发配额与资质规则")}</h3>
      <span className="os-helper-text">{savedAt?t("Saved","已保存")+" · "+new Date(savedAt).toLocaleString():t("Not saved","未保存")}</span>
    </div>
    {state!=="ready" ? <div><p role="status">{state==="loading"?t("Loading configuration…","载入配置…"):feedback}</p>{state==="error"&&<AppButton onClick={()=>{setState("loading");setRevision(x=>x+1);}}>{t("Retry","重试")}</AppButton>}</div> :
    <fieldset disabled={busy} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">{numeric(t("Daily candidates","每日候选"),"dailyCandidates")}{numeric(t("Daily outreach","每日建联"),"dailyOutreach")}</div>
      <div className="space-y-2">
        <h4 className="font-medium">{t("Market allocation and email tone","市场配额与邮件语气")} · {draft.markets.reduce((n,m)=>n+m.weight,0)}%</h4>
        {draft.markets.map((m,i)=><div key={i} className="grid gap-2 sm:grid-cols-[1fr_90px_1.5fr_auto]">
          <label className="grid gap-1 text-sm">{t("Market","市场")}<AppInput value={m.name} onChange={e=>update("markets",draft.markets.map((v,j)=>j===i?{...v,name:e.target.value}:v))}/></label>
          <label className="grid gap-1 text-sm">{t("Weight %","权重 %")}<AppInput type="number" min={0} max={100} value={m.weight} onChange={e=>update("markets",draft.markets.map((v,j)=>j===i?{...v,weight:Number(e.target.value)}:v))}/></label>
          <label className="grid gap-1 text-sm">{t("Tone","语气")}<AppInput value={m.tone} onChange={e=>update("markets",draft.markets.map((v,j)=>j===i?{...v,tone:e.target.value}:v))}/></label>
          <div className="flex items-end gap-2"><span className="text-sm">{quotas.length?quotas[i]?.count:"—"}</span><AppButton type="button" variant="text" onClick={()=>update("markets",draft.markets.filter((_,j)=>j!==i))}>{t("Remove","移除")}</AppButton></div>
        </div>)}
        <AppButton type="button" onClick={()=>update("markets",[...draft.markets,{name:"",weight:0,tone:""}])}>{t("Add market","添加市场")}</AppButton>
      </div>
      <details open><summary className="cursor-pointer font-medium">{t("Hard filters","硬性条件")}</summary><div className="mt-2 grid gap-3 sm:grid-cols-2">
        {lines(t("Allowed platforms (one per line)","平台（每行一项）"),"platforms")}{lines(t("Included topics","纳入垂类"),"includedTopics")}{lines(t("Excluded topics","排除垂类"),"excludedTopics")}
        {optional(t("Minimum followers; blank means unset","最低粉丝量；空白为未设置"),"minFollowers")}{optional(t("Minimum average views; blank means unset","最低均播；空白为未设置"),"minViews")}
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.requireViews} onChange={e=>update("requireViews",e.target.checked)}/>{t("Require verified views","必须核验均播")}</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.commerceEvidenceRequired} onChange={e=>update("commerceEvidenceRequired",e.target.checked)}/>{t("Require verified commerce evidence","必须核验带货证据")}</label>
        {guidance(t("Budget guidance (internal)","预算口径（内部）"),"budgetGuidance")}
      </div><p className="os-helper-text">{t("Duplicate accounts, prior outreach, shared email and missing contact require separate checks. Never auto-send.","重复、已联、共享邮箱、联系方式缺失需独立清筛；不自动发信。")}</p></details>
      <details open><summary className="cursor-pointer font-medium">{t("ABC scoring","ABC 分级")} · {Object.values(draft.scoreWeights).reduce((a,b)=>a+b,0)}/100</summary><div className="mt-2 grid gap-2 sm:grid-cols-3">
      {scoreKeys.map(k=><label key={k} className="grid gap-1 text-sm">{scoreLabels[k]}<AppInput type="number" min={0} max={100} value={draft.scoreWeights[k]} onChange={e=>update("scoreWeights",{...draft.scoreWeights,[k]:Number(e.target.value)})}/></label>)}
      {numeric(t("A threshold","A 级门槛"),"gradeA")}{numeric(t("B threshold","B 级门槛"),"gradeB")}
      </div></details>
      <details><summary className="cursor-pointer font-medium">{t("Outreach writing rules","开发信写作规则")}</summary><div className="mt-2 space-y-2">
        {guidance(t("General writing rules","通用写作规则"),"emailGuidance")}
        {tierKeys.map(k=><label key={k} className="grid gap-1 text-sm">{k}<textarea className={textClass} rows={2} value={draft.tierGuidance[k]} onChange={e=>update("tierGuidance",{...draft.tierGuidance,[k]:e.target.value})}/></label>)}
      </div></details>
      <details><summary className="cursor-pointer font-medium">{t("Import / export configuration","导入 / 导出配置")}</summary>
        <textarea className={textClass} rows={5} value={importText} onChange={e=>setImportText(e.target.value)} placeholder="JSON"/>
        <div className="flex flex-wrap gap-2"><AppButton type="button" onClick={()=>{try{setDraft(parseQualification(JSON.parse(importText)));setFeedback(t("Imported to draft. Save to persist.","已载入草稿，保存后生效。"));}catch(e){setFeedback(e instanceof Error?e.message:String(e));}}}>{t("Import to draft","导入草稿")}</AppButton>
        <AppButton type="button" onClick={()=>{try{setImportText(JSON.stringify(parseQualification(draft),null,2));setFeedback(t("Configuration ready to copy.","配置已生成，可复制。"));}catch(e){setFeedback(e instanceof Error?e.message:String(e));}}}>{t("Export draft JSON","导出草稿 JSON")}</AppButton></div>
      </details>
      <div className="flex flex-wrap gap-2"><AppButton type="button" variant="primary" onClick={()=>void save()}>{t("Save project settings","保存项目规则")}</AppButton><AppButton type="button" onClick={()=>{if(window.confirm(t("Discard unsaved edits?","放弃未保存编辑？"))){setState("loading");setRevision(x=>x+1);}}}>{t("Reload saved settings","重新载入已保存规则")}</AppButton></div>
      {feedback&&<p role="status" className="text-sm">{feedback}</p>}
      <p className="os-helper-text">{t("Rules are stored per campaign. Automated matching and outreach queues are not connected to these rules yet.","规则按项目保存；自动清筛及发信队列尚未接入本规则。")}</p>
    </fieldset>}
  </section>;
}
