"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, PencilLine, Plus, Trash2 } from "lucide-react";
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
import type { ClientInput } from "@/lib/campaign-types";
import { CampaignStorageNotice } from "@/components/os/campaign-storage-notice";

const emptyClient: ClientInput = { name: "", companyName: "", contactName: "", contactEmail: "", notes: "", status: "active" };

export default function CampaignClientsPage() {
  const { pick } = useLanguage();
  const center = useCampaignCenter("clients");
  const { clients, saving, saveClient, deleteClient } = center;
  const [form, setForm] = useState<ClientInput>(emptyClient);
  const [message, setMessage] = useState<string | null>(null);
  const setField = <K extends keyof ClientInput>(key: K, value: ClientInput[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const handleSave = async () => {
    setMessage(null);
    if (!form.name.trim()) { setMessage(pick(copy.campaigns.clientNameRequired)); return; }
    if (form.contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail.trim())) {
      setMessage(pick({ zh: "请输入有效的邮箱地址。", en: "Enter a valid email address." }));
      return;
    }
    try { await saveClient(form); setForm(emptyClient); } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Unable to save client."); }
  };
  return <PageShell title={pick(copy.campaigns.manageClients)} description={pick(copy.campaigns.clientDescription)} headerAction={<Link href="/campaigns"><AppButton variant="secondary" iconLeft={<ArrowLeft className="h-4 w-4" />}>{pick(copy.actions.back)}</AppButton></Link>}>
    <Breadcrumb items={[{ label: pick(copy.nav.dashboard), href: "/" }, { label: pick(copy.nav.campaigns), href: "/campaigns" }, { label: pick(copy.campaigns.manageClients) }]} />
    <CampaignStorageNotice {...center} />
    {center.remoteEnabled && <section className="grid gap-4 xl:grid-cols-[360px_1fr]">
      <AppCard className="p-5"><SectionHeader title={form.id ? pick(copy.campaigns.editClient) : pick(copy.campaigns.newClient)} description={pick(copy.campaigns.clientDescription)} /><div className="mt-4 space-y-3"><label className="block space-y-1"><span className="os-helper-text">{pick(copy.campaigns.clientName)}</span><AppInput value={form.name} onChange={(e) => setField("name", e.target.value)} /></label><label className="block space-y-1"><span className="os-helper-text">{pick(copy.campaigns.companyName)}</span><AppInput value={form.companyName} onChange={(e) => setField("companyName", e.target.value)} /></label><label className="block space-y-1"><span className="os-helper-text">{pick(copy.campaigns.contactName)}</span><AppInput value={form.contactName} onChange={(e) => setField("contactName", e.target.value)} /></label><label className="block space-y-1"><span className="os-helper-text">{pick(copy.campaigns.contactEmail)}</span><AppInput type="email" value={form.contactEmail} onChange={(e) => setField("contactEmail", e.target.value)} /></label><label className="block space-y-1"><span className="os-helper-text">{pick(copy.campaigns.clientStatus)}</span><AppSelect value={form.status} onChange={(e) => setField("status", e.target.value as ClientInput["status"])}><option value="active">{pick(copy.campaigns.active)}</option><option value="archived">{pick(copy.campaigns.archived)}</option></AppSelect></label><label className="block space-y-1"><span className="os-helper-text">{pick(copy.campaigns.fields.notes)}</span><textarea className="os-textarea" value={form.notes} onChange={(e) => setField("notes", e.target.value)} /></label>{message ? <p className="text-sm text-red-600">{message}</p> : null}<div className="flex gap-2"><AppButton variant="primary" disabled={saving} iconLeft={<Plus className="h-4 w-4" />} onClick={() => void handleSave()}>{saving ? pick(copy.campaigns.saving) : pick(copy.actions.save)}</AppButton>{form.id ? <AppButton variant="secondary" onClick={() => setForm(emptyClient)}>{pick(copy.actions.clear)}</AppButton> : null}</div></div></AppCard>
      <AppCard className="p-5"><SectionHeader title={pick(copy.campaigns.clientList)} description={pick(copy.campaigns.clientListDescription)} />{clients.length === 0 ? <p className="mt-4 text-sm text-[#6B7280]">{pick(copy.campaigns.noClients)}</p> : null}<div className="mt-4 space-y-3">{clients.map((client) => <div key={client.id} className="rounded-2xl border border-[#E5E7EB] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-[#111827]">{client.name}</p><p className="os-helper-text">{client.companyName || client.contactName || "—"}</p><p className="mt-1 break-all text-sm text-[#4B5563]">{client.contactEmail || "—"}</p></div><div className="flex gap-1"><AppButton variant="text" iconLeft={<PencilLine className="h-4 w-4" />} onClick={() => setForm({ id: client.id, name: client.name, companyName: client.companyName, contactName: client.contactName, contactEmail: client.contactEmail, notes: client.notes, status: client.status })}>{pick(copy.actions.edit)}</AppButton><AppButton variant="text" disabled={saving} iconLeft={<Trash2 className="h-4 w-4" />} onClick={() => { if (window.confirm(pick(copy.campaigns.deleteClientConfirm))) void deleteClient(client.id).then(() => { if (form.id === client.id) setForm(emptyClient); }).catch((cause) => setMessage(cause instanceof Error ? cause.message : "Unable to delete client.")); }}>{pick(copy.actions.delete)}</AppButton></div></div></div>)}</div></AppCard>
    </section>}
  </PageShell>;
}
