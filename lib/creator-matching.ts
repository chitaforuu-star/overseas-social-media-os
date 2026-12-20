export type MatchCriteria = {
  platform: string; marketMatches: boolean; type: string; minimum: number;
  platformWeight: number; marketWeight: number; typeWeight: number; followerWeight: number;
};

export function evaluateCreatorMatch(creator: { platform: string; country: string; creatorType: string; followers: string },
  rules: MatchCriteria) {
  const count = creator.followers.trim() ? Number(creator.followers.replaceAll(",", "")) : NaN;
  const checks = [
    { key: "platform", enabled: Boolean(rules.platform), known: Boolean(creator.platform.trim()), matched: creator.platform.toLowerCase() === rules.platform.toLowerCase(), weight: rules.platformWeight },
    { key: "market", enabled: true, known: Boolean(creator.country.trim()), matched: rules.marketMatches, weight: rules.marketWeight },
    { key: "type", enabled: Boolean(rules.type), known: Boolean(creator.creatorType && creator.creatorType !== "unknown"), matched: creator.creatorType === rules.type, weight: rules.typeWeight },
    { key: "followers", enabled: rules.minimum > 0, known: Number.isFinite(count), matched: count >= rules.minimum, weight: rules.followerWeight },
  ].filter((check) => check.enabled && check.weight > 0);
  return {
    points: checks.reduce((total, check) => total + (check.known && check.matched ? check.weight : 0), 0),
    maximum: checks.reduce((total, check) => total + check.weight, 0),
    reasons: checks.filter((check) => check.known && check.matched).map((check) => check.key),
    missing: checks.filter((check) => !check.known).map((check) => check.key),
  };
}
