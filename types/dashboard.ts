// types/dashboard.ts
// What the dashboard's API routes return.
import type { Preferences, Rates } from "@/lib/preferencesShared";
import type { Contract, Financial } from "./contract";
import type { ConversationType } from "./conversation";

/** GET /api/overview */
export interface OverviewData {
  fullName: string | null;
  attention: { key: string; title: string; company: string; reason: string; href: string }[];
  upcoming: { key: string; date: string; title: string; detail: string; href: string }[];
  ratesDate?: string | null;
  money: { currency: string; contracts: number; total: string; paid: string; outstanding: string; outstandingShort: string; paidPercent: number }[];
  stages: { key: string; label: string; count: number }[];
  recent: { _id: string; title: string; company: string; status: string; updatedAt: string | null; href: string }[];
}

/** GET /api/contracts/requests */
export type RequestContract = Contract & { updatedAt?: string | null };
export interface RequestsData {
  received: RequestContract[];
  sent: RequestContract[];
}

/** GET /api/deadlines */
export interface DeadlineItem {
  key: string;
  kind: "payment" | "deadline";
  date: string;
  days: number;
  label: string;
  contractTitle: string;
  company: string;
  href: string;
  amount: string | null;
  value: number;
  email: string | null;
}
export interface DeadlineContract {
  _id: string;
  title: string;
  company: string;
  href: string;
  paid: string;
  total: string;
  paidPercent: number;
  next: string | null;
}
export interface DeadlinesData {
  currency: string;
  locale?: string;
  items: DeadlineItem[];
  contracts: DeadlineContract[];
  totals: { overdue: string | null; overdueCount: number; dueSoon: string | null; dueSoonCount: number; deadlinesSoon: number };
}

export interface UserRoles {
  isClient: boolean;
  isContractor: boolean;
  isOwner: boolean;
  isPartyB: boolean;
}

/** GET /api/contracts/[id] */
export interface ContractData {
  contract: Contract;
  finance: Financial | null;
  userRoles: UserRoles | null;
}

/** GET /api/contracts/[id]/conversation */
export type ConversationData = ConversationType & { viewerRole?: string; viewerProfileId?: string };

/** GET /api/settings */
export interface SettingsData {
  preferences: Preferences;
  rates: Rates | null;
  profile: { name: string | null; email: string | null; imageUrl: string | null } | null;
}

/** GET /api/me, as far as the contract builder's auto-fill needs it. */
export interface UserProfile {
  user: { email?: string };
  clientProfile?: { name?: string } | null;
  contractorProfile?: { name?: string } | null;
}
