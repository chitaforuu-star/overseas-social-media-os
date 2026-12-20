"use client";

import Link from "next/link";
import { PageShell } from "@/components/os/page-shell";
import { CampaignModule } from "@/components/os/campaign-module";
import { useLanguage } from "@/components/os/language-context";
import type { CampaignRecordV2 } from "@/lib/campaign-types";
import { label } from "@/lib/workspace-navigation";

export function CampaignOperationsPage({ title, description, legacy, render }: {
  title: ReturnType<typeof label>; description: ReturnType<typeof label>; legacy: string;
  render: (campaign: CampaignRecordV2, owner: string) => React.ReactNode;
}) {
  const { pick } = useLanguage();
  return <PageShell title={title} description={description} headerAction={<Link href={legacy} className="os-btn os-btn-secondary">{pick(label("Legacy records", "旧版记录"))}</Link>}>
    <CampaignModule render={render} />
  </PageShell>;
}
