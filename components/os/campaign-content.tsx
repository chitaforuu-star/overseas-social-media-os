"use client";

import { useCallback } from "react";
import { CampaignRecordEditor, type RecordModule } from "@/components/os/campaign-record-editor";
import { WorkspaceState } from "@/components/os/ui/workspace-ui";
import { useLanguage } from "@/components/os/language-context";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { allWorkspaceRows, workspaceDb } from "@/lib/workspace-db";
import type { CampaignRecordV2 } from "@/lib/campaign-types";
import { label } from "@/lib/workspace-navigation";

const statuses = {
  pending: label("Pending", "待处理"), in_review: label("In review", "审核中"),
  changes_requested: label("Changes requested", "需修改"), approved: label("Approved", "已通过"),
};
const contentModule: RecordModule = {
  table: "campaign_deliverables", title: label("Content Delivery", "内容交付"),
  columns: ["title","platform","draft_due","internal_status","client_status","planned_publish_on","published_on"],
  fields: [
    { key: "title", title: label("Deliverable title", "交付物名称"), required: true },
    { key: "platform", title: label("Platform", "平台"), required: true },
    { key: "content_format", title: label("Content format", "内容形式"), required: true },
    { key: "draft_due", title: label("Draft due", "初稿截止"), type: "date" },
    { key: "video_url", title: label("Draft video URL", "视频初稿链接"), type: "url" },
    { key: "script_url", title: label("Script URL", "脚本链接"), type: "url" },
    { key: "internal_status", title: label("Internal review", "内部审核"), options: statuses, default: "pending" },
    { key: "client_status", title: label("Client review", "客户审核"), options: statuses, default: "pending" },
    { key: "review_notes", title: label("Review notes", "审核意见"), type: "textarea" },
    { key: "revision_note", title: label("Revision note", "修改说明"), type: "textarea" },
    { key: "planned_publish_on", title: label("Planned publish date", "计划发布日期"), type: "date" },
    { key: "published_on", title: label("Actual publish date", "实际发布日期"), type: "date" },
    { key: "published_url", title: label("Published URL", "正式内容链接"), type: "url" },
    { key: "tracking_checked", title: label("Tracking link checked", "追踪链接已检查"), type: "boolean" },
    { key: "discount_checked", title: label("Discount code checked", "优惠码已检查"), type: "boolean" },
  ],
};
type Revision = { id: string; internal_status: keyof typeof statuses; client_status: keyof typeof statuses;
  review_notes: string; revision_note: string; video_url: string; script_url: string; created_at: string };

function RevisionHistory({ id }: { id: string }) {
  const { pick } = useLanguage();
  const loader = useCallback((owner: string) => allWorkspaceRows<Revision>((from,to) => workspaceDb()
    .from("campaign_delivery_revisions").select("*").eq("user_id", owner).eq("deliverable_id", id)
    .order("created_at", { ascending: false }).order("id").range(from,to)), [id]);
  const history = useWorkspaceData(loader,id);
  return <section className="border-t pt-2">
    <h3 className="font-semibold">{pick(label("Review and revision history", "审核及修改记录"))}</h3>
    {history.status !== "ready" ? <WorkspaceState kind={history.status} /> : <ol className="divide-y">
      {history.data.map((row) => <li key={row.id} className="space-y-1 break-all py-2 text-sm">
        <span className="os-helper-text">{new Date(row.created_at).toLocaleString()}</span>
        <p>{pick(label("Internal", "内部"))}: {pick(statuses[row.internal_status])} · {pick(label("Client", "客户"))}: {pick(statuses[row.client_status])}</p>
        {row.review_notes && <p className="whitespace-pre-wrap">{row.review_notes}</p>}
        {row.revision_note && <p className="whitespace-pre-wrap">{row.revision_note}</p>}
        {[row.video_url,row.script_url].filter((value) => /^https?:\/\//i.test(value)).map((url,index) => <a key={index} className="block underline" href={url} target="_blank" rel="noreferrer">{url}</a>)}
      </li>)}
    </ol>}
  </section>;
}

export function CampaignContent({ campaign, owner, record }: { campaign: CampaignRecordV2; owner: string; record?: string | null }) {
  const { pick } = useLanguage();
  return <div className="space-y-2">
    <p className="os-helper-text break-all">
      {pick(label("Campaign tracking link", "项目追踪链接"))}: {campaign.trackingLink || "–"} · {pick(label("Discount code", "优惠码"))}: {campaign.discountCode || "–"}
    </p>
    <CampaignRecordEditor campaign={campaign} owner={owner} record={record}
      module={{ ...contentModule, details: (row) => <RevisionHistory id={row.id} /> }} />
  </div>;
}
