export const briefPlatforms = ["Instagram", "TikTok", "YouTube", "Facebook", "Other"] as const;
export const briefFormats = {
  short_video: { en: "Short-form video", zh: "短视频" },
  review: { en: "Product review", zh: "产品测评" },
  unboxing: { en: "Unboxing", zh: "开箱" },
  tutorial: { en: "Tutorial", zh: "教程" },
  photo: { en: "Photo / carousel", zh: "图文 / 轮播" },
};
export type BriefFormat = keyof typeof briefFormats;
export type BriefLanguage = "en" | "zh";
export type BriefCampaign = {
  name: string; objective: string; productSummary: string; productMaterials: string;
  targetMarkets: string[]; deliveryRequirements: string; discountCode: string; trackingLink: string;
};

export function generateBrief(campaign: BriefCampaign, options: { language: BriefLanguage; platform: string; format: BriefFormat; sellingPoints: string; localizedMaterial?: string }) {
  const zh = options.language === "zh";
  const text = (en: string, cn: string) => zh ? cn : en;
  const missing = text("[Confirm before sharing]", "[对外发送前确认]");
  const section = (heading: string, value: string) => `## ${heading}\n\n${value.trim() || missing}`;
  const source = [campaign.productSummary, campaign.productMaterials].filter(Boolean).join("\n\n");
  const material = options.localizedMaterial?.trim() || (source
    ? text("[Campaign source text · translation not supplied]", "[项目原文 · 尚未提供翻译]") + "\n\n" + source : "");
  return [
    `# ${campaign.name} | ${text("Creator collaboration brief", "达人合作简报")}`,
    section(text("Campaign objective", "项目目标"), campaign.objective),
    section(text("Target markets", "目标市场"), campaign.targetMarkets.join(", ")),
    section(text("Product and resources", "产品与资料"), material),
    section(text("Key selling points", "核心卖点"), options.sellingPoints),
    section(text("Platform and format", "平台与内容形式"), `${options.platform} / ${briefFormats[options.format][options.language]}`),
    section(text("Deliverables", "交付要求"), campaign.deliveryRequirements),
    section(text("Tracking and activation", "追踪与激活"), [campaign.trackingLink, campaign.discountCode].filter(Boolean).join("\n")),
    section(text("Review and disclosure", "审核与广告披露"), text("Confirm the review deadline, publishing schedule and applicable sponsorship disclosure before publishing.", "发布前确认审核时间、发布排期及适用的商业合作披露要求。")),
  ].join("\n\n");
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export function briefHtml(title: string, body: string, language: BriefLanguage) {
  const blocks = body.split(/\r?\n\s*\r?\n/).map((block) => {
    const heading = /^(#{1,3}) ([^\r\n]+)$/.exec(block);
    if (heading) return `<h${heading[1].length}>${escapeHtml(heading[2])}</h${heading[1].length}>`;
    return `<p>${escapeHtml(block).replace(/\r?\n/g, "<br>")}</p>`;
  });
  return `<!doctype html><html lang="${language}"><meta charset="utf-8"><title>${escapeHtml(title)}</title><body>${blocks.join("\n")}</body></html>`;
}
