"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus, Trash2, Users } from "lucide-react";
import { useCampaignCenter } from "@/components/os/use-campaign-center";
import { useLanguage } from "@/components/os/language-context";
import { PageShell } from "@/components/os/page-shell";
import { Breadcrumb } from "@/components/os/ui/breadcrumb";
import { EmptyState } from "@/components/os/ui/empty-state";
import { AppButton } from "@/components/os/ui/app-button";
import { AppCard } from "@/components/os/ui/app-card";
import { SectionHeader } from "@/components/os/ui/section-header";
import { copy } from "@/lib/translations";
import { campaignStatusLabels } from "@/lib/campaign-types";
import { CampaignStorageNotice, LegacyCampaigns } from "@/components/os/campaign-storage-notice";

export default function CampaignsPage() {
  const { pick } = useLanguage();
  const center = useCampaignCenter("list");
  const { campaigns, remoteEnabled, saving, deleteCampaign } = center;
  const [actionError, setActionError] = useState("");

  return (
    <PageShell
      title={pick(copy.campaigns.title)}
      description={pick(copy.campaigns.description)}
      headerAction={remoteEnabled && (
        <div className="flex flex-wrap gap-2">
          <Link href="/campaigns/clients"><AppButton variant="secondary" iconLeft={<Users className="h-4 w-4" />}>{pick(copy.campaigns.manageClients)}</AppButton></Link>
          <Link href="/campaigns/new"><AppButton variant="primary" iconLeft={<Plus className="h-4 w-4" />}>{pick(copy.actions.newCampaign)}</AppButton></Link>
        </div>
      )}
    >
      <Breadcrumb items={[{ label: pick(copy.nav.dashboard), href: "/" }, { label: pick(copy.nav.campaigns) }]} />
      <AppCard className="p-5">
        <SectionHeader title={pick(copy.campaigns.title)} description={pick(copy.campaigns.description)} />
        <CampaignStorageNotice {...center} />
        {actionError && <p role="alert" className="mt-4 text-sm text-red-600">{actionError}</p>}
        {remoteEnabled && campaigns.length === 0 ? <div className="mt-4"><EmptyState title={pick(copy.campaigns.emptyTitle)} description={pick(copy.campaigns.emptyDescription)} action={<Link href="/campaigns/new"><AppButton variant="primary">{pick(copy.actions.newCampaign)}</AppButton></Link>} /></div> : null}
        {remoteEnabled && campaigns.length > 0 ? (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white">
            <table className="os-table min-w-[1100px]"><thead><tr>
              <th>{pick(copy.campaigns.fields.campaignName)}</th><th>{pick(copy.campaigns.fields.client)}</th><th>{pick(copy.campaigns.fields.targetMarket)}</th><th>{pick(copy.campaigns.fields.status)}</th><th>{pick(copy.campaigns.fields.startDate)}</th><th>{pick(copy.campaigns.fields.endDate)}</th><th>{pick(copy.campaigns.fields.budget)}</th><th>{pick(copy.campaigns.fields.creatorCount)}</th><th>{pick(copy.campaigns.fields.actions)}</th>
            </tr></thead><tbody>
              {campaigns.map((campaign) => <tr key={campaign.id}>
                <td><p className="font-semibold text-[#111827]">{campaign.name || "—"}</p><p className="os-helper-text">{campaign.objective || "—"}</p></td>
                <td>{campaign.clientName || "—"}</td><td>{campaign.targetMarkets.join(", ") || "—"}</td>
                <td><span className="os-mini-tag">{pick(copy.campaigns.status[campaignStatusLabels[campaign.status]])}</span></td>
                <td>{campaign.startDate || "—"}</td><td>{campaign.endDate || "—"}</td>
                <td>{campaign.budgetAmount === null ? "—" : `${campaign.budgetCurrency} ${campaign.budgetAmount.toLocaleString()}`}</td><td>{campaign.creatorCount ?? 0}</td>
                <td>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/campaigns/${campaign.id}`} className="os-btn os-btn-text">{pick(copy.actions.view)}</Link>
                    <Link href={`/campaigns/new?id=${campaign.id}`} className="os-btn os-btn-text">{pick(copy.actions.edit)}</Link>
                    <AppButton variant="text" disabled={saving} iconLeft={<Trash2 className="h-4 w-4" />} onClick={() => {
                      if (!window.confirm(pick(copy.campaigns.deleteConfirm))) return;
                      setActionError("");
                      void deleteCampaign(campaign.id).catch((cause: Error) => setActionError(cause.message));
                    }}>{pick(copy.actions.delete)}</AppButton>
                  </div>
                </td>
              </tr>)}
            </tbody></table>
          </div>
        ) : null}
      </AppCard>
      <LegacyCampaigns />
    </PageShell>
  );
}
