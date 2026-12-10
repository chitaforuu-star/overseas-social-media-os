export const creatorTypeOptions = [
  { value: "Tech", label: { zh: "科技 / 3C", en: "Tech" } },
  { value: "Fashion", label: { zh: "时尚", en: "Fashion" } },
  { value: "Beauty", label: { zh: "美妆", en: "Beauty" } },
  { value: "Lifestyle", label: { zh: "生活方式", en: "Lifestyle" } },
  { value: "Fitness & Sports", label: { zh: "健身 / 运动", en: "Fitness & Sports" } },
  { value: "Gaming", label: { zh: "游戏", en: "Gaming" } },
  { value: "Home & Interior", label: { zh: "家居 / 室内", en: "Home & Interior" } },
  { value: "Food", label: { zh: "美食", en: "Food" } },
  { value: "Travel", label: { zh: "旅行", en: "Travel" } },
  { value: "Parenting & Family", label: { zh: "母婴 / 家庭", en: "Parenting & Family" } },
  { value: "Pets", label: { zh: "宠物", en: "Pets" } },
  { value: "Automotive", label: { zh: "汽车", en: "Automotive" } },
  { value: "Photography & Creator", label: { zh: "摄影 / 创作者", en: "Photography & Creator" } },
  { value: "Entertainment", label: { zh: "娱乐", en: "Entertainment" } },
  { value: "Other", label: { zh: "其他 / 未分类", en: "Other / Unclassified" } },
] as const;

const typeAliases = new Map<string, string>();
const typeAliasesByCanonical = new Map<string, string[]>();
function addType(canonical: string, aliases: string[]) {
  const current = typeAliasesByCanonical.get(canonical) ?? [];
  typeAliasesByCanonical.set(canonical, [...new Set([...current, ...aliases])]);
  for (const alias of aliases) typeAliases.set(normalizeLabel(alias), canonical);
}
function normalizeLabel(value: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase().replace(/[\s_&/・·-]+/g, "");
}

addType("Tech", ["Tech", "Technology", "Gadgets", "科技", "数码", "3C", "科技・3C"]);
addType("Fashion", ["Fashion", "时尚"]);
addType("Beauty", ["Beauty", "美妆"]);
addType("Lifestyle", ["Lifestyle", "生活方式"]);
addType("Fitness & Sports", ["Fitness", "Sports", "Fitness & Sports", "健身", "运动", "健身・运动"]);
addType("Gaming", ["Gaming", "Video Games", "游戏"]);
addType("Home & Interior", ["Home Decor", "Interior Design", "Home Styling", "Furniture", "Small Apartment", "Room Makeover", "DIY Home", "Rental Friendly Decor", "Home & Interior", "家居", "室内设计", "家居・室内"]);
addType("Food", ["Food", "Cooking", "美食"]);
addType("Travel", ["Travel", "旅行"]);
addType("Parenting & Family", ["Parenting", "Mom / Family", "Parenting & Family", "Motherhood", "母婴", "家庭", "母婴・家庭"]);
addType("Pets", ["Pet", "Pets", "宠物"]);
addType("Automotive", ["Automotive", "Cars", "汽车"]);
addType("Photography & Creator", ["Photography", "Photographer", "摄影", "摄影・创作者"]);
addType("Entertainment", ["Entertainment", "Comedy", "娱乐"]);
addType("Other", ["Other", "Unclassified", "Other / Unclassified", "其他", "未分类", "其他 / 未分类"]);

export function normalizeCreatorType(value?: string | null): string {
  if (!value?.trim()) return "Other";
  return typeAliases.get(normalizeLabel(value)) ?? "Other";
}

export function creatorTypeFilterAliases(canonicalType: string): string[] {
  if (canonicalType === "Other") {
    return ["Other", "Unclassified", "Other / Unclassified", "其他", "未分类", "其他 / 未分类"];
  }
  return typeAliasesByCanonical.get(canonicalType) ?? [canonicalType];
}

export function allKnownCreatorTypeAliases(): string[] {
  return [...typeAliasesByCanonical.entries()]
    .filter(([canonical]) => canonical !== "Other")
    .flatMap(([, aliases]) => aliases);
}

function regexForNormalizedAliases(aliases: string[]) {
  const separator = "[[:space:]_&/・·-]*";
  return [...new Set(aliases.map(normalizeLabel).filter(Boolean))].map((normalized) => {
    const chars = [...normalized].map((char) => char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    return `^${separator}${chars.join(separator)}${separator}$`;
  });
}

export function creatorTypeFilterRegexPatterns(canonicalType: string): string[] {
  return regexForNormalizedAliases(creatorTypeFilterAliases(canonicalType));
}

export function allKnownCreatorTypeFilterRegexPatterns(): string[] {
  return regexForNormalizedAliases(allKnownCreatorTypeAliases());
}

const countryAliases = new Map<string, string>();
const countryAliasesByCanonical = new Map<string, string[]>();
function addCountry(canonical: string, aliases: string[]) {
  const current = countryAliasesByCanonical.get(canonical) ?? [];
  countryAliasesByCanonical.set(canonical, [...new Set([...current, ...aliases])]);
  for (const alias of aliases) countryAliases.set(normalizeLabel(alias), canonical);
}

addCountry("Korea", ["Korea", "South Korea", "Republic of Korea", "KR", "韩国", "南韓", "南韩"]);
addCountry("US", ["US", "USA", "United States", "United States of America", "美国"]);
addCountry("UK", ["UK", "United Kingdom", "Great Britain", "Britain", "英国"]);
addCountry("Canada", ["Canada", "CA", "加拿大"]);
addCountry("Australia", ["Australia", "AU", "澳大利亚", "澳洲"]);
addCountry("Japan", ["Japan", "JP", "日本"]);
addCountry("New Zealand", ["New Zealand", "NZ", "新西兰"]);
addCountry("Singapore", ["Singapore", "SG", "新加坡"]);
addCountry("Malaysia", ["Malaysia", "MY", "马来西亚"]);
addCountry("Philippines", ["Philippines", "PH", "菲律宾"]);
addCountry("Thailand", ["Thailand", "TH", "泰国"]);
addCountry("Indonesia", ["Indonesia", "ID", "印尼", "印度尼西亚"]);
addCountry("Vietnam", ["Vietnam", "VN", "越南"]);
addCountry("Germany", ["Germany", "DE", "德国"]);
addCountry("France", ["France", "FR", "法国"]);
addCountry("Italy", ["Italy", "IT", "意大利"]);
addCountry("Spain", ["Spain", "ES", "西班牙"]);
addCountry("Netherlands", ["Netherlands", "NL", "荷兰"]);

export function normalizeCreatorCountry(value?: string | null): string {
  if (!value?.trim()) return "";
  return countryAliases.get(normalizeLabel(value)) ?? value.normalize("NFKC").trim().toLocaleLowerCase().replace(/[\s_-]+/g, " ");
}

export function creatorCountryFilterAliases(canonicalCountry: string): string[] {
  return countryAliasesByCanonical.get(canonicalCountry) ?? [canonicalCountry];
}

export function creatorCountryFilterRegexPatterns(canonicalCountry: string): string[] {
  return regexForNormalizedAliases(creatorCountryFilterAliases(canonicalCountry));
}

export function normalizeCreatorPlatform(value?: string | null): string {
  if (!value?.trim()) return "";
  const normalized = normalizeLabel(value);
  const known = new Map([
    ["instagram", "Instagram"], ["tiktok", "TikTok"], ["youtube", "YouTube"],
    ["facebook", "Facebook"], ["pinterest", "Pinterest"], ["lemon8", "Lemon8"],
    ["xiaohongshu", "Xiaohongshu"], ["blogwebsite", "Blog / Website"],
  ]);
  return known.get(normalized) ?? value.normalize("NFKC").trim().toLocaleLowerCase();
}
