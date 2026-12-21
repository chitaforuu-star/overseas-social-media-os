"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CreatorRecord } from "@/lib/os-types";
import {
  setCreatorArchive,
  isSupabaseReady,
  loadCreatorCrmPage,
  saveCreatorCrmRecord,
} from "@/lib/creator-crm-supabase";
import { useSupabaseAuth } from "@/components/os/supabase-auth-context";

type CreatorCrmQuery = {
  page?: number;
  pageSize?: 50 | 100;
  search?: string;
  country?: string;
  status?: string;
  archived?: boolean;
};

export function useCreatorCrmSupabase(query: CreatorCrmQuery = {}) {
  const auth = useSupabaseAuth();
  const userId = auth.session?.user?.id ?? null;
  const [creators, setCreators] = useState<CreatorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [totalCount, setTotalCount] = useState(0);
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 50;
  const search = query.search ?? "";
  const country = query.country ?? "";
  const status = query.status === "all" ? "" : (query.status ?? "");
  const archived = query.archived ?? false;

  const reload = useCallback(async () => {
    if (!userId) {
      queueMicrotask(() => {
        setCreators([]);
        setTotalCount(0);
        setLoading(false);
      });
      return;
    }

    setLoading(true);
    setError("");
    try {
      const result = await loadCreatorCrmPage(userId, { page, pageSize, search, country, status, archived });
      setCreators(result.creators);
      setTotalCount(result.totalCount);
      if (result.message) {
        setNotice(result.message);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load Creator CRM.");
      setCreators([]);
    } finally {
      setLoading(false);
    }
  }, [archived, country, page, pageSize, search, status, userId]);

  useEffect(() => {
    if (!auth.ready) {
      return;
    }
    if (!userId) {
      queueMicrotask(() => {
        setCreators([]);
        setTotalCount(0);
        setLoading(false);
      });
      return;
    }
    queueMicrotask(() => {
      void reload();
    });
  }, [auth.ready, reload, userId]);

  const saveCreator = useCallback(
    async (creator: Partial<CreatorRecord> & { id?: string }) => {
      if (!userId) {
        throw new Error("Please sign in first.");
      }
      const saved = await saveCreatorCrmRecord(userId, creator);
      setCreators((prev) => {
        const next = prev.filter((item) => item.id !== saved.id);
        next.unshift(saved);
        return next;
      });
      return saved;
    },
    [userId],
  );

  const changeCreatorArchive = useCallback(
    async (id: string, archive: boolean) => {
      if (!userId) {
        throw new Error("Please sign in first.");
      }
      await setCreatorArchive([id], archive);
      await reload();
    },
    [userId, reload],
  );

  return useMemo(
    () => ({
      ...auth,
      creators,
      loading: auth.ready ? loading : true,
      error,
      notice,
      totalCount,
      reload,
      saveCreator,
      changeCreatorArchive,
      configured: isSupabaseReady(),
    }),
    [auth, creators, changeCreatorArchive, error, loading, notice, reload, saveCreator, totalCount],
  );
}
