"use client";

import { useEffect, useState } from "react";
import { useSupabaseAuth } from "@/components/os/supabase-auth-context";
import type { CampaignCreatorRecord, CampaignInput, CampaignRecordV2, ClientInput, ClientRecord } from "@/lib/campaign-types";
import * as db from "@/lib/campaign-supabase";

type Data = {
  clients: ClientRecord[];
  campaigns: CampaignRecordV2[];
  campaign: CampaignRecordV2 | null;
  campaignCreators: CampaignCreatorRecord[];
};

const empty: Data = { clients: [], campaigns: [], campaign: null, campaignCreators: [] };

export function useCampaignCenter(view: "list" | "clients" | "form" | "detail", campaignId?: string | null) {
  const { ready, configured, userId } = useSupabaseAuth();
  const key = ready && configured && userId ? JSON.stringify([userId, view, campaignId]) : null;
  const [result, setResult] = useState<{ key: string; data: Data; error?: string }>();
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const current = result?.key === key ? result : undefined;
  const data = current?.data ?? empty;
  const loading = !ready || Boolean(key && !current);
  const error = current?.error;
  const remoteEnabled = Boolean(key && current && !error);

  useEffect(() => {
    if (!key || !userId) return;
    let active = true;
    async function load(owner: string): Promise<Data> {
      if (view === "list") return { ...empty, campaigns: await db.loadCampaignsForUser(owner) };
      const [clients, campaign] = await Promise.all([
        view === "detail" ? Promise.resolve([]) : db.loadClientsForUser(owner),
        campaignId ? db.getCampaignForUser(owner, campaignId) : Promise.resolve(null),
      ]);
      const campaignCreators = view === "detail" && campaign
        ? await db.loadCampaignCreatorsForUser(owner, campaign.id)
        : [];
      return { ...empty, clients, campaign, campaignCreators };
    }
    void load(userId).then(
      (data) => { if (active) setResult({ key, data }); },
      (cause: unknown) => {
        if (active) setResult({ key, data: empty, error: cause instanceof Error ? cause.message : "Unable to load campaign data." });
      },
    );
    return () => { active = false; };
  }, [key, userId, view, campaignId, revision]);

  function update(change: (current: Data) => Data) {
    setResult((previous) => previous?.key === key ? { ...previous, data: change(previous.data) } : previous);
  }

  async function mutate<T>(action: (owner: string) => Promise<T>) {
    if (!remoteEnabled || !userId) throw new Error("Campaign cloud storage is unavailable.");
    setSaving(true);
    try {
      return await action(userId);
    } finally {
      setSaving(false);
    }
  }

  return {
    ...data,
    loading,
    saving,
    error,
    remoteEnabled,
    needsLogin: ready && configured && !userId,
    retry: () => setRevision((value) => value + 1),
    saveCampaign: (input: CampaignInput) => mutate((owner) => db.saveCampaignForUser(owner, input)),
    saveClient: (input: ClientInput) => mutate(async (owner) => {
      const saved = await db.saveClientForUser(owner, input);
      update((data) => ({
        ...data,
        clients: [...data.clients.filter((item) => item.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)),
      }));
    }),
    deleteCampaign: (id: string) => mutate(async (owner) => {
      await db.deleteCampaignForUser(owner, id);
      update((data) => ({ ...data, campaigns: data.campaigns.filter((item) => item.id !== id) }));
    }),
    deleteClient: (id: string) => mutate(async (owner) => {
      await db.deleteClientForUser(owner, id);
      update((data) => ({ ...data, clients: data.clients.filter((item) => item.id !== id) }));
    }),
    addCreator: (creatorId: string) => mutate(async (owner) => {
      if (!campaignId) throw new Error("Save the campaign before adding creators.");
      const link = await db.addCreatorToCampaign(owner, campaignId, creatorId);
      update((data) => data.campaignCreators.some((item) => item.id === link.id)
        ? data
        : { ...data, campaignCreators: [...data.campaignCreators, link] });
    }),
    updateCreator: (linkId: string, patch: Parameters<typeof db.updateCampaignCreatorForUser>[2]) => mutate(async (owner) => {
      const link = await db.updateCampaignCreatorForUser(owner, linkId, patch);
      update((data) => ({
        ...data, campaignCreators: data.campaignCreators.map((item) => item.id === linkId ? link : item),
      }));
    }),
    removeCreator: (linkId: string) => mutate(async (owner) => {
      await db.removeCreatorFromCampaign(owner, linkId);
      update((data) => ({ ...data, campaignCreators: data.campaignCreators.filter((item) => item.id !== linkId) }));
    }),
  };
}
