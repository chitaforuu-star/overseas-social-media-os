"use client";

import { PageShell } from "@/components/os/page-shell";
import { CampaignModule } from "@/components/os/campaign-module";
import { BriefStudio } from "@/components/os/brief-studio";

export default function BriefsPage() {
  return <PageShell title={{ en: "Brief Studio", zh: "简报工作室" }} description={{ en: "Draft, review and export campaign briefs.", zh: "起草、审核和导出项目简报。" }}>
    <CampaignModule render={(campaign, owner) => <BriefStudio key={owner + campaign.id} campaign={campaign} owner={owner} />} />
  </PageShell>;
}
