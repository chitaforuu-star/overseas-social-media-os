"use client";

import { useCallback, useState } from "react";
import { CampaignQualificationSettings } from "@/components/os/campaign-qualification-settings";
import { AppButton } from "@/components/os/ui/app-button";
import { AppInput } from "@/components/os/ui/app-input";
import { AppSelect } from "@/components/os/ui/app-select";
import { StatusLabel, WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { useLanguage } from "@/components/os/language-context";
import type { CreatorDatabasePageQuery } from "@/lib/creator-crm-supabase";
import { databaseTypeOptions, databaseTopicOptions, databaseFormatOptions } from "@/lib/creator-database-display";
import { normalizeCreatorCountry } from "@/lib/creator-classification";
import { listMatchPresets, loadMatchCandidates, rankCreators, saveMatchPreset } from "@/lib/match-presets";
import { addCampaignCandidates } from "@/lib/campaign-crm";
import { label } from "@/lib/workspace-navigation";
import { copy } from "@/lib/translations";
import { creatorFollowerPresets, parseFollowerBound } from "@/lib/creator-follower-filters";

const defaults: CreatorDatabasePageQuery = {
  page: 1, pageSize: 50, search: "", platform: "", country: "", creatorType: "", status: "", topic: "", format: "", minFollowers: null, maxFollowers: null,
  sortKey: "creatorName", sortDirection: "asc",
};
const platforms = ["Instagram", "TikTok", "YouTube", "Facebook", "Pinterest", "Lemon8"];
const signals = { platform: label("Platform", "平台"), market: label("Market", "市场"), type: label("Creator type", "达人类型"), followers: label("Followers", "粉丝数") };

export function CampaignMatching({ owner, campaignId, markets, linked, reload }: {
  owner: string; campaignId: string; markets: string[]; linked: string[]; reload: () => void;
}) {
  const { pick } = useLanguage();
  const t = (en: string, zh: string) => pick(label(en, zh));
  const [draft, setDraft] = useState(defaults);
  const [query, setQuery] = useState(defaults);
  const [preferred, setPreferred] = useState({ platform: "", type: "", minimum: 0, platformWeight: 25, marketWeight: markets.length ? 35 : 0, typeWeight: 25, followerWeight: 15 });
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [presetName, setPresetName] = useState("");
  const [followerPreset, setFollowerPreset] = useState("");
  const [minFollowersInput, setMinFollowersInput] = useState("");
  const [maxFollowersInput, setMaxFollowersInput] = useState("");
  const [presetRevision, setPresetRevision] = useState(0);
  const loadPresets = useCallback((userId: string) => listMatchPresets(userId, campaignId), [campaignId]);
  const presets = useWorkspaceData(loadPresets, campaignId + ":" + presetRevision);
  const loader = useCallback(() => rankCreators(campaignId, markets, query, preferred), [campaignId, markets, query, preferred]);
  const results = useWorkspaceData(loader, JSON.stringify([query, preferred]));
  const data = results.status === "ready" ? results.data : undefined;
  const existing = new Set(linked);
  const candidates = Object.entries(selected).filter(([id]) => !existing.has(id));
  const filter = (key: keyof CreatorDatabasePageQuery, value: string) => setDraft((state) => ({ ...state, [key]: value }));
  const select = (key: "platform" | "creatorType" | "status" | "topic" | "format", name: string, options: { value: string; name: string }[]) =>
    <label className="grid gap-1 text-sm">{name}<AppSelect value={draft[key]} onChange={(event) => filter(key, event.target.value)}>
      <option value="">{t("All", "全部")}</option>{options.map(({ value, name }) => <option key={value} value={value}>{name}</option>)}
    </AppSelect></label>;
  const rows = data?.rows ?? [];

  async function presetAction(action: () => Promise<void>) {
    setPending(true);
    setFeedback("");
    try { await action(); }
    catch (error) { setFeedback(error instanceof Error ? error.message : String(error)); }
    finally { setPending(false); }
  }

  async function addSelected() {
    setPending(true);
    setFeedback("");
    try {
      await addCampaignCandidates(owner, campaignId, candidates.map(([id]) => id));
      setSelected({});
      setFeedback(t("Candidates added to the campaign.", "候选达人已加入项目。"));
      reload();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : String(error));
    } finally { setPending(false); }
  }

  return <WorkspacePanel title={t("Creator Matching", "达人匹配")}>
    <div className="workspace-panel-body space-y-3">
      <CampaignQualificationSettings key={owner + ":" + campaignId} owner={owner} campaignId={campaignId} markets={markets} />
      <div className="grid gap-2 sm:grid-cols-3">
        <label>{t("Preset name", "方案名称")}<AppInput maxLength={120} value={presetName} onChange={(event) => setPresetName(event.target.value)} /></label>
        <AppButton className="self-end" disabled={pending || !presetName.trim()} onClick={() => void presetAction(async () => {
          const name = presetName.trim();
          if (presets.status === "ready" && presets.data.some((item) => item.name === name) && !window.confirm(t("Replace this saved matching preset?", "更新同名匹配方案？"))) return;
          await saveMatchPreset(campaignId, name, { ...draft, country: normalizeCreatorCountry(draft.country), minFollowers: parseFollowerBound(minFollowersInput), maxFollowers: parseFollowerBound(maxFollowersInput), page: 1 }, preferred, Object.keys(selected));
          setPresetRevision((revision) => revision + 1);
          setFeedback(t("Matching preset saved.", "匹配方案已保存。"));
        })}>{t("Save matching preset", "保存匹配方案")}</AppButton>
        <label>{t("Load saved preset", "载入已保存方案")}<AppSelect value="" disabled={pending || presets.status !== "ready"}
          onChange={(event) => {
            const preset = presets.status === "ready" ? presets.data.find((item) => item.id === event.target.value) : undefined;
            if (!preset) return;
            void presetAction(async () => {
              const saved = await loadMatchCandidates(owner, preset.id);
              setDraft({ ...defaults, ...preset.filters, page: 1 }); setQuery({ ...defaults, ...preset.filters, page: 1 });
              setFollowerPreset("");
              setMinFollowersInput(preset.filters.minFollowers == null ? "" : String(preset.filters.minFollowers));
              setMaxFollowersInput(preset.filters.maxFollowers == null ? "" : String(preset.filters.maxFollowers));
              setPreferred(preset.weights); setPresetName(preset.name); setSelected(saved);
            });
          }}><option value="">{t("Select a preset", "选择方案")}</option>
          {presets.status === "ready" && presets.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</AppSelect></label>
      </div>
      <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(event) => { event.preventDefault(); setQuery({ ...draft, country: normalizeCreatorCountry(draft.country), minFollowers: parseFollowerBound(minFollowersInput), maxFollowers: parseFollowerBound(maxFollowersInput), page: 1 }); }}>
        <label className="grid gap-1 text-sm">{t("Search creators", "搜索达人")}<AppInput value={draft.search} onChange={(event) => filter("search", event.target.value)} /></label>
        <label className="grid gap-1 text-sm">{t("Country / Market", "国家 / 市场")}<AppInput list="campaign-market-options" value={draft.country} onChange={(event) => filter("country", event.target.value)} />
          <datalist id="campaign-market-options">{markets.map((market) => <option key={market} value={market} />)}</datalist></label>
        {select("platform", t("Platform", "平台"), platforms.map((value) => ({ value, name: value })))}
        {select("creatorType", t("Creator type", "达人类型"), databaseTypeOptions.map((item) => ({ value: item.value, name: pick(item.label) })))}
        {select("status", t("Global status", "全局状态"), Object.entries(copy.status).map(([value, text]) => ({ value, name: pick(text) })))}
        {select("topic", t("Topic", "主题"), databaseTopicOptions.map((item) => ({ value: item.value, name: pick(item.label) })))}
        {select("format", t("Format", "形式"), databaseFormatOptions.map((item) => ({ value: item.value, name: pick(item.label) })))}
        <label className="grid gap-1 text-sm">{t("Follower range", "粉丝数区间")}<AppSelect value={followerPreset} onChange={(event) => {
          const value = event.target.value;
          const preset = creatorFollowerPresets.find((item) => item.value === value);
          setFollowerPreset(value);
          setMinFollowersInput(preset?.minFollowers == null ? "" : String(preset.minFollowers));
          setMaxFollowersInput(preset?.maxFollowers == null ? "" : String(preset.maxFollowers));
        }}><option value="">{t("Custom / Any", "自定义 / 不限")}</option>{creatorFollowerPresets.map((item) => <option key={item.value} value={item.value}>{pick(item.label)}</option>)}</AppSelect></label>
        <label className="grid gap-1 text-sm">{t("Minimum followers", "最低粉丝数")}<AppInput type="number" min={0} value={minFollowersInput} onChange={(event) => { setFollowerPreset(""); setMinFollowersInput(event.target.value); }} /></label>
        <label className="grid gap-1 text-sm">{t("Maximum followers", "最高粉丝数")}<AppInput type="number" min={0} value={maxFollowersInput} onChange={(event) => { setFollowerPreset(""); setMaxFollowersInput(event.target.value); }} /></label>
        <AppButton className="self-end" type="submit" variant="primary">{t("Apply filters", "应用筛选")}</AppButton>
      </form>
      <details>
        <summary className="cursor-pointer font-medium">{t("Matching score settings", "匹配评分设置")}</summary>
        <p className="os-helper-text mt-2">{t("Matching scores order all eligible creators before pagination.", "全部符合筛选的达人先按评分排序，再分页。")}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label>{t("Preferred platform", "偏好平台")}<AppSelect value={preferred.platform} onChange={(event) => setPreferred({ ...preferred, platform: event.target.value })}>
            <option value="">{t("None", "无")}</option>{platforms.map((value) => <option key={value}>{value}</option>)}
          </AppSelect></label>
          <label>{t("Preferred type", "偏好类型")}<AppSelect value={preferred.type} onChange={(event) => setPreferred({ ...preferred, type: event.target.value })}>
            <option value="">{t("None", "无")}</option>{databaseTypeOptions.map((item) => <option key={item.value} value={item.value}>{pick(item.label)}</option>)}
          </AppSelect></label>
          {([
            ["minimum", t("Minimum followers", "最低粉丝数")], ["platformWeight", t("Platform points", "平台分值")],
            ["marketWeight", t("Campaign market points", "项目市场分值")], ["typeWeight", t("Type points", "类型分值")],
            ["followerWeight", t("Follower points", "粉丝数分值")],
          ] as const).map(([key, name]) => <label key={key}>{name}<AppInput type="number" min={0} max={key === "minimum" ? undefined : 100}
            value={preferred[key]} onChange={(event) => setPreferred({ ...preferred, [key]: Math.max(0, Math.min(key === "minimum" ? Number.MAX_SAFE_INTEGER : 100, Number(event.target.value) || 0)) })} /></label>)}
        </div>
      </details>
      <div className="flex flex-wrap items-center gap-2">
        <StatusLabel>{candidates.length} {t("shortlisted", "位候选达人")}</StatusLabel>
        <AppButton type="button" disabled={!candidates.length || pending} onClick={() => void addSelected()}>{t("Add selected to campaign", "批量加入项目")}</AppButton>
        <AppButton type="button" variant="text" disabled={!candidates.length || pending} onClick={() => setSelected({})}>{t("Clear shortlist", "清空候选名单")}</AppButton>
      </div>
      {candidates.length > 0 && <p className="os-helper-text break-words">{candidates.map(([, name]) => name).join(", ")}</p>}
      {feedback && <p role="status">{feedback}</p>}
      {results.status !== "ready" ? <WorkspaceState kind={results.status} /> : !rows.length ? <WorkspaceState kind="empty" /> :
        <div className="overflow-auto"><table className="workspace-table">
          <thead><tr><th>{t("Select", "选择")}</th><th>{t("Creator", "达人")}</th><th>{t("Score and reasons", "评分与原因")}</th><th>{t("Missing data", "缺失数据")}</th></tr></thead>
          <tbody>{rows.map((creator) => <tr key={creator.id}>
            <td><input type="checkbox" aria-label={creator.name || creator.id} disabled={existing.has(creator.id) || pending}
              checked={existing.has(creator.id) || Boolean(selected[creator.id])}
              onChange={(event) => {
                const checked = event.target.checked;
                setSelected((items) => { const next = { ...items }; if (checked) next[creator.id] = creator.name || creator.id; else delete next[creator.id]; return next; });
              }} /></td>
            <td>{creator.name || creator.id} <span className="os-helper-text">{[creator.platform, creator.country].filter(Boolean).join(" / ")}</span>
              {existing.has(creator.id) && <StatusLabel>{t("Already linked", "已关联")}</StatusLabel>}</td>
            <td>{creator.maximum ? `${creator.points}/${creator.maximum}` : "·"} {creator.reasons.map((key) => pick(signals[key as keyof typeof signals])).join(", ")}</td>
            <td>{creator.missing.map((key) => pick(signals[key as keyof typeof signals])).join(", ") || "·"}</td>
          </tr>)}</tbody>
        </table></div>}
      <div className="flex flex-wrap items-center gap-2">
        <AppButton type="button" disabled={query.page === 1 || !data} onClick={() => setQuery({ ...query, page: query.page - 1 })}>{t("Previous", "上一页")}</AppButton>
        <span className="os-helper-text">{t("Page", "页码")} {query.page} / {Math.max(1, Math.ceil((data?.totalCount ?? 0) / 50))}</span>
        <AppButton type="button" disabled={!data || query.page * 50 >= data.totalCount} onClick={() => setQuery({ ...query, page: query.page + 1 })}>{t("Next", "下一页")}</AppButton>
      </div>
    </div>
  </WorkspacePanel>;
}
