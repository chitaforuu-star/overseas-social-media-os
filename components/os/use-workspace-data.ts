"use client";

import { useEffect, useState } from "react";
import { useSupabaseAuth } from "@/components/os/supabase-auth-context";

type Source<T> = { status: "disconnected" | "loading" | "error" } | { status: "ready"; data: T };

export function useWorkspaceData<T>(query: (owner: string) => Promise<T>, scope = ""): Source<T> {
  const { ready, userId } = useSupabaseAuth();
  const key = userId ? JSON.stringify([userId, scope]) : "";
  const [result, setResult] = useState<{ key: string; value: Source<T> }>();
  useEffect(() => {
    if (!ready || !userId) return;
    let active = true;
    void query(userId).then(
      (data) => { if (active) setResult({ key, value: { status: "ready", data } }); },
      () => { if (active) setResult({ key, value: { status: "error" } }); },
    );
    return () => { active = false; };
  }, [ready, userId, key, query]);
  if (!ready) return { status: "loading" };
  if (!userId) return { status: "disconnected" };
  return result?.key === key ? result.value : { status: "loading" };
}
