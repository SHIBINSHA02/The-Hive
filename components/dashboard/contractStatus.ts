// components/dashboard/contractStatus.ts
// Single source of truth for how contract statuses are grouped, labelled, coloured and routed.

export type StageKey = "draft" | "negotiation" | "active" | "completed" | "terminated" | "other";

export interface StageMeta {
  key: StageKey;
  label: string;
  description: string;
  statuses: string[];
  dot: string; // small status dot / progress fill (flat .hive-site colours)
  badge: string; // status pill
  band: string; // flat card header band (background + text colour)
}

export const STAGES: StageMeta[] = [
  {
    key: "draft",
    label: "Drafts",
    description: "Still being written. Only you can see these.",
    statuses: ["draft"],
    dot: "bg-hv-muted",
    badge: "bg-hv-chip text-hv-body",
    band: "bg-hv-chip text-hv-ink",
  },
  {
    key: "negotiation",
    label: "In negotiation",
    description: "Shared with the other party and awaiting agreement.",
    statuses: ["sent_for_review", "in_negotiation", "locked"],
    dot: "bg-amber-500",
    badge: "bg-amber-100 text-amber-800",
    band: "bg-hv-ink text-white",
  },
  {
    key: "active",
    label: "In progress",
    description: "Signed and currently running.",
    statuses: ["active"],
    dot: "bg-hv-brand",
    badge: "bg-hv-brand-soft text-hv-brand",
    band: "bg-hv-brand text-white",
  },
  {
    key: "completed",
    label: "Completed",
    description: "Finished and closed out.",
    statuses: ["completed"],
    dot: "bg-hv-green",
    badge: "bg-hv-green-soft text-hv-green",
    band: "bg-hv-green-soft text-hv-green",
  },
  {
    key: "terminated",
    label: "Terminated",
    description: "Ended before completion.",
    statuses: ["terminated"],
    dot: "bg-hv-red",
    badge: "bg-hv-red-soft text-hv-red",
    band: "bg-hv-red-soft text-hv-red",
  },
  {
    key: "other",
    label: "Other documents",
    description: "Documents without a recognised status.",
    statuses: [],
    dot: "bg-hv-muted",
    badge: "bg-hv-chip text-hv-sub",
    band: "bg-hv-chip text-hv-sub",
  },
];

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  sent_for_review: "In review",
  in_negotiation: "Negotiating",
  locked: "Locked",
  active: "Active",
  completed: "Completed",
  terminated: "Terminated",
};

export function getStage(status?: string): StageMeta {
  return STAGES.find((s) => status && s.statuses.includes(status)) ?? STAGES[STAGES.length - 1];
}

export function getStatusLabel(status?: string): string {
  if (!status) return "Unknown";
  return STATUS_LABELS[status] ?? status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function getContractHref(id: string, status?: string): string {
  const stage = getStage(status).key;
  if (stage === "draft") return `/dashboard/mycontracts/draft/${id}`;
  if (stage === "negotiation") return `/dashboard/mycontracts/negotiate/${id}`;
  if (stage === "active") return `/dashboard/mycontracts/onprogress/${id}`;
  return `/dashboard/mycontracts/other/${id}`;
}

// Locale for formatDate in the browser; set from the user's preferences by PreferencesProvider.
let displayLocale: string | undefined;
export function setDisplayLocale(locale: string | undefined) {
  displayLocale = locale;
}

/** Formats a date-ish value as "Mar 4, 2026" (in the given or display locale), or null if missing/invalid. */
export function formatDate(value?: string | Date | null, locale?: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(locale ?? displayLocale, { month: "short", day: "numeric", year: "numeric" });
}

/** Whole days from today until the given date (negative when past), or null if invalid. */
export function daysUntil(value?: string | Date | null): number | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - startOfToday.getTime()) / 86_400_000);
}

/** "today", "yesterday", "3 days ago", or a date for anything older than a month. */
export function timeAgo(value?: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return formatDate(d);
}

export function initials(name?: string): string {
  // Ignore anything in brackets ("Niranjan (Contractor)") and non-letters, so we never show "N(".
  const words = (name ?? "")
    .replace(/\(.*?\)/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
