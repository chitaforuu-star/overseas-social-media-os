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
