"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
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
import { campaignStatusLabels, type CampaignCreatorStatus } from "@/lib/campaign-types";
import { loadCreatorDatabasePage } from "@/lib/creator-crm-supabase";
import type { CreatorDatabaseRecord } from "@/lib/creator-database-display";
import { CampaignStorageNotice } from "@/components/os/campaign-storage-notice";

const creatorStatuses: CampaignCreatorStatus[] = ["identified", "contacted", "negotiating", "contracted", "in_production", "awaiting_content", "delivered", "approved", "rejected", "completed"];

export default function CampaignDetailPage() {
  const { pick } = useLanguage();
  const auth = useSupabaseAuth();
  const params = useParams<{ id: string }>();
  const center = useCampaignCenter("detail", params.id);
  const { campaign, campaignCreators, saving, remoteEnabled, addCreator, updateCreator, removeCreator } = center;
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ key: string; creators: CreatorDatabaseRecord[]; total: number; error?: string }>();
  const [actionError, setActionError] = useState<string | null>(null);
  const queryKey = JSON.stringify([auth.userId, search.trim(), page]);
  const current = result?.key === queryKey ? result : undefined;
  const candidates = current?.creators.filter((item) => !campaignCreators.some((link) => link.creatorId === item.id)) ?? [];

  useEffect(() => {
    const owner = auth.userId;
    if (!remoteEnabled || !owner || !search.trim()) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void loadCreatorDatabasePage(owner, { page, pageSize: 50, search, platform: "", country: "", creatorType: "", status: "", sortKey: "creatorName", sortDirection: "asc" })
        .then(({ creators, totalCount }) => { if (active) setResult({ key: queryKey, creators, total: totalCount }); })
        .catch((cause: Error) => { if (active) setResult({ key: queryKey, creators: [], total: 0, error: cause.message }); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [auth.userId, remoteEnabled, search, page, queryKey]);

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
    [copy.campaigns.fields.campaignName, campaign.name],
    [copy.campaigns.fields.client, campaign.clientName],
    [copy.campaigns.fields.objective, campaign.objective],
    [copy.campaigns.fields.targetMarket, campaign.targetMarkets.join(", ")],
    [copy.campaigns.fields.status, pick(copy.campaigns.status[campaignStatusLabels[campaign.status]])],
    [copy.campaigns.fields.budget, campaign.budgetAmount === null ? "" : `${campaign.budgetCurrency} ${campaign.budgetAmount}`],
    [copy.campaigns.fields.startDate, campaign.startDate],
    [copy.campaigns.fields.endDate, campaign.endDate],
  ];
  const briefItems: Array<[BilingualText, string | undefined]> = [
    [copy.campaigns.fields.productSummary, campaign.productSummary],
    [copy.campaigns.fields.productMaterials, campaign.productMaterials],
    [copy.campaigns.fields.deliveryRequirements, campaign.deliveryRequirements],
    [copy.campaigns.fields.trackingLink, campaign.trackingLink],
    [copy.campaigns.fields.discountCode, campaign.discountCode],
    [copy.campaigns.fields.notes, campaign.notes],
  ];
  return (
    <PageShell title={campaign.name || pick(copy.campaigns.title)} description={pick(copy.campaigns.description)} headerAction={<div className="flex flex-wrap gap-2"><Link href="/campaigns"><AppButton variant="secondary" iconLeft={<ArrowLeft className="h-4 w-4" />}>{pick(copy.actions.back)}</AppButton></Link><Link href={`/campaigns/new?id=${campaign.id}`}><AppButton variant="secondary" iconLeft={<PencilLine className="h-4 w-4" />}>{pick(copy.actions.edit)}</AppButton></Link></div>}>
      <Breadcrumb items={[{ label: pick(copy.nav.dashboard), href: "/" }, { label: pick(copy.nav.campaigns), href: "/campaigns" }, { label: campaign.name || pick(copy.campaigns.title) }]} />
      {actionError ? <p className="mb-4 text-sm text-red-600">{actionError}</p> : null}
      <section className="grid gap-4 xl:grid-cols-2">
        <AppCard className="p-5"><SectionHeader title={pick(copy.campaigns.overviewTitle)} description={pick(copy.campaigns.overviewDescription)} /><div className="mt-4 grid gap-3 sm:grid-cols-2">{overviewItems.map(([label, value]) => <div key={label.en} className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-4"><p className="os-helper-text">{pick(label)}</p><p className="mt-1 text-sm text-[#111827]">{value || "—"}</p></div>)}</div></AppCard>
        <AppCard className="p-5"><SectionHeader title={pick(copy.campaigns.briefTitle)} description={pick(copy.campaigns.briefDescription)} /><div className="mt-4 space-y-3">{briefItems.map(([label, value]) => <div key={label.en} className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-4"><p className="os-helper-text">{pick(label)}</p><p className="mt-1 whitespace-pre-wrap text-sm text-[#111827]">{value || "—"}</p></div>)}</div></AppCard>
      </section>
      <AppCard className="mt-4 p-5"><SectionHeader title={pick(copy.campaigns.creatorsTitle)} description={pick(copy.campaigns.creatorsDescription)} />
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
        {campaignCreators.length === 0 ? <p className="mt-4 text-sm text-[#6B7280]">{pick(copy.campaigns.noCreators)}</p> : <div className="mt-4 overflow-x-auto"><table className="os-table min-w-[900px]"><thead><tr><th>{pick(copy.campaigns.creatorColumn)}</th><th>{pick(copy.campaigns.fields.platform)}</th><th>{pick(copy.campaigns.projectStatus)}</th><th>{pick(copy.campaigns.fields.rate)}</th><th>{pick(copy.campaigns.fields.nextStep)}</th><th>{pick(copy.campaigns.fields.actions)}</th></tr></thead><tbody>{campaignCreators.map((link) => <tr key={link.id}><td>{link.creator?.creatorName || link.creatorId}</td><td>{link.creator?.platform || "—"}</td><td><AppSelect aria-label={pick(copy.campaigns.projectStatus)} disabled={saving} value={link.projectStatus} onChange={(e) => void runAction(() => updateCreator(link.id, { projectStatus: e.target.value as CampaignCreatorStatus }))}>{creatorStatuses.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</AppSelect></td><td>{link.agreedRate || link.proposedRate || "—"}</td><td>{link.nextStep || "—"}</td><td><AppButton variant="text" disabled={saving} iconLeft={<Trash2 className="h-4 w-4" />} onClick={() => void runAction(() => removeCreator(link.id))}>{pick(copy.campaigns.unlinkCreator)}</AppButton></td></tr>)}</tbody></table></div>}
      </AppCard>
    </PageShell>
  );
}
