import type { CreatorRecord } from "./os-types";

export type CreatorDatabaseRecord = CreatorRecord & { creatorType: string };
const options = (rows: string[][]) => rows.map(([value, en, zh]) => ({ value, label: { en, zh } }));
export const databaseTypeOptions = options([
["tech","Tech / 3C","科技 / 3C"],["fashion","Fashion","时尚"],["beauty","Beauty","美妆"],
["lifestyle","Lifestyle","生活方式"],["fitness_sports","Fitness & Sports","健身 / 运动"],
["outdoor","Outdoor","户外"],["gaming","Gaming","游戏"],["home_interior","Home & Interior","家居 / 室内"],
["food","Food","美食"],["travel","Travel","旅行"],["education","Education","教育 / 学习"],
["parenting_family","Parenting & Family","母婴 / 家庭"],["pets","Pets","宠物"],["automotive","Automotive","汽车"],
["photography_creator","Photography & Creator","摄影 / 创作者"],["entertainment","Entertainment","娱乐"],
["other","Other","其他"],["unknown","Unknown","未分类"],
]);
// Phase 1: expose the nine topics populated by the approved V1 backfill.
export const databaseTopicOptions = options([
["consumer_electronics","Consumer Electronics","消费电子"],["cycling","Cycling","骑行"],
["fitness","Fitness","健身"],["swimming","Swimming","游泳"],["outfit_styling","Outfit / Styling","穿搭 / 造型"],
["music","Music","音乐"],["yoga","Yoga","瑜伽"],["surfing","Surfing","冲浪"],["skiing","Skiing","滑雪"],
]);
export const databaseFormatOptions = options([
["review","Review","测评"],["unboxing","Unboxing","开箱"],["product_sharing","Product Sharing","好物分享"],
]);
export function databaseTypeLabel(value: string, locale: "zh" | "en") {
  return databaseTypeOptions.find(option => option.value === value)?.label[locale]
    ?? (locale === "zh" ? "未分类" : "Unknown");
}
export function formatCreatorMetric(value?: string | null) {
  if (value == null || !value.trim()) return "—";
  const number = Number(value.replace(/,/g, ""));
  if (!Number.isFinite(number) || number < 0) return "—";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(number);
}
