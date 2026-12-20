export const outreachTemplates = {
  gifted: { en: "Gifted collaboration", zh: "免费置换" },
  paid: { en: "Paid invitation", zh: "付费邀约" },
  rate: { en: "Rate inquiry", zh: "询价" },
  negotiate: { en: "Negotiation", zh: "议价" },
  follow_up: { en: "Follow-up", zh: "跟进" },
  sample: { en: "Sample confirmation", zh: "寄样确认" },
  delivery: { en: "Delivery reminder", zh: "催交" },
};
export type OutreachTemplate = keyof typeof outreachTemplates;
export type OutreachDraft = { subject: string; body: string };
export type OutreachContext = {
  creator: string; contact: string; platform: string; campaign: string; client: string;
  product: string; markets: string[]; deliverables: string; closingDate: string;
};
export type OutreachDraftRequest = { template: OutreachTemplate; language: "en" | "zh"; context: OutreachContext };

// Adapters can supply future drafts or imported messages through these contracts.
export interface OutreachDraftProvider { draft(input: OutreachDraftRequest): Promise<OutreachDraft>; }
export interface OutreachMailboxProvider {
  readonly provider: "gmail" | "outlook";
  listMessages(input: { threadId: string; cursor?: string }): Promise<{ messages: Array<OutreachDraft & {
    externalId: string; direction: "inbound" | "outbound"; timestamp: string;
  }>; cursor?: string }>;
}

export function generateOutreachDraft({ template, language, context: c }: OutreachDraftRequest): OutreachDraft {
  const zh = language === "zh";
  const notes: Record<OutreachTemplate, [string, string]> = {
    gifted: ["Would you be interested in receiving the product in exchange for agreed content? Please let us know what format would work for you.", "想邀请你体验产品，并沟通免费置换的内容合作。请问你倾向哪种内容形式？"],
    paid: ["We’d like to explore a paid partnership. Could you share your availability and rates for the proposed deliverables?", "我们希望洽谈付费合作。方便分享档期以及相关交付的报价吗？"],
    rate: ["Could you share your rate card, what’s included, and any separate fees for usage rights or exclusivity?", "方便提供报价单、报价涵盖范围，以及素材授权或排他条款的额外费用吗？"],
    negotiate: ["Could we discuss adjusting the scope or fee? We’d like to agree on a package that works for both sides.", "我们可以再沟通合作范围或费用吗？希望找到双方都合适的方案。"],
    follow_up: ["I’m checking in on the invitation below. Could you let us know if you’re interested or need more details?", "我来跟进一下之前的合作邀请。请问你是否感兴趣，或者需要我补充资料？"],
    sample: ["Could you confirm the product variant and your preferred shipping details through our agreed channel? We’ll share tracking once dispatched.", "请通过约定渠道确认产品规格和收货信息。我们将在寄出后提供物流单号。"],
    delivery: ["Could you confirm the status and expected delivery date of the agreed content? If the timeline has changed, please let us know.", "方便确认约定内容的制作进度和预计交付时间吗？如排期有变，也请告知。"],
  };
  const greeting = c.contact || c.creator;
  const entries = [
    [zh ? "品牌" : "Brand", c.client], [zh ? "产品" : "Product", c.product], [zh ? "平台" : "Platform", c.platform],
    [zh ? "目标市场" : "Target markets", c.markets.join(", ")], [zh ? "预期交付" : "Proposed deliverables", c.deliverables],
    [zh ? "项目结束日期" : "Campaign end date", c.closingDate],
  ].filter(([, value]) => value).map(([title, value]) => `${title}: ${value}`).join("\n");
  return {
    subject: `${outreachTemplates[template][language]} | ${c.campaign}`,
    body: [zh ? `${greeting}，你好！` : `Hi ${greeting},`,
      zh ? `想和你沟通 ${c.campaign} 项目的合作。` : `I’m reaching out about ${c.campaign}.`, notes[template][zh ? 1 : 0],
      entries, zh ? "谢谢！\n[署名]" : "Best,\n[Your name]"].filter(Boolean).join("\n\n"),
  };
}
