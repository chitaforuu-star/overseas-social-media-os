"use client";

import { CampaignRecordEditor, type RecordModule } from "@/components/os/campaign-record-editor";
import type { CampaignRecordV2 } from "@/lib/campaign-types";
import { label } from "@/lib/workspace-navigation";

const sampleModule: RecordModule = {
  table: "campaign_samples", title: label("Sample Tracking", "寄样物流"),
  columns: ["model", "quantity", "carrier", "tracking_number", "status", "delivered_on"], details: () => null,
  fields: [
    { key: "model", title: label("Product model", "产品型号"), required: true },
    { key: "color", title: label("Color", "颜色") },
    { key: "quantity", title: label("Quantity", "数量"), type: "integer", required: true, default: "1" },
    { key: "recipient", title: label("Recipient", "收件人") },
    { key: "phone", title: label("Phone", "电话") },
    { key: "address", title: label("Shipping address", "收货地址"), type: "textarea" },
    { key: "carrier", title: label("Carrier", "物流渠道") },
    { key: "tracking_number", title: label("Tracking number", "物流单号") },
    { key: "sample_cost", title: label("Actual sample cost", "实际寄样费用"), type: "number" },
    { key: "shipping_cost", title: label("Actual shipping cost", "实际物流费用"), type: "number" },
    { key: "shipped_on", title: label("Shipped on", "发货日期"), type: "date" },
    { key: "delivered_on", title: label("Delivered on", "签收日期"), type: "date" },
    { key: "status", title: label("Logistics status", "物流状态"), default: "pending", options: {
      pending: label("Pending", "待发货"), shipped: label("Shipped", "已发货"), in_transit: label("In transit", "运输中"),
      delivered: label("Delivered", "已签收"), exception: label("Exception", "异常"),
    } },
  ],
};

export function CampaignSamples({ campaign, owner, record }: { campaign: CampaignRecordV2; owner: string; record?: string | null }) {
  return <CampaignRecordEditor campaign={campaign} owner={owner} record={record}
    module={{ ...sampleModule, fields: sampleModule.fields.map((field) => field.key.endsWith("_cost") ? {
      ...field, title: label(field.title.en + " (" + campaign.budgetCurrency + ")", field.title.zh + " (" + campaign.budgetCurrency + ")"),
    } : field) }} />;
}
