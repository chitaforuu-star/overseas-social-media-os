"use client";

import Link from "next/link";
import { PageShell } from "@/components/os/page-shell";
import { CampaignModule } from "@/components/os/campaign-module";
import { OutreachCenter } from "@/components/os/outreach-center";
import { useLanguage } from "@/components/os/language-context";
import { label } from "@/lib/workspace-navigation";

export function OutreachWorkspace() {
  const { pick } = useLanguage();
  return <PageShell title={label("Outreach Center", "建联中心")} description={label("Campaign drafts and communication history.", "项目邀约草稿与沟通历史。")}
    headerAction={<Link href="/outreach?legacy=1" className="os-btn os-btn-secondary">{pick(label("Existing outreach notes", "旧版跟进记录"))}</Link>}>
    <CampaignModule render={(campaign, owner) => <OutreachCenter key={owner + campaign.id} campaign={campaign} owner={owner} />} />
  </PageShell>;
}
