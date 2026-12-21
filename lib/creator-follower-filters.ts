export type CreatorFollowerRange = {
  minFollowers: number | null;
  maxFollowers: number | null;
};

export type CreatorFollowerPreset = CreatorFollowerRange & {
  value: string;
  label: { en: string; zh: string };
};

export const creatorFollowerPresets: CreatorFollowerPreset[] = [
  { value: "1k-10k", minFollowers: 1_000, maxFollowers: 10_000, label: { en: "1K–10K", zh: "1K–1万" } },
  { value: "10k-50k", minFollowers: 10_000, maxFollowers: 50_000, label: { en: "10K–50K", zh: "1万–5万" } },
  { value: "50k-100k", minFollowers: 50_000, maxFollowers: 100_000, label: { en: "50K–100K", zh: "5万–10万" } },
  { value: "100k-500k", minFollowers: 100_000, maxFollowers: 500_000, label: { en: "100K–500K", zh: "10万–50万" } },
  { value: "500k-1m", minFollowers: 500_000, maxFollowers: 1_000_000, label: { en: "500K–1M", zh: "50万–100万" } },
  { value: "1m-5m", minFollowers: 1_000_000, maxFollowers: 5_000_000, label: { en: "1M–5M", zh: "100万–500万" } },
  { value: "5m-plus", minFollowers: 5_000_000, maxFollowers: null, label: { en: "5M+", zh: "500万以上" } },
];

export function parseFollowerBound(value: string): number | null {
  const normalized = value.trim().replace(/[\s,]/g, "");
  if (!normalized) return null;
  if (!/^\d+$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function followerRangeIsValid(range: CreatorFollowerRange) {
  return range.minFollowers === null || range.maxFollowers === null || range.minFollowers <= range.maxFollowers;
}
