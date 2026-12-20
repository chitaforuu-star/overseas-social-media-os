"use client";

import { useCallback, useState } from "react";
import { AppButton } from "@/components/os/ui/app-button";
import { AppInput } from "@/components/os/ui/app-input";
import { AppSelect } from "@/components/os/ui/app-select";
import { WorkspacePanel, WorkspaceState } from "@/components/os/ui/workspace-ui";
import { useWorkspaceData } from "@/components/os/use-workspace-data";
import { useLanguage } from "@/components/os/language-context";
import { campaignCreatorStatusLabels, type CampaignCreatorRecord } from "@/lib/campaign-types";
import { addQuote, loadQuotes, quoteKinds, type Quote } from "@/lib/campaign-crm";
import { label } from "@/lib/workspace-navigation";

type Fields = Pick<CampaignCreatorRecord, "projectStatus" | "agencyName" | "contactName" | "contactEmail" | "nextStep" | "followUpDate">;
const kindLabels = {
  asking: label("Asking price", "达人报价"), offer: label("Offer", "我方出价"), counter: label("Counteroffer", "还价"),
  agreed: label("Agreed", "已议定"), note: label("Negotiation note", "议价备注"),
};

export function CampaignCreatorCrm({ owner, creator, save }: {
  owner: string; creator: CampaignCreatorRecord; save: (fields: Fields) => Promise<void>;
}) {
  const { pick } = useLanguage();
  const t = (en: string, zh: string) => pick(label(en, zh));
  const [fields, setFields] = useState<Fields>({
    agencyName: creator.agencyName, contactName: creator.contactName, contactEmail: creator.contactEmail,
    nextStep: creator.nextStep, followUpDate: creator.followUpDate, projectStatus: creator.projectStatus,
  });
  const [quote, setQuote] = useState({ kind: "asking" as Quote["kind"], amount: "", currency: creator.rateCurrency, note: "" });
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const loader = useCallback((id: string) => loadQuotes(id, creator.id), [creator.id]);
  const history = useWorkspaceData(loader, `${creator.id}:${revision}`);
  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true); setNotice("");
    try { await action(); setNotice(success); }
    catch (error) { setNotice(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };
  const field = (key: Exclude<keyof Fields, "projectStatus">, text: string, type = "text") =>
    <label className="grid gap-1">{text}<AppInput type={type} value={fields[key]} onChange={(event) => setFields({ ...fields, [key]: event.target.value })} /></label>;
  return <WorkspacePanel title={creator.creator?.creatorName || creator.creatorId}>
    <div className="workspace-panel-body space-y-4">
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(event) => {
        event.preventDefault(); void run(() => save(fields), t("Creator details saved.", "合作资料已保存。"));
      }}>
        {field("agencyName", t("Agency", "经纪机构"))}{field("contactName", t("Contact name", "联系人"))}
        {field("contactEmail", t("Contact email", "联系邮箱"), "email")}{field("nextStep", t("Next action", "下一步行动"))}
        {field("followUpDate", t("Follow-up date", "跟进日期"), "date")}
        <label className="grid gap-1">{t("Project status", "项目状态")}<AppSelect value={fields.projectStatus}
          onChange={(event) => setFields({ ...fields, projectStatus: event.target.value as Fields["projectStatus"] })}>
          {Object.entries(campaignCreatorStatusLabels).map(([value, text]) => <option key={value} value={value}>{pick(text)}</option>)}
        </AppSelect></label>
        <div><AppButton variant="primary" type="submit" disabled={busy}>{t("Save collaboration", "保存合作资料")}</AppButton></div>
      </form>
      <section className="space-y-3 border-t pt-3">
        <h3 className="font-semibold">{t("Quote & negotiation history", "报价与议价历史")}</h3>
        <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(event) => {
          event.preventDefault();
          if (!quote.amount && !quote.note.trim()) { setNotice(t("Enter an amount or a note.", "请输入金额或备注。")); return; }
          void run(async () => {
            await addQuote(owner, creator.id, { ...quote, currency: quote.currency.toUpperCase(), amount: quote.amount ? Number(quote.amount) : null });
            setQuote({ ...quote, amount: "", note: "" }); setRevision((value) => value + 1);
          }, t("Quote recorded.", "报价记录已保存。"));
        }}>
          <label>{t("Quote type", "报价类型")}<AppSelect value={quote.kind} onChange={(event) => setQuote({ ...quote, kind: event.target.value as Quote["kind"] })}>
            {quoteKinds.map((kind) => <option key={kind} value={kind}>{pick(kindLabels[kind])}</option>)}
          </AppSelect></label>
          <label>{t("Amount", "金额")}<AppInput type="number" min="0" step="0.01" value={quote.amount} onChange={(event) => setQuote({ ...quote, amount: event.target.value })} /></label>
          <label>{t("Currency", "币种")}<AppInput pattern="[A-Za-z]{3}" required value={quote.currency} onChange={(event) => setQuote({ ...quote, currency: event.target.value })} /></label>
          <label>{t("Negotiation note", "议价内容")}<AppInput value={quote.note} onChange={(event) => setQuote({ ...quote, note: event.target.value })} /></label>
          <div><AppButton type="submit" disabled={busy}>{t("Record quote", "记录报价")}</AppButton></div>
        </form>
        {history.status !== "ready" ? <WorkspaceState kind={history.status} /> : history.data.length ? <ul className="divide-y">
          {history.data.map((entry) => <li key={entry.id} className="flex flex-wrap gap-x-3 gap-y-1 py-2 text-sm">
            <strong>{pick(kindLabels[entry.kind])}</strong>{entry.amount !== null && <span>{entry.currency} {entry.amount}</span>}
            <span className="break-all">{entry.note}</span><time className="os-helper-text">{new Date(entry.created_at).toLocaleString()}</time>
          </li>)}
        </ul> : <WorkspaceState kind="empty" />}
      </section>
      {notice && <p role="status">{notice}</p>}
    </div>
  </WorkspacePanel>;
}
