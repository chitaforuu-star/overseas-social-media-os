"use client";

import { useCallback } from "react";
import { CampaignRecordEditor, type RecordModule, type RecordField } from "@/components/os/campaign-record-editor";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { useLanguage } from "@/components/os/language-context";
import { AppButton } from "@/components/os/ui/app-button";
import { WorkspaceState } from "@/components/os/ui/workspace-ui";
import type { CampaignRecordV2 } from "@/lib/campaign-types";
import { readCampaignRecords, type DeliveryRecord } from "@/lib/campaign-records";
import { actualFees, buildCreatorReports, completeTotal, confirmedFees, reportCsv, reportMetrics, volumes } from "@/lib/campaign-report";
import { label } from "@/lib/workspace-navigation";

const headings = {
  views: label("Views", "播放量"), likes: label("Likes", "点赞"), comments: label("Comments", "评论"),
  shares: label("Shares", "分享"), clicks: label("Clicks", "点击"), orders: label("Orders", "订单"),
  sales: label("Attributed sales", "归因销售额"), confirmed_creator_fee: label("Confirmed creator fee", "已确认合作费用"),
  confirmed_sample_fee: label("Confirmed sample fee", "已确认寄样费用"), confirmed_shipping_fee: label("Confirmed logistics fee", "已确认物流费用"),
  actual_creator_fee: label("Paid creator fee", "实际合作费用"), sample_cost: label("Actual sample cost", "实际寄样费用"),
  shipping_cost: label("Actual logistics cost", "实际物流费用"), confirmed: label("Confirmed total", "已确认费用合计"),
  spend: label("Actual spend", "实际支出"),
  cpv: label("CPV", "CPV"), cpm: label("CPM", "CPM"), cpa: label("CPA", "CPA"), roas: label("ROAS", "ROAS"),
};
const metrics = ["cpv","cpm","cpa","roas"] as const;
const comparison = [...volumes, ...confirmedFees, ...actualFees, "confirmed", "spend", ...metrics] as const;

function ReportSummary({ campaign, rows, names }: { campaign: CampaignRecordV2; rows: DeliveryRecord[]; names: ReadonlyMap<string,string> }) {
  const { pick, locale } = useLanguage();
  const t = (en: string, zh: string) => pick(label(en, zh));
  const load = useCallback((owner: string) => readCampaignRecords("campaign_samples",owner,campaign.id), [campaign.id]);
  const samples = useWorkspaceData(load,campaign.id);
  if (samples.status !== "ready") return <WorkspaceState kind={samples.status} detail={t("Sample costs are needed to calculate spend.", "计算实际支出需要寄样费用。")} />;
  const reports = buildCreatorReports(names,rows,samples.data);
  const value = (amount: number | null | undefined) => amount == null ? "–" : new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(amount);
  const total = (key: typeof comparison[number]) => completeTotal(reports.map((row) => row[key]));
  const spend = total("spend");
  const confirmed = total("confirmed");
  const budget = campaign.budgetAmount;
  const currency = campaign.budgetCurrency;
  const budgetUsed = spend !== null && budget !== null && budget > 0 ? 100 * spend / budget : null;
  const totals = reportMetrics(spend,total("views"),total("orders"),total("sales"));
  function download() {
    const payload = [
      [t("Campaign", "项目"), campaign.name, t("Currency","币种"), currency],
      [t("Budget","预算"), budget, t("Confirmed total","已确认费用合计"), confirmed, t("Actual spend","实际支出"), spend],
      [t("Budget used (%)","预算使用率 (%)"), budgetUsed, "CPV", totals.cpv, "CPM", totals.cpm, "CPA", totals.cpa, "ROAS", totals.roas],
      [t("Creator","达人"),t("Measured on","统计日期"),...comparison.map((key) => pick(headings[key]))],
      ...reports.map((row) => [row.name,row.date,...comparison.map((key) => row[key])]),
    ];
    const url = URL.createObjectURL(new Blob([reportCsv(payload)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "campaign-" + campaign.id + "-report.csv"; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url),1000);
  }
  return <section className="space-y-3 border-t pt-3">
    <div className="flex flex-wrap justify-between gap-2">
      <h3 className="font-semibold">{t("Campaign closeout report", "项目结案报告")} · {currency}</h3>
      <AppButton onClick={download}>{t("Export CSV report", "导出 CSV 报告")}</AppButton>
    </div>
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {[
        [t("Budget", "预算"),budget], [pick(headings.confirmed),confirmed], [pick(headings.spend),spend],
        [t("Budget used (%)", "预算使用率 (%)"),budgetUsed],
        ...metrics.map((key) => [pick(headings[key]), totals[key]] as const),
      ].map(([title, amount]) => <div key={title} className="rounded border p-2">
        <dt className="os-helper-text">{title}</dt><dd className="workspace-mono">{value(amount as number | null)}</dd>
      </div>)}
    </dl>
    <p className="os-helper-text">
      {t("Actual spend = paid creator fee + actual sample and shipping costs. CPV = spend ÷ views. CPM = spend ÷ views × 1,000. CPA = spend ÷ orders. ROAS = attributed sales ÷ spend. Budget used = spend ÷ budget.",
        "实际支出 = 实付合作费 + 实际寄样及物流费。CPV = 支出 ÷ 播放量；CPM = 支出 ÷ 播放量 × 1,000；CPA = 支出 ÷ 订单数；ROAS = 归因销售额 ÷ 支出；预算使用率 = 支出 ÷ 预算。")}
    </p>
    <p className="os-helper-text">
      {t("Enter 0 for confirmed zero. A dash marks missing input or a zero denominator. Project totals require every linked creator to have the relevant data. With no tracked shipment, sample and shipping costs contribute 0. Enter one cumulative snapshot per creator and use the same measurement date across creators.",
        "已知为零时请填 0。横线表示缺失输入或分母为零。项目汇总要求所有关联达人具备相应数据。未登记寄样时，寄样和物流费用计为 0。每位达人录入一份累计快照，对比时请使用相同统计日期。")}
    </p>
    <div className="overflow-x-auto"><table className="workspace-table">
      <thead><tr><th>{t("Creator", "达人")}</th><th>{t("Measured on","统计日期")}</th>{comparison.map((key) => <th key={key}>{pick(headings[key])}</th>)}</tr></thead>
      <tbody>{reports.map((row) => <tr key={row.id}><th scope="row" className="text-left">{row.name}</th><td>{row.date || "–"}</td>
        {comparison.map((key) => <td className="workspace-mono" key={key}>{value(row[key])}</td>)}</tr>)}</tbody>
    </table></div>
  </section>;
}

export function CampaignPerformance({ campaign, owner }: { campaign: CampaignRecordV2; owner: string }) {
  const currencyLabel = (title: ReturnType<typeof label>) => label(
    `${title.en} (${campaign.budgetCurrency})`, `${title.zh} (${campaign.budgetCurrency})`,
  );
  const fields: RecordField[] = [
    { key: "measured_on", title: label("Measured on","统计日期"), type: "date" },
    ...volumes.map((key): RecordField => ({ key, title: key === "sales" ? currencyLabel(headings[key]) : headings[key], type: key === "sales" ? "number" : "integer" })),
    ...[...confirmedFees, "actual_creator_fee" as const].map((key): RecordField => ({ key, title: currencyLabel(headings[key]), type: "number" })),
    { key: "notes", title: label("Measurement notes", "统计备注"), type: "textarea" },
  ];
  const performanceModule: RecordModule = {
    table: "campaign_performance", title: label("Performance & Reports", "绩效与报表"),
    fields, columns: ["measured_on","views","orders","sales","actual_creator_fee"],
    summary: (rows, names) => <ReportSummary campaign={campaign} rows={rows} names={names} />,
  };
  return <CampaignRecordEditor campaign={campaign} owner={owner} module={performanceModule} />;
}
