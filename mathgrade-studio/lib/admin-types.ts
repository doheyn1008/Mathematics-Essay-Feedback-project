export type CustomerRole = "teacher" | "academy_student" | "personal";

export type AdminCustomer = {
  id: string;
  name: string;
  username: string | null;
  role: CustomerRole | null;
  createdAt: string;
  revision: number;
  isAdmin: boolean;
  isOwner: boolean;
};

export type AdminCustomerList = {
  items: AdminCustomer[];
  page: number;
  pageSize: number;
  total: number;
  counts: AdminCustomerCounts;
};

export type AdminCustomerCounts = {
  teacher: number;
  academyStudent: number;
  personal: number;
  unassigned: number;
  total: number;
};

export type AdminCustomerDetail = {
  customer: AdminCustomer & {
    phoneVerified: boolean;
    entitlement: {
      plan: string;
      status: "active" | "inactive";
      expiresAt: string | null;
      analysisLimit: number | null;
      used: number;
    } | null;
  };
};
type AiTotals = { attempts: number; completed: number; inputTokens: number; cachedInputTokens: number; outputTokens: number; estimatedUsd: number; reservedUsd: number };

export type AiProviderName = "azure-openai" | "openai";
export type AiProviderStatus = {
  configured: boolean;
  provider: AiProviderName | null;
  model: string | null;
};

export type AiAdminState = AiProviderStatus & {
  paused: boolean;
  userDailyLimit: number;
  globalDailyLimit: number;
  dailyBudgetUsd: number;
  totalBudgetUsd: number;
  revision: number;
  day: string;
  today: AiTotals;
  total: AiTotals;
};
