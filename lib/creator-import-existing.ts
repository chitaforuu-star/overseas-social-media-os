import type { SupabaseClient } from "@supabase/supabase-js";
import type { CreatorRecord } from "./os-types";

export type CreatorDuplicateCandidate = Pick<CreatorRecord, "id" | "platform" | "handle" | "profileLink" | "email">;

/** Read-only duplicate index. Never return a partial index as a successful scan. */
export async function loadCreatorImportCandidates(client: SupabaseClient, userId: string): Promise<CreatorDuplicateCandidate[]> {
  if (!userId.trim()) throw new Error("Sign in before checking existing creators.");
  const creators: CreatorDuplicateCandidate[] = [];
  const ids = new Set<string>();
  let expectedCount: number | undefined;
  do {
    const { data, error, count } = await client.from("creator_crm_creators")
      .select("id,platform,handle,profile_url,email", { count: "exact" })
      .eq("user_id", userId)
      .order("id", { ascending: true })
      .range(creators.length, creators.length + 499);
    if (error) throw new Error(`Could not check existing creators: ${error.message}`);
    if (count === null || !data) throw new Error("Existing creator scan returned an incomplete response. Retry Dry Run.");
    if (expectedCount !== undefined && count !== expectedCount) {
      throw new Error("Existing creators changed during the scan. Retry Dry Run.");
    }
    expectedCount = count;
    if (!data.length && creators.length < count) throw new Error("Existing creator scan ended early. Retry Dry Run.");
    for (const row of data) {
      if (ids.has(row.id)) throw new Error("Existing creator scan returned overlapping pages. Retry Dry Run.");
      ids.add(row.id);
      creators.push({ id: row.id, platform: row.platform ?? "", handle: row.handle ?? "", profileLink: row.profile_url ?? "", email: row.email ?? "" });
    }
    if (creators.length > count) throw new Error("Existing creator count changed. Retry Dry Run.");
  } while (creators.length < expectedCount);
  return creators;
}
