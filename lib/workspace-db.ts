"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export const workspaceDb = getSupabaseBrowserClient;

export function unwrap<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

export async function allWorkspaceRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const records: T[] = [];
  for (let from = 0;;) {
    const rows = unwrap(await page(from, from + 199)) ?? [];
    if (!rows.length) return records;
    records.push(...rows);
    from += rows.length;
  }
}
