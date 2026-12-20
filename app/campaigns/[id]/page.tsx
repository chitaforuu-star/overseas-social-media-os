"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, PencilLine, Plus, Trash2 } from "lucide-react";
import { useCampaignCenter } from "@/components/os/use-campaign-center";
import { useLanguage } from "@/components/os/language-context";
import { useSupabaseAuth } from "@/components/os/supabase-auth-context";
import { PageShell } from "@/components/os/page-shell";
import { Breadcrumb } from "@/components/os/ui/breadcrumb";
import { EmptyState } from "@/components/os/ui/empty-state";
import { AppButton } from "@/components/os/ui/app-button";
import { AppCard } from "@/components/os/ui/app-card";
import { AppInput } from "@/components/os/ui/app-input";
import { AppSelect } from "@/components/os/ui/app-select";
import { SectionHeader } from "@/components/os/ui/section-header";
import { copy, type BilingualText } from "@/lib/translations";
import { campaignStatusLabels, campaignCreatorStatusLabels, type CampaignCreatorStatus } from "@/lib/campaign-types";
import { loadCreatorDatabasePage } from "@/lib/creator-crm-supabase";
import type { CreatorDatabaseRecord } from "@/lib/creator-database-display";
import { CampaignStorageNotice } from "@/components/os/campaign-storage-notice";
import { StatusLabel, WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { CampaignTasks } from "@/components/os/campaign-tasks";
import { CampaignSamples } from "@/components/os/campaign-samples";
import { CampaignContent } from "@/components/os/campaign-content";
import { CampaignPerformance } from "@/components/os/campaign-performance";
import { label } from "@/lib/workspace-navigation";
import { CampaignMatching } from "@/components/os/campaign-matching";
import { CampaignCreatorCrm } from "@/components/os/campaign-creator-crm";
import { BriefStudio } from "@/components/os/brief-studio";
import { OutreachCenter } from "@/components/os/outreach-center";

const creatorStatuses = Object.keys(campaignCreatorStatusLabels) as CampaignCreatorStatus[];
const campaignTabs = {
  overview: { title: label("Overview", "概览"), href: "" },
  creators: { title: label("Creators", "达人"), href: "" },
  outreach: { title: label("Outreach", "建联"), href: "" },
  briefs: { title: label("Briefs", "简报"), href: "" },
  samples: { title: label("Samples", "寄样"), href: "" },
  content: { title: label("Content", "内容"), href: "" },
  tasks: { title: label("Tasks", "任务"), href: "" },
  reports: { title: label("Reports", "报告"), href: "" },
} as const;
type CampaignTab = keyof typeof campaignTabs;

export default function CampaignDetailPage() {
  const { pick } = useLanguage();
  const auth = useSupabaseAuth();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const center = useCampaignCenter("detail", params.id);
  const { campaign, campaignCreators, saving, remoteEnabled, addCreator, updateCreator, removeCreator } = center;
  const [search, setSearch] = useState("");
  const [tabOverride, setTab] = useState<CampaignTab | null>(null);
  const requestedTab = searchParams.get("section");
  const tab = tabOverride ?? (requestedTab && Object.hasOwn(campaignTabs, requestedTab) ? requestedTab as CampaignTab : "overview");
  const [creatorView, setCreatorView] = useState<"list" | "board" | "matching">("list");
  const [editingLink, setEditingLink] = useState<string | null>(null);
  const [date] = useState(() => new Date());
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ key: string; creators: CreatorDatabaseRecord[]; total: number; error?: string }>();
  const [actionError, setActionError] = useState<string | null>(null);
  const queryKey = JSON.stringify([auth.userId, search.trim(), page]);
  const current = result?.key === queryKey ? result : undefined;
  const candidates = current?.creators.filter((item) => !campaignCreators.some((link) => link.creatorId === item.id)) ?? [];

  useEffect(() => {
    const owner = auth.userId;
    if (tab !== "creators" || !remoteEnabled || !owner || !search.trim()) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void loadCreatorDatabasePage(owner, { page, pageSize: 50, search, platform: "", country: "", creatorType: "", status: "", sortKey: "creatorName", sortDirection: "asc" })
        .then(({ creators, totalCount }) => { if (active) setResult({ key: queryKey, creators, total: totalCount }); })
        .catch((cause: Error) => { if (active) setResult({ key: queryKey, creators: [], total: 0, error: cause.message }); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [auth.userId, remoteEnabled, search, page, queryKey, tab]);

  const runAction = async (action: () => Promise<unknown>) => { setActionError(null); try { await action(); } catch (cause) { setActionError(cause instanceof Error ? cause.message : "Action failed."); } };

  if (!remoteEnabled || !campaign) return (
    <PageShell title={pick(copy.campaigns.title)} description={pick(copy.campaigns.description)}
      headerAction={<Link href="/campaigns" className="os-btn os-btn-secondary">{pick(copy.actions.back)}</Link>}>
      <CampaignStorageNotice {...center} />
      {remoteEnabled && <EmptyState title={pick(copy.campaigns.campaignNotFound)}
        description={pick({ zh: "请返回 Campaign 列表。", en: "Return to the Campaign list." })} />}
    </PageShell>
  );

  const overviewItems: Array<[BilingualText, string | undefined]> = [
    [copy.campaigns.fields.client, campaign.clientName],
    [copy.campaigns.fields.targetMarket, campaign.targetMarkets.join(", ")],
    [copy.campaigns.fields.status, pick(copy.campaigns.status[campaignStatusLabels[campaign.status]])],
    [copy.campaigns.fields.budget, campaign.budgetAmount === null ? "" : `${campaign.budgetCurrency} ${campaign.budgetAmount}`],
    [copy.campaigns.fields.startDate, campaign.startDate],
    [copy.campaigns.fields.endDate, campaign.endDate],
  ];
  const briefItems: Array<[BilingualText, string | undefined]> = [
    [copy.campaigns.fields.objective, campaign.objective],
    [copy.campaigns.fields.productSummary, campaign.productSummary],
    [copy.campaigns.fields.productMaterials, campaign.productMaterials],
    [copy.campaigns.fields.deliveryRequirements, campaign.deliveryRequirements],
    [copy.campaigns.fields.trackingLink, campaign.trackingLink],
    [copy.campaigns.fields.discountCode, campaign.discountCode],
    [copy.campaigns.fields.notes, campaign.notes],
  ];
  const panel = campaignTabs[tab];
  const selectedLink = campaignCreators.find((link) => link.id === editingLink);
  return (
    <PageShell title={campaign.name || pick(copy.campaigns.title)} description={campaign.clientName ?? ""}
      headerAction={<div className="flex flex-wrap gap-2">
        <Link href="/campaigns" className="os-btn os-btn-secondary"><ArrowLeft size={15} />{pick(copy.actions.back)}</Link>
        <Link href={`/campaigns/new?id=${campaign.id}`} className="os-btn os-btn-primary"><PencilLine size={15} />{pick(copy.actions.edit)}</Link>
      </div>}>
      <Breadcrumb items={[{ label: pick(copy.nav.dashboard), href: "/" }, { label: pick(copy.nav.campaigns), href: "/campaigns" }, { label: campaign.name || pick(copy.campaigns.title) }]} />
      <dl className="workspace-panel grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 xl:grid-cols-6">
        {overviewItems.map(([field, value]) => <div key={field.en} className="min-w-0">
          <dt className="os-helper-text">{pick(field)}</dt>
          <dd className="mt-1 break-words font-medium">{field === copy.campaigns.fields.status
            ? <StatusLabel tone={campaign.status === "completed" ? "success" : "neutral"}>{value}</StatusLabel>
            : value || pick(label("Not set", "未设置"))}</dd>
        </div>)}
      </dl>
      <div className="workspace-tabs" role="group" aria-label={pick(label("Campaign sections", "项目模块"))}>
        {(Object.keys(campaignTabs) as CampaignTab[]).map((key) => <button key={key} className="workspace-tab" type="button"
          aria-pressed={tab === key} onClick={() => setTab(key)}>{pick(campaignTabs[key].title)}</button>)}
      </div>
      {actionError ? <p role="alert" className="text-sm text-red-700">{actionError}</p> : null}
      {tab === "overview" && <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <WorkspacePanel title={pick(copy.campaigns.briefTitle)}>
          <dl className="workspace-panel-body grid grid-cols-1 gap-4 sm:grid-cols-2">{briefItems.map(([field, value]) => <div key={field.en} className="min-w-0 border-b border-[var(--os-border)] pb-2">
            <dt className="os-helper-text">{pick(field)}</dt><dd className="mt-1 whitespace-pre-wrap break-words">{value || pick(label("Not set", "未设置"))}</dd>
          </div>)}</dl>
        </WorkspacePanel>
        <WorkspacePanel title={pick(label("Campaign Progress", "项目进度"))}>
          <div className="workspace-panel-body space-y-2">
            <p><span className="workspace-mono font-semibold">{campaignCreators.length}</span> {pick(label("linked creators", "位关联达人"))}</p>
            {creatorStatuses.map((status) => {
              const count = campaignCreators.filter((link) => link.projectStatus === status).length;
              return count > 0 && <p key={status} className="flex justify-between gap-2"><StatusLabel>{pick(campaignCreatorStatusLabels[status])}</StatusLabel><span className="workspace-mono">{count}</span></p>;
            })}
            <p className="os-helper-text">{pick(label("Progress is shown by creator status.", "进度按项目达人状态展示。"))}</p>
          </div>
        </WorkspacePanel>
      </div>}
      {tab === "tasks" && <CampaignTasks campaign={campaign} date={date} />}
      {tab === "samples" && auth.userId && <CampaignSamples key={auth.userId + campaign.id} campaign={campaign} owner={auth.userId} record={searchParams.get("record")} />}
      {tab === "content" && auth.userId && <CampaignContent key={auth.userId + campaign.id} campaign={campaign} owner={auth.userId} record={searchParams.get("record")} />}
      {tab === "reports" && auth.userId && <CampaignPerformance key={auth.userId + campaign.id} campaign={campaign} owner={auth.userId} />}
      {tab === "briefs" && auth.userId && <BriefStudio key={auth.userId + campaign.id} campaign={campaign} owner={auth.userId} initialVersionId={searchParams.get("version")} />}
      {tab === "outreach" && auth.userId && <OutreachCenter key={auth.userId + campaign.id} campaign={campaign} owner={auth.userId} initialThreadId={searchParams.get("thread")} onStatusChanged={center.retry} />}
      {panel.href && <WorkspacePanel title={pick(panel.title)} action={<Link className="os-btn os-btn-text" href={panel.href}>
        {pick(label("Open workspace module", "打开全局模块"))}
      </Link>}>
        <WorkspaceState kind="unconfigured" detail={pick(label("Campaign-linked records are not configured for this module.", "此模块尚未接入项目维度的数据。"))} />
      </WorkspacePanel>}
      {tab === "creators" && <div className="space-y-3">
        <div className="workspace-tabs">
          {(["list", "board", "matching"] as const).map((view) => <button type="button" key={view}
            className="workspace-tab" aria-pressed={creatorView === view} onClick={() => setCreatorView(view)}>
            {pick(view === "list" ? label("List", "列表") : view === "board" ? label("Status board", "合作看板") : label("Matching", "匹配"))}
          </button>)}
        </div>
        {creatorView === "matching" && auth.userId && <CampaignMatching key={auth.userId + campaign.id} owner={auth.userId}
          campaignId={campaign.id} markets={campaign.targetMarkets} linked={campaignCreators.map((link) => link.creatorId)} reload={center.retry} />}
        {creatorView === "board" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {creatorStatuses.map((status) => {
            const links = campaignCreators.filter((link) => link.projectStatus === status);
            return <WorkspacePanel key={status} title={`${pick(campaignCreatorStatusLabels[status])} (${links.length})`}>
              <div className="workspace-panel-body space-y-2">
                {links.length === 0 && <p className="os-helper-text">{pick(label("No creators", "暂无达人"))}</p>}
                {links.map((link) => <button key={link.id} type="button" className="block text-left underline"
                  onClick={() => setEditingLink(link.id)}>{link.creator?.creatorName || link.creatorId}</button>)}
              </div>
            </WorkspacePanel>;
          })}
        </div>}
        {selectedLink && auth.userId && creatorView !== "matching" && <CampaignCreatorCrm key={selectedLink.id} owner={auth.userId}
          creator={selectedLink} save={async (fields) => { await updateCreator(selectedLink.id, fields); }} />}
        {creatorView === "list" && <AppCard className="p-4"><SectionHeader title={pick(copy.campaigns.creatorsTitle)} description={pick(copy.campaigns.creatorsDescription)} />
        <div className="mt-4 space-y-3">
          <AppInput aria-label={pick(copy.campaigns.creatorSearchPlaceholder)} value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder={pick(copy.campaigns.creatorSearchPlaceholder)} />
          {search.trim() && !current && <p role="status">{pick(copy.campaigns.searchingCreators)}</p>}
          {current?.error && <p role="alert" className="text-red-600">{current.error}</p>}
          {current && !current.error && !candidates.length && <p>{pick(copy.campaigns.noCreatorMatches)}</p>}
          {candidates.map((creator) => (
            <div key={creator.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] py-2">
              <div className="min-w-0 break-words"><p className="font-semibold">{creator.creatorName || "—"}</p>
                <p className="os-helper-text">{creator.platform} · @{creator.handle?.replace(/^@/, "") || "—"}</p></div>
              <AppButton variant="text" disabled={saving} iconLeft={<Plus className="h-4 w-4" />}
                onClick={() => void runAction(() => addCreator(creator.id))}>{pick(copy.campaigns.addCreator)}</AppButton>
            </div>
          ))}
          {(page > 1 || (current?.total ?? 0) > 50) && <div className="flex gap-2">
            <AppButton disabled={page === 1} onClick={() => setPage(page - 1)}>{pick({ zh: "上一页", en: "Previous" })}</AppButton>
            <AppButton disabled={!current || page * 50 >= current.total} onClick={() => setPage(page + 1)}>{pick({ zh: "下一页", en: "Next" })}</AppButton>
          </div>}
        </div>
        {campaignCreators.length === 0 ? <p className="mt-4 text-sm text-[#6B7280]">{pick(copy.campaigns.noCreators)}</p> : <div className="mt-4 overflow-x-auto"><table className="os-table min-w-[900px]"><thead><tr><th>{pick(copy.campaigns.creatorColumn)}</th><th>{pick(copy.campaigns.fields.platform)}</th><th>{pick(copy.campaigns.projectStatus)}</th><th>{pick(copy.campaigns.fields.rate)}</th><th>{pick(copy.campaigns.fields.nextStep)}</th><th>{pick(copy.campaigns.fields.actions)}</th></tr></thead><tbody>{campaignCreators.map((link) => <tr key={link.id}><td><button type="button" className="text-left font-medium underline" onClick={() => setEditingLink(link.id)}>{link.creator?.creatorName || link.creatorId}</button></td><td>{link.creator?.platform || "—"}</td><td><AppSelect aria-label={pick(copy.campaigns.projectStatus)} disabled={saving} value={link.projectStatus} onChange={(e) => void runAction(() => updateCreator(link.id, { projectStatus: e.target.value as CampaignCreatorStatus }))}>{creatorStatuses.map((status) => <option key={status} value={status}>{pick(campaignCreatorStatusLabels[status])}</option>)}</AppSelect></td><td>{link.agreedRate || link.proposedRate || "—"}</td><td>{link.nextStep || "—"}</td><td><AppButton variant="text" disabled={saving} iconLeft={<Trash2 className="h-4 w-4" />} onClick={() => void runAction(() => removeCreator(link.id))}>{pick(copy.campaigns.unlinkCreator)}</AppButton></td></tr>)}</tbody></table></div>}
        </AppCard>}
      </div>}
    </PageShell>
  );
}
