"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save } from "lucide-react";
import { useCampaignCenter } from "@/components/os/use-campaign-center";
import { useLanguage } from "@/components/os/language-context";
import { PageShell } from "@/components/os/page-shell";
import { Breadcrumb } from "@/components/os/ui/breadcrumb";
import { AppButton } from "@/components/os/ui/app-button";
import { AppCard } from "@/components/os/ui/app-card";
import { AppInput } from "@/components/os/ui/app-input";
import { AppSelect } from "@/components/os/ui/app-select";
import { SectionHeader } from "@/components/os/ui/section-header";
import { copy } from "@/lib/translations";
import { campaignStatusLabels, type CampaignInput, type CampaignCenterStatus, type CampaignRecordV2 } from "@/lib/campaign-types";
import { CampaignStorageNotice } from "@/components/os/campaign-storage-notice";

function emptyCampaign(): CampaignInput {
  return {
    clientId: "",
    name: "",
    objective: "",
    status: "planned",
    budgetAmount: null,
    budgetCurrency: "USD",
    targetMarkets: [],
    productSummary: "",
    productMaterials: "",
    deliveryRequirements: "",
    startDate: "",
    endDate: "",
    trackingLink: "",
    discountCode: "",
    notes: "",
  };
}

type Props = { initialCampaignId: string | null };

export function CampaignNewClient({ initialCampaignId }: Props) {
  const { pick } = useLanguage();
  const center = useCampaignCenter("form", initialCampaignId);
  const { campaign, remoteEnabled } = center;
  const title = pick(initialCampaignId ? copy.campaigns.editTitle : copy.actions.newCampaign);
  return (
    <PageShell title={title} description={pick(copy.campaigns.description)} headerAction={
      <Link className="os-btn os-btn-secondary" href="/campaigns"><ArrowLeft className="h-4 w-4" />{pick(copy.actions.back)}</Link>
    }>
      <Breadcrumb items={[{ label: pick(copy.nav.dashboard), href: "/" }, { label: pick(copy.nav.campaigns), href: "/campaigns" }, { label: title }]} />
      <CampaignStorageNotice {...center} />
      {remoteEnabled && (initialCampaignId && !campaign
        ? <p role="status">{pick(copy.campaigns.campaignNotFound)}</p>
        : <CampaignForm key={JSON.stringify([center.clients[0]?.userId, campaign?.id])} campaign={campaign} center={center} title={title} />)}
    </PageShell>
  );
}

function CampaignForm({ campaign, center, title }: {
  campaign: CampaignRecordV2 | null;
  center: ReturnType<typeof useCampaignCenter>;
  title: string;
}) {
  const { pick } = useLanguage();
  const router = useRouter();
  const { clients, saving, saveCampaign } = center;
  const [form, setForm] = useState<CampaignInput>(() => campaign ?? emptyCampaign());
  const [markets, setMarkets] = useState(campaign?.targetMarkets.join(", ") ?? "");
  const [budget, setBudget] = useState(campaign?.budgetAmount?.toString() ?? "");
  const [message, setMessage] = useState<string | null>(null);

  const setField = <K extends keyof CampaignInput>(key: K, value: CampaignInput[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const handleSave = async () => {
    setMessage(null);
    if (!form.name.trim()) { setMessage(pick(copy.campaigns.validationName)); return; }
    if (!form.clientId) { setMessage(pick(copy.campaigns.validationClient)); return; }
    const budgetCurrency = form.budgetCurrency.trim().toUpperCase() || "USD";
    if (!Intl.supportedValuesOf("currency").includes(budgetCurrency)) {
      setMessage(pick(copy.campaigns.invalidCurrency));
      return;
    }
    if (budget && !/^\d{1,12}(\.\d{1,2})?$/.test(budget)) {
      setMessage(pick(copy.campaigns.invalidBudget));
      return;
    }
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      setMessage(pick(copy.campaigns.invalidDates));
      return;
    }
    try {
      const targetMarkets = [...new Set(markets.split(/[,，]/).map((item) => item.trim()).filter(Boolean))];
      const saved = await saveCampaign({ ...form, budgetCurrency, budgetAmount: budget ? Number(budget) : null, targetMarkets });
      router.push(`/campaigns/${saved.id}`);
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Unable to save campaign."); }
  };
  const statusOptions: CampaignCenterStatus[] = ["planned", "active", "paused", "completed"];

  return (
      <AppCard className="p-5">
        <SectionHeader title={title} description={pick(copy.campaigns.description)} />
        {message ? <p role="alert" className="mt-4 text-sm text-red-600">{message}</p> : null}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 sm:col-span-2"><span className="os-helper-text">{pick(copy.campaigns.fields.campaignName)}</span><AppInput value={form.name} onChange={(e) => setField("name", e.target.value)} /></label>
          <label className="space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.client)}</span><AppSelect aria-label={pick(copy.campaigns.fields.client)} value={form.clientId} onChange={(e) => setField("clientId", e.target.value)}><option value="">{pick(copy.campaigns.selectClient)}</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}{client.companyName ? ` · ${client.companyName}` : ""}</option>)}</AppSelect></label>
          <div className="flex items-end"><Link href="/campaigns/clients"><AppButton variant="secondary">{pick(copy.campaigns.manageClients)}</AppButton></Link></div>
          <label className="space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.objective)}</span><AppInput value={form.objective} onChange={(e) => setField("objective", e.target.value)} /></label>
          <label className="space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.targetMarket)}</span><AppInput value={markets} onChange={(e) => setMarkets(e.target.value)} placeholder="US, UK, Korea" /></label>
          <label className="space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.status)}</span><AppSelect value={form.status} onChange={(e) => setField("status", e.target.value as CampaignCenterStatus)}>{statusOptions.map((status) => <option key={status} value={status}>{pick(copy.campaigns.status[campaignStatusLabels[status]])}</option>)}</AppSelect></label>
          <label className="space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.budget)}</span><AppInput inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} /></label>
          <label className="space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.currency)}</span><AppInput maxLength={3} value={form.budgetCurrency} onChange={(e) => setField("budgetCurrency", e.target.value.toUpperCase())} /></label>
          <label className="space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.startDate)}</span><AppInput type="date" value={form.startDate} onChange={(e) => setField("startDate", e.target.value)} /></label>
          <label className="space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.endDate)}</span><AppInput type="date" value={form.endDate} onChange={(e) => setField("endDate", e.target.value)} /></label>
          <label className="space-y-1 sm:col-span-2"><span className="os-helper-text">{pick(copy.campaigns.fields.productSummary)}</span><AppInput value={form.productSummary} onChange={(e) => setField("productSummary", e.target.value)} /></label>
          <label className="space-y-1 sm:col-span-2"><span className="os-helper-text">{pick(copy.campaigns.fields.productMaterials)}</span><textarea className="os-textarea" value={form.productMaterials} onChange={(e) => setField("productMaterials", e.target.value)} /></label>
          <label className="space-y-1 sm:col-span-2"><span className="os-helper-text">{pick(copy.campaigns.fields.deliveryRequirements)}</span><textarea className="os-textarea" value={form.deliveryRequirements} onChange={(e) => setField("deliveryRequirements", e.target.value)} /></label>
          <label className="space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.trackingLink)}</span><AppInput value={form.trackingLink} onChange={(e) => setField("trackingLink", e.target.value)} /></label>
          <label className="space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.discountCode)}</span><AppInput value={form.discountCode} onChange={(e) => setField("discountCode", e.target.value)} /></label>
          <label className="space-y-1 sm:col-span-2"><span className="os-helper-text">{pick(copy.campaigns.fields.notes)}</span><textarea className="os-textarea" value={form.notes} onChange={(e) => setField("notes", e.target.value)} /></label>
        </div>
        <div className="mt-6 flex flex-wrap gap-2"><AppButton variant="primary" disabled={saving} iconLeft={<Save className="h-4 w-4" />} onClick={() => void handleSave()}>{saving ? pick(copy.campaigns.saving) : pick(copy.actions.save)}</AppButton><Link href="/campaigns"><AppButton variant="secondary">{pick(copy.actions.back)}</AppButton></Link></div>
      </AppCard>
  );
}
