"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useLanguage } from "@/components/os/language-context";
import { AppButton } from "@/components/os/ui/app-button";
import { useOS } from "@/components/os/os-context";
import { copy } from "@/lib/translations";

export function CampaignStorageNotice({ loading, error, needsLogin, remoteEnabled, retry }: {
  loading: boolean;
  error?: string;
  needsLogin: boolean;
  remoteEnabled: boolean;
  retry: () => void;
}) {
  const { pick } = useLanguage();
  const labels = copy.campaigns;
  if (remoteEnabled) return null;
  if (loading) return <p role="status" className="text-sm">{pick(labels.loading)}</p>;
  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 text-sm">
      <p role={error ? "alert" : "status"}>{pick(needsLogin ? labels.cloudLogin : labels.cloudUnavailable)}</p>
      {error && <p className="mt-1 break-words text-[#6B7280]">{error}</p>}
      {error && <AppButton variant="text" onClick={retry}>{pick(labels.retry)}</AppButton>}
      {needsLogin && <Link className="underline" href="/auth?next=/campaigns">{pick(labels.signIn)}</Link>}
    </div>
  );
}

const subscribeToHydration = () => () => {};

export function LegacyCampaigns() {
  const { state } = useOS();
  const { pick } = useLanguage();
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  if (!hydrated || !state.campaigns.length) return null;
  return (
    <details className="rounded-xl border border-[#E5E7EB] bg-white p-4 text-sm">
      <summary className="cursor-pointer font-medium">{pick(copy.campaigns.legacyTitle)}</summary>
      <p className="mt-2">{pick(copy.campaigns.legacyNotice)}</p>
      {state.campaigns.map((campaign) => (
        <div key={campaign.id} className="mt-3 break-words border-t border-[#E5E7EB] pt-2">
          <p className="font-medium">{campaign.campaignName || "—"}</p>
          <p>{[campaign.targetMarket, campaign.creatorName, campaign.platform, campaign.status, campaign.budget].filter(Boolean).join(" · ")}</p>
          <p>{[campaign.startDate, campaign.endDate, campaign.trackingLink, campaign.discountCode].filter(Boolean).join(" · ")}</p>
          <p className="whitespace-pre-wrap">{[campaign.objective, campaign.notes].filter(Boolean).join("\n")}</p>
        </div>
      ))}
    </details>
  );
}
