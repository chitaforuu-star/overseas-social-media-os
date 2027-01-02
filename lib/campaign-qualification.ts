export const scoreKeys = ["content", "commerce", "views", "audience", "quality"] as const;
export const tierKeys = ["nano", "micro", "mid", "macro", "mega"] as const;
export type ScoreKey = typeof scoreKeys[number];
export type TierKey = typeof tierKeys[number];
export type QualificationConfig = {
  schemaVersion: 1;
  dailyCandidates: number;
  dailyOutreach: number;
  markets: { name: string; weight: number; tone: string }[];
  platforms: string[];
  includedTopics: string[];
  excludedTopics: string[];
  minFollowers: number | null;
  minViews: number | null;
  requireViews: boolean;
  commerceEvidenceRequired: boolean;
  scoreWeights: Record<ScoreKey, number>;
  gradeA: number;
  gradeB: number;
  budgetGuidance: string;
  emailGuidance: string;
  tierGuidance: Record<TierKey, string>;
};

export function defaultQualification(markets: string[]): QualificationConfig {
  const names = [...new Set(markets.map(m => m.trim()).filter(Boolean))];
  const count = names.length;
  return {
    schemaVersion: 1, dailyCandidates: 0, dailyOutreach: 0,
    markets: names.map((name, i) => ({ name, weight: Math.floor(100 / count) + (i < 100 % count ? 1 : 0), tone: "" })),
    platforms: [], includedTopics: [], excludedTopics: [], minFollowers: null, minViews: null,
    requireViews: true, commerceEvidenceRequired: false,
    scoreWeights: { content: 20, commerce: 20, views: 20, audience: 20, quality: 20 },
    gradeA: 85, gradeB: 70, budgetGuidance: "", emailGuidance: "",
    tierGuidance: { nano: "", micro: "", mid: "", macro: "", mega: "" },
  };
}
function object(x: unknown): Record<string, unknown> {
  if (!x || typeof x !== "object" || Array.isArray(x)) throw Error("Expected an object.");
  return x as Record<string, unknown>;
}
function integer(x: unknown, label: string, max = 1000000000): number {
  if (typeof x !== "number" || !Number.isSafeInteger(x) || x < 0 || x > max) throw Error(label + ": invalid non-negative integer.");
  return x;
}
function string(x: unknown, label: string): string {
  if (typeof x !== "string" || x.length > 4000) throw Error(label + ": invalid text.");
  return x.trim();
}
function list(x: unknown, label: string): string[] {
  if (!Array.isArray(x) || x.length > 100) throw Error(label + ": invalid list.");
  return [...new Set(x.map(v => string(v, label)).filter(Boolean))];
}
function flag(x: unknown, label: string): boolean {
  if (typeof x !== "boolean") throw Error(label + ": expected boolean.");
  return x;
}
export function parseQualification(input: unknown): QualificationConfig {
  const x = object(input);
  if (x.schemaVersion !== 1) throw Error("Unsupported rule schema.");
  if (!Array.isArray(x.markets) || !x.markets.length || x.markets.length > 100) throw Error("Set at least one market.");
  const markets = x.markets.map(v => {
    const m = object(v); return { name: string(m.name, "Market"), weight: integer(m.weight, "Market weight", 100), tone: string(m.tone, "Market tone") };
  });
  if (markets.some(m => !m.name) || new Set(markets.map(m => m.name.toLowerCase())).size !== markets.length) throw Error("Market names must be non-empty and unique.");
  if (markets.reduce((n, m) => n + m.weight, 0) !== 100) throw Error("Market weights must total 100.");
  const w = object(x.scoreWeights), tiers = object(x.tierGuidance);
  const scoreWeights = Object.fromEntries(scoreKeys.map(k => [k, integer(w[k], k, 100)])) as Record<ScoreKey, number>;
  if (scoreKeys.reduce((n, k) => n + scoreWeights[k], 0) !== 100) throw Error("Score weights must total 100.");
  const gradeA = integer(x.gradeA, "Grade A", 100), gradeB = integer(x.gradeB, "Grade B", 100);
  if (gradeA <= gradeB) throw Error("Grade A must be higher than Grade B.");
  const dailyCandidates = integer(x.dailyCandidates, "Daily candidates", 100000), dailyOutreach = integer(x.dailyOutreach, "Daily outreach", 100000);
  if (dailyOutreach > dailyCandidates) throw Error("Daily outreach cannot exceed candidate target.");
  return {
    schemaVersion: 1, dailyCandidates, dailyOutreach, markets,
    platforms: list(x.platforms, "Platforms"), includedTopics: list(x.includedTopics, "Included topics"), excludedTopics: list(x.excludedTopics, "Excluded topics"),
    minFollowers: x.minFollowers === null ? null : integer(x.minFollowers, "Minimum followers"),
    minViews: x.minViews === null ? null : integer(x.minViews, "Minimum views"),
    requireViews: flag(x.requireViews, "Require views"), commerceEvidenceRequired: flag(x.commerceEvidenceRequired, "Require commerce evidence"),
    scoreWeights, gradeA, gradeB, budgetGuidance: string(x.budgetGuidance, "Budget guidance"), emailGuidance: string(x.emailGuidance, "Email guidance"),
    tierGuidance: Object.fromEntries(tierKeys.map(k => [k, string(tiers[k], k)])) as Record<TierKey, string>,
  };
}
export function marketQuotas(config: QualificationConfig) {
  const rounded = config.markets.map((m, index) => {
    const exact = config.dailyCandidates * m.weight / 100;
    return { ...m, count: Math.floor(exact), remainder: exact - Math.floor(exact), index };
  });
  const left = config.dailyCandidates - rounded.reduce((n, m) => n + m.count, 0);
  const ranked = [...rounded].sort((a,b) => b.remainder - a.remainder || a.index-b.index);
  for (let i=0; i<left && i<ranked.length; i++) ranked[i].count++;
  return rounded.map(({name,weight,tone,count}) => ({name,weight,tone,count}));
}
export type QualificationSignals = {
  market: boolean | null; platform: boolean | null; topic: boolean | null;
  followers: number | null; views: number | null; commerce: boolean | null;
  duplicate: boolean; alreadyContacted: boolean; sharedEmail: boolean; hasContact: boolean;
  scores: Partial<Record<ScoreKey, number | null>>;
};
// These are normalized, independently verified signals, never inferred from missing data.
// This evaluator is not yet wired into the live candidate or mail queue.
export function qualify(config: QualificationConfig, s: QualificationSignals) {
  const reject: string[] = [], pending: string[] = [], contactBlocks: string[] = [];
  const hard = (key: string, value: boolean | null) => {
    if (value === false) reject.push(key);
    if (value === null) pending.push(key);
  };
  hard("market", s.market);
  if (config.platforms.length) hard("platform", s.platform);
  if (config.includedTopics.length || config.excludedTopics.length) hard("topic", s.topic);
  if (config.minFollowers !== null) hard("followers", s.followers === null ? null : s.followers >= config.minFollowers);
  if (config.requireViews || config.minViews !== null) {
    if (s.views === null) pending.push("views");
    else if (config.minViews !== null && s.views < config.minViews) reject.push("views");
  }
  if (config.commerceEvidenceRequired) hard("commerce_evidence", s.commerce);
  if (s.duplicate) reject.push("duplicate");
  if (s.alreadyContacted) contactBlocks.push("already_contacted");
  if (s.sharedEmail) contactBlocks.push("shared_email");
  if (!s.hasContact) contactBlocks.push("missing_contact");
  let score = 0;
  for (const k of scoreKeys) if (config.scoreWeights[k] > 0) {
    const value = s.scores[k];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) pending.push("score_" + k);
    else score += value * config.scoreWeights[k] / 100;
  }
  const grade = reject.length ? "Rejected" : pending.length ? "Pending" : score >= config.gradeA ? "A" : score >= config.gradeB ? "B" : "C";
  return { grade, score: reject.length || pending.length ? null : Math.round(score * 10) / 10, reasons: [...reject, ...pending], contactBlocks, requiresHumanApproval: true };
}
