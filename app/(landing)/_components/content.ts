// app/(landing)/_components/content.ts
// Copy for the landing page. Everything here describes something the product
// actually does (see app/(protected)/dashboard and app/api/contracts).
import {
  Sparkles,
  ShieldAlert,
  MessagesSquare,
  GitCompareArrows,
  BellRing,
  FolderKanban,
  type LucideIcon,
} from "lucide-react";

export type FeatureKey = "generate" | "risk" | "chat" | "negotiate" | "alerts" | "manage";

export interface Feature {
  key: FeatureKey;
  name: string;
  /** One-word label shown inside the honeycomb cell. */
  short: string;
  body: string;
  icon: LucideIcon;
}

export const features: Feature[] = [
  {
    key: "generate",
    name: "AI drafting",
    short: "Draft",
    body: "A five-step wizard collects parties, terms and payment details, then the AI writes a complete, structured agreement you can refine field by field.",
    icon: Sparkles,
  },
  {
    key: "risk",
    name: "Risk detection",
    short: "Risk",
    body: "Every clause is read for one-sided terms, missing protections and vague wording. Issues are flagged by severity with a suggested rewrite.",
    icon: ShieldAlert,
  },
  {
    key: "chat",
    name: "Ask your contract",
    short: "Chat",
    body: "Contracts are embedded for semantic search, so you can ask plain questions — “when can they terminate?” — and get answers that cite the clause.",
    icon: MessagesSquare,
  },
  {
    key: "negotiate",
    name: "Negotiation rooms",
    short: "Negotiate",
    body: "Invite the other party, discuss in threads, upload marked-up pages and track every version until both sides agree.",
    icon: GitCompareArrows,
  },
  {
    key: "alerts",
    name: "Deadline alerts",
    short: "Alerts",
    body: "In-app and email notifications for signatures, payments, renewals and expiry dates — before they become problems.",
    icon: BellRing,
  },
  {
    key: "manage",
    name: "Lifecycle board",
    short: "Manage",
    body: "Drafts, negotiations, active and closed contracts in one place, with renew and terminate one click away.",
    icon: FolderKanban,
  },
];

export const stages = [
  { name: "Draft", note: "AI writes it from your answers" },
  { name: "Negotiate", note: "Both sides discuss, edit, agree" },
  { name: "Sign", note: "Locked, signed and versioned" },
  { name: "Active", note: "Payments and dates tracked" },
  { name: "Renew", note: "Extend or terminate on time" },
];

export const tickerWords = [
  "Service agreements",
  "NDAs",
  "Freelance contracts",
  "Leases",
  "Vendor terms",
  "Employment offers",
  "Partnerships",
  "Consulting retainers",
];

export const chatSamples = [
  {
    q: "When can the client terminate?",
    a: "With 30 days’ written notice, or immediately for material breach that isn’t fixed within 10 days.",
    cite: "§ 9.2 Termination",
  },
  {
    q: "What happens if payment is late?",
    a: "Late invoices accrue 1.5% interest per month, and work may be paused after 15 days overdue.",
    cite: "§ 4.3 Late payment",
  },
  {
    q: "Who owns the final designs?",
    a: "Ownership transfers to the client once the final invoice is paid in full. Drafts stay with the designer.",
    cite: "§ 7.1 Intellectual property",
  },
];

export const steps = [
  {
    title: "Tell it what you need",
    body: "Answer a few questions about the parties, scope and money. No legal vocabulary required.",
  },
  {
    title: "Read what the AI flagged",
    body: "Get a full draft plus a risk report. Fix issues inline or ask the contract why a clause exists.",
  },
  {
    title: "Invite, agree, sign",
    body: "Send it to the other side, negotiate in one room, sign, then let The Hive watch the dates.",
  },
];
