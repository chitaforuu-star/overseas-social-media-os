"use client";

import { Fragment, useState } from "react";
import { useLanguage } from "@/components/os/language-context";
import { useCampaignCenter } from "@/components/os/use-campaign-center";
import { useSupabaseAuth } from "@/components/os/supabase-auth-context";
import { AppSelect } from "@/components/os/ui/app-select";
import { WorkspaceState } from "@/components/os/ui/workspace-ui";
import type { CampaignRecordV2 } from "@/lib/campaign-types";
import { label } from "@/lib/workspace-navigation";

export function CampaignModule({ render }: { render: (campaign: CampaignRecordV2, owner: string) => React.ReactNode }) {
  const { pick } = useLanguage();
  const center = useCampaignCenter("list");
  const auth = useSupabaseAuth();
  const [selected, setSelected] = useState("");
  const campaign = center.campaigns.find((item) => item.id === selected) ?? center.campaigns[0];
  if (center.loading || center.error || !auth.userId) return <WorkspaceState kind={center.loading ? "loading" : center.error ? "error" : "disconnected"} detail={center.error ?? undefined} />;
  return <div className="space-y-3">
    <label className="block max-w-md">{pick(label("Campaign", "项目"))}
      <AppSelect value={campaign?.id ?? ""} onChange={(event) => setSelected(event.target.value)}>
        {!campaign && <option value="">{pick(label("No campaigns", "暂无项目"))}</option>}
        {center.campaigns.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </AppSelect>
    </label>
    {campaign ? <Fragment key={campaign.id}>{render(campaign, auth.userId)}</Fragment> : <WorkspaceState kind="empty" detail={pick(label("Create a campaign first.", "请先创建项目。"))} />}
  </div>;
}
