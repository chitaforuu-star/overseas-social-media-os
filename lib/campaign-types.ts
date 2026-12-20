import type { CreatorRecord, CampaignStatus } from "@/lib/os-types";

export type CampaignCenterStatus = "planned" | "active" | "paused" | "completed";
export type CampaignCreatorStatus =
  | "identified"
  | "contacted"
  | "negotiating"
  | "contracted"
  | "in_production"
  | "awaiting_content"
  | "delivered"
  | "approved"
  | "rejected"
  | "completed";

export type ClientRecord = {
  id: string;
  userId: string;
  name: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  notes: string;
  status: "active" | "archived";
  createdAt?: string;
  updatedAt?: string;
};

export type CampaignRecordV2 = {
  id: string;
  userId: string;
  clientId: string;
  clientName?: string;
  creatorCount?: number;
  name: string;
  objective: string;
  status: CampaignCenterStatus;
  budgetAmount: number | null;
  budgetCurrency: string;
  targetMarkets: string[];
  productSummary: string;
  productMaterials: string;
  deliveryRequirements: string;
  startDate: string;
  endDate: string;
  trackingLink: string;
  discountCode: string;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
};

export type CampaignCreatorRecord = {
  id: string;
  campaignId: string;
  creatorId: string;
  projectStatus: CampaignCreatorStatus;
  proposedRate: string;
  agreedRate: string;
  rateCurrency: string;
  deliverables: string;
  nextStep: string;
  followUpDate: string;
  agencyName: string;
  contactName: string;
  contactEmail: string;
  notes: string;
  creator: Pick<CreatorRecord, "creatorName" | "platform"> | null;
};

export type ClientInput = Omit<ClientRecord, "id" | "userId" | "createdAt" | "updatedAt"> & { id?: string };
export type CampaignInput = Omit<CampaignRecordV2, "id" | "userId" | "clientName" | "creatorCount" | "createdAt" | "updatedAt"> & { id?: string };

export const campaignStatusLabels: Record<CampaignCenterStatus, CampaignStatus> = {
  planned: "Planned",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
};

export const campaignCreatorStatusLabels: Record<CampaignCreatorStatus, { en: string; zh: string }> = {
  identified: { en: "Identified", zh: "已选定" },
  contacted: { en: "Contacted", zh: "已联系" },
  negotiating: { en: "Negotiating", zh: "洽谈中" },
  contracted: { en: "Contracted", zh: "已签约" },
  in_production: { en: "In production", zh: "制作中" },
  awaiting_content: { en: "Awaiting content", zh: "等待内容" },
  delivered: { en: "Delivered", zh: "已交付" },
  approved: { en: "Approved", zh: "已通过" },
  rejected: { en: "Rejected", zh: "未通过" },
  completed: { en: "Completed", zh: "已完成" },
};
