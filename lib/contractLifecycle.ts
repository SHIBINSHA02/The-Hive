// lib/contractLifecycle.ts
// The contract lifecycle in one place: which actions are allowed in which status, by which side,
// and a log of every status change on the contract itself (Contract.lifecycle).
//
//   draft ──send──▶ sent_for_review ──propose──▶ in_negotiation ⟲ propose / reject
//     ▲                 │  │                          │
//     └────withdraw─────┘  └───────approve (both)─────┴──▶ active ──complete (both)──▶ completed
//                 exit deal ──▶ terminated ◀──terminate (both)── active
//   (legacy: in_negotiation ──lock──▶ locked ──sign──▶ active)
//
// completed / terminated are CLOSED: read-only and never reopened. Renewing (owner; from active,
// completed or terminated) creates a NEW contract linked to the old one (renewedFrom / renewedTo).
//
// Pure except for the mutating helpers (transition, sendForReview), which change a Mongoose doc in
// memory; callers save it.

export type ContractStatus = "draft" | "sent_for_review" | "in_negotiation" | "locked" | "active" | "completed" | "terminated";
export type Side = "owner" | "partyB";

/** Things a person can try to do to a contract. */
export type LifecycleAction =
  | "edit_draft"
  | "send"
  | "withdraw"
  | "propose"
  | "approve"
  | "reject"
  | "lock"
  | "sign"
  | "end_negotiation"
  | "request_termination"
  | "request_completion"
  | "renew"
  | "delete";

/** Entries in the lifecycle log. */
export type LifecycleEventType =
  | "created"
  | "renewed_from"
  | "send"
  | "withdraw"
  | "propose"
  | "reject"
  | "withdraw_approval"
  | "approve"
  | "lock"
  | "sign"
  | "activate"
  | "end_negotiation"
  | "request_termination"
  | "terminate"
  | "request_completion"
  | "complete"
  | "renew";

export interface LifecycleEntry {
  type: LifecycleEventType;
  at: Date;
  /** Clerk ID of who did it, or "system". */
  by: string;
  from?: string;
  to?: string;
  note?: string;
  /** A related contract (the renewal, or the one this renews). */
  ref?: unknown;
}

export const CLOSED_STATUSES: ContractStatus[] = ["completed", "terminated"];
export const NEGOTIATING: ContractStatus[] = ["sent_for_review", "in_negotiation", "locked"];
export const RENEWABLE: ContractStatus[] = ["active", "completed", "terminated"];

export const isClosed = (status?: string) => CLOSED_STATUSES.includes(status as ContractStatus);

/** The negotiating side of a role from getContractAndRole: everyone who isn't the owner is Party B. */
export const sideOf = (role?: string): Side => (role === "owner" ? "owner" : "partyB");
export const otherSide = (side: Side): Side => (side === "owner" ? "partyB" : "owner");

const RULES: Record<LifecycleAction, { from: ContractStatus[]; who: Side | "either"; label: string }> = {
  edit_draft: { from: ["draft"], who: "owner", label: "edit this draft" },
  send: { from: ["draft"], who: "owner", label: "send it for review" },
  withdraw: { from: ["sent_for_review", "in_negotiation"], who: "owner", label: "withdraw it" },
  propose: { from: ["sent_for_review", "in_negotiation"], who: "either", label: "propose changes" },
  approve: { from: ["sent_for_review", "in_negotiation"], who: "either", label: "approve it" },
  reject: { from: ["sent_for_review", "in_negotiation", "locked"], who: "either", label: "reject it" },
  lock: { from: ["sent_for_review", "in_negotiation"], who: "owner", label: "lock it" },
  sign: { from: ["locked"], who: "partyB", label: "sign it" },
  end_negotiation: { from: ["sent_for_review", "in_negotiation", "locked"], who: "either", label: "exit the deal" },
  request_termination: { from: ["active"], who: "either", label: "end it" },
  request_completion: { from: ["active"], who: "either", label: "mark it complete" },
  renew: { from: RENEWABLE, who: "either", label: "renew it" },
  delete: { from: ["draft", "terminated"], who: "owner", label: "delete it" },
};

const STATUS_WORDS: Record<string, string> = {
  draft: "a draft",
  sent_for_review: "in review",
  in_negotiation: "in negotiation",
  locked: "locked for signing",
  active: "active",
  completed: "completed",
  terminated: "terminated",
};

type ContractLike = {
  contractStatus?: string;
  currentTurn?: string;
  ownerAgreed?: boolean;
  partyBAgreed?: boolean;
  renewedTo?: unknown[];
  renewedFrom?: unknown;
};

/** ok, or why not (error) with the HTTP status to answer with. Flat because the project's TS config isn't strict. */
export type Check = { ok: boolean; error?: string; status?: number };

/** Is this side allowed to do this now? Returns a message for the person when not. */
export function canDo(contract: ContractLike, action: LifecycleAction, side: Side): Check {
  const rule = RULES[action];
  const status = (contract.contractStatus || "draft") as ContractStatus;

  if (!rule.from.includes(status)) {
    const why = isClosed(status)
      ? `This contract is ${STATUS_WORDS[status]} and can't be changed.${action !== "renew" ? " Renew it to start a new contract." : ""}`
      : `You can't ${rule.label} while the contract is ${STATUS_WORDS[status] ?? status}.`;
    return { ok: false, error: why, status: 409 };
  }
  if (rule.who !== "either" && rule.who !== side) {
    return { ok: false, error: `Only the ${rule.who === "owner" ? "contract owner" : "other party"} can ${rule.label}.`, status: 403 };
  }

  switch (action) {
    case "propose":
      if (contract.currentTurn && contract.currentTurn !== side) {
        return { ok: false, error: "It isn't your turn. You can edit when the other party sends it back.", status: 409 };
      }
      break;
    case "approve":
      if (side === "owner" ? contract.ownerAgreed : contract.partyBAgreed) {
        return { ok: false, error: "You've already approved this version.", status: 409 };
      }
      break;
    case "withdraw":
      if (contract.partyBAgreed) {
        return { ok: false, error: "The other party has already approved it, so it can't be withdrawn. Exit the deal instead.", status: 409 };
      }
      break;
    case "delete":
      if (status === "terminated" && (contract.renewedTo?.length || contract.renewedFrom)) {
        return { ok: false, error: "This contract is part of a renewal chain, so it's kept as a record.", status: 409 };
      }
      break;
  }
  return { ok: true };
}

type Doc = ContractLike & {
  contractStatus: string;
  lifecycle?: LifecycleEntry[];
  set?: (path: string, value: unknown) => void;
};

/**
 * Records a lifecycle event and, when `to` is given, moves the contract to that status.
 * The entry keeps the status before and after, so the log reads as a history of the contract.
 */
export function transition(doc: Doc, type: LifecycleEventType, by: string, opts: { to?: ContractStatus; note?: string; ref?: unknown } = {}) {
  const from = doc.contractStatus;
  if (opts.to) doc.contractStatus = opts.to;
  const entry: LifecycleEntry = { type, at: new Date(), by, from, to: doc.contractStatus };
  if (opts.note) entry.note = opts.note.slice(0, 500);
  if (opts.ref) entry.ref = opts.ref;
  if (!doc.lifecycle) doc.lifecycle = [];
  doc.lifecycle.push(entry);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Sends a draft to the other party: sets their email, puts it in review, and hands them the turn.
 * Sending counts as the owner's approval of this version (as it always has).
 */
export function sendForReview(
  doc: Doc & { partyB_Email?: string; ownerAgreed: boolean; partyBAgreed: boolean; currentTurn: string },
  email: string,
  by: string,
  ownerEmails: string[] = []
): Check {
  const clean = (email || "").toLowerCase().trim();
  if (!EMAIL.test(clean)) return { ok: false, error: "Add a valid email for the other party.", status: 400 };
  if (ownerEmails.map((e) => e.toLowerCase().trim()).includes(clean)) {
    return { ok: false, error: "You can't send a contract to yourself. Use the other party's email.", status: 400 };
  }
  const allowed = canDo(doc, "send", "owner");
  if (!allowed.ok) return allowed;
  doc.partyB_Email = clean;
  doc.ownerAgreed = true;
  doc.partyBAgreed = false;
  doc.currentTurn = "partyB";
  transition(doc, "send", by, { to: "sent_for_review", note: `Sent to ${clean}` });
  return { ok: true };
}

/* ------------------------------------------------------------------------------------------------
 * Timeline for the UI
 * ---------------------------------------------------------------------------------------------- */

export interface TimelineItem {
  type: LifecycleEventType;
  at: string | null;
  /** Which side did it ("system" for automatic steps); missing if unknown. */
  by?: Side | "system";
  from?: string;
  to?: string;
  note?: string;
  ref?: string;
}

type TimelineSource = ContractLike & {
  ownerId?: string;
  partyB_ClerkId?: string;
  createdAt?: Date | string;
  terminatedAt?: Date | string;
  completedAt?: Date | string;
  lifecycle?: LifecycleEntry[];
  versionHistory?: { action?: string; updatedBy?: string; updatedAt?: Date | string }[];
};

/**
 * The contract's history as a list of steps, oldest first. Contracts from before the lifecycle log
 * get a best-effort history rebuilt from their creation date, version history and status.
 */
export function buildTimeline(c: TimelineSource, previousPartyB?: string): TimelineItem[] {
  const sideBy = (by?: string): TimelineItem["by"] =>
    by === "system" || by === "SYSTEM_AGREEMENT" ? "system" : by && by === c.ownerId ? "owner" : by && (by === c.partyB_ClerkId || by === previousPartyB) ? "partyB" : undefined;
  const iso = (d?: Date | string) => (d ? new Date(d).toISOString() : null);

  const logged: TimelineItem[] = (c.lifecycle ?? []).map((e) => ({
    type: e.type,
    at: iso(e.at),
    by: sideBy(e.by),
    from: e.from,
    to: e.to,
    note: e.note,
    ref: e.ref ? String(e.ref) : undefined,
  }));
  // The log covers the whole life when it starts at the beginning.
  if (logged[0] && (logged[0].type === "created" || logged[0].type === "renewed_from")) return logged;

  // Otherwise the log started later (contracts made before it existed, or created without a
  // "created" entry): rebuild what happened before the first logged step, then add the log.
  const cutoff = logged[0]?.at ? new Date(logged[0].at).getTime() : Infinity;
  const status = (logged[0]?.from as ContractStatus | undefined) || c.contractStatus || "draft";
  const items: TimelineItem[] = [{ type: "created", at: iso(c.createdAt), by: "owner" }];
  if (status !== "draft") items.push({ type: "send", at: null, by: "owner" });
  for (const v of c.versionHistory ?? []) {
    if (v.updatedAt && new Date(v.updatedAt).getTime() >= cutoff) continue;
    if (v.action === "proposed_edit") items.push({ type: "propose", at: iso(v.updatedAt), by: sideBy(v.updatedBy) });
    else if (v.action === "reverted") items.push({ type: "reject", at: iso(v.updatedAt), by: sideBy(v.updatedBy) });
    else if (v.action === "accepted") items.push({ type: "activate", at: iso(v.updatedAt), by: "system" });
  }
  if (["active", "completed"].includes(status) && !items.some((i) => i.type === "activate")) items.push({ type: "activate", at: null, by: "system" });
  if (status === "completed") items.push({ type: "complete", at: iso(c.completedAt), by: "system" });
  if (status === "terminated") items.push({ type: "terminate", at: iso(c.terminatedAt), by: undefined });
  return [...items, ...logged];
}
