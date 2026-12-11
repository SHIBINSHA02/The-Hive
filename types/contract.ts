// types/contract.ts
export interface Contract {
  _id: string;
  contractId: string;
  contractTitle: string;
  companyName: string;
  companyLogoUrl?: string;
  bgImageUrl?: string;

  description?: string;
  summary?: string;

  startDate: string;
  deadline: string;

  progress: number;
  contractStatus: "draft" | "sent_for_review" | "in_negotiation" | "locked" | "active" | "completed" | "terminated" | string;

  clauses?: string[];
  keypoints?: string[];
  contractContent: string;
  /** Template the contract was made from (e.g. "service-agreement"), if any. */
  contractType?: string | null;

  ownerSigned: boolean;
  partyBSigned: boolean;
  ownerAgreed: boolean;
  partyBAgreed: boolean;
  partyB_Email?: string; // Captured email for sending invitations
  partyB_ClerkId?: string; // Authenticated Clerk ID of Party B
  ownerId: string;       // Clerk ID of the contract owner
  ownerRequestedTermination?: boolean;
  partyBRequestedTermination?: boolean;
  ownerEmail?: string;    // Email of the contract owner (fetched from Clerk/User DB)

  // Populated by API in some views
  clientName?: string;
  contractorName?: string;

  // Derived for the logged-in viewer (list/detail views)
  viewerRole?: "client" | "contractor" | "owner" | "partyB";
  counterpartyName?: string;
  currentTurn?: "owner" | "partyB";
  versionHistory?: { contentSnapshot: string; updatedAt: Date; updatedBy?: string; action?: string }[];
  /** Every version of the text, oldest first; the last one is the current text (see lib/contractVersions.ts). */
  versions?: ContractVersionView[];
  ownerName?: string;
  partyBName?: string;
  /** Email of the other party to renew with (sent to the owner only, for renewable contracts). */
  renewPartyEmail?: string | null;
  terminatedAt?: string | null;
  completedAt?: string | null;
  /** Set when a party exited the deal before it started. */
  exit?: { by: "owner" | "partyB"; reason: string | null; at: string | null } | null;

  // --- Lifecycle (see lib/contractLifecycle.ts) ---
  /** Every step in the contract's life so far, oldest first. */
  timeline?: TimelineStep[];
  /** The contract this one renews, and the renewals made from this one. */
  renewedFrom?: ContractLink | null;
  renewedTo?: ContractLink[];
  canRenew?: boolean;
  canDelete?: boolean;
  ownerRequestedCompletion?: boolean;
  partyBRequestedCompletion?: boolean;
  /** List views: this contract renews another one / how many renewals were made from it. */
  isRenewal?: boolean;
  renewalCount?: number;
}

export interface ContractLink {
  id: string;
  title: string;
  status: string;
  startDate: string | null;
  deadline: string | null;
}

export interface TimelineStep {
  type:
    | "created" | "renewed_from" | "send" | "withdraw" | "propose" | "reject" | "withdraw_approval" | "approve"
    | "lock" | "sign" | "activate" | "end_negotiation" | "request_termination" | "terminate"
    | "request_completion" | "complete" | "renew";
  at: string | null;
  /** Which side did it ("system" for automatic steps). */
  by?: "owner" | "partyB" | "system";
  from?: string;
  to?: string;
  note?: string;
  /** Related contract id (the renewal / the renewed contract). */
  ref?: string;
}

/** One version of the contract text as the contract API sends it. */
export interface ContractVersionView {
  revision: number;
  /** The whole text after this change. */
  content: string;
  action: "created" | "proposed_edit" | "reverted" | "accepted" | "edited" | "renewed";
  message?: string;
  updatedAt: string | null;
  /** Which side made it ("both" = the two parties agreed); missing if unknown. */
  author?: "owner" | "partyB" | "both";
}

export interface FinanceMilestone {
  title?: string;
  amount: number;
  dueDate: string | Date;
  isPaid: boolean;
}

export const PAYMENT_METHODS = [
  { key: "bank_transfer", label: "Bank transfer" },
  { key: "upi", label: "UPI" },
  { key: "card", label: "Card" },
  { key: "cash", label: "Cash" },
  { key: "wallet", label: "Wallet" },
  { key: "other", label: "Other" },
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["key"];

/** What the contractor records when marking a payment phase as paid. */
export interface PaymentDetails {
  method: PaymentMethod;
  /** yyyy-mm-dd, not in the future. */
  paidOn: string;
  /** Bank UTR, UPI or card transaction ID, cheque number... */
  reference?: string;
  note?: string;
}

/** A recorded payment. milestoneIndex ties it to the phase it paid. */
export interface FinanceTransaction {
  transactionId: string;
  type: "credit" | "debit" | "pending";
  amount: number;
  description?: string;
  paymentMethod: PaymentMethod;
  status: "pending" | "paid" | "failed" | "refunded";
  date: string | Date;
  milestoneIndex?: number;
  reference?: string;
}

export interface Financial {
  _id: string;
  financialId: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  currency?: string;
  milestones?: FinanceMilestone[];
  transactions?: FinanceTransaction[];
  paymentStatus?: "not_started" | "in_progress" | "partial" | "completed" | "overdue";
}
