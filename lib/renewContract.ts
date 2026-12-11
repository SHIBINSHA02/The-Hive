// lib/renewContract.ts
// Renewing = starting a NEW contract from an old one. The old contract is never reopened: it keeps
// its status (an active one runs until it completes or is terminated) and stays as a record.
// The new one starts its own lifecycle as a draft (or goes straight to review), linked both ways:
//   old.renewedTo[] ⇄ new.renewedFrom
import crypto from "crypto";
import mongoose from "mongoose";
import Contract from "@/db/models/Contract";
import Financial from "@/db/models/Finance";
import User from "@/db/models/User";
import { canDo, sendForReview, transition, NEGOTIATING } from "@/lib/contractLifecycle";
import { counterpartyEmail } from "@/lib/contractParty";

const DAY = 24 * 60 * 60 * 1000;

export interface RenewInput {
  startDate?: string;
  deadline?: string;
  partyB_Email?: string;
  message?: string;
  /** true: send it to the other party now; false: keep it as a draft to edit first. */
  sendNow?: boolean;
}

export type RenewResult = {
  ok: boolean;
  /** Success: the new contract and its status. */
  id?: string;
  contractStatus?: string;
  message?: string;
  /** Failure: why, the HTTP status, and the renewal already in progress if that's the reason. */
  error?: string;
  httpStatus?: number;
  existing?: { id: string; status: string };
};

export async function renewContract(
  sourceId: mongoose.Types.ObjectId | string,
  clerkId: string,
  input: RenewInput,
  ownerEmails: string[] = [],
  /** The renewer's side on the old contract (the route checks they're a party). Whoever renews owns the new one. */
  side: "owner" | "partyB" = "owner"
): Promise<RenewResult> {
  const source = await Contract.findById(sourceId);
  if (!source) return { ok: false, httpStatus: 404, error: "Contract not found" };
  if (side === "owner" && source.ownerId !== clerkId) return { ok: false, httpStatus: 403, error: "You're not a party to this contract." };

  const allowed = canDo(source, "renew", side);
  if (!allowed.ok) {
    return { ok: false, httpStatus: allowed.status, error: "Only active, completed or terminated contracts can be renewed." };
  }

  // One renewal at a time: finish (or delete) the one in progress first.
  if (source.renewedTo?.length) {
    const open = await Contract.findOne({ _id: { $in: source.renewedTo }, contractStatus: { $in: ["draft", ...NEGOTIATING] } })
      .select("contractStatus ownerId")
      .lean();
    if (open) {
      const mine = open.ownerId === clerkId;
      return {
        ok: false,
        httpStatus: 409,
        error: mine
          ? "A renewal of this contract is already in progress."
          : open.contractStatus === "draft"
            ? "The other party has already started a renewal. They'll send it to you for review."
            : "A renewal of this contract is already in progress. Find it in your contracts.",
        existing: mine || open.contractStatus !== "draft" ? { id: String(open._id), status: open.contractStatus } : undefined,
      };
    }
  }

  // ---- New term ----
  const oldStart = source.startDate ? new Date(source.startDate) : new Date();
  const oldLength = source.deadline ? Math.max(new Date(source.deadline).getTime() - oldStart.getTime(), DAY) : 30 * DAY;
  const start = input.startDate ? new Date(input.startDate) : new Date();
  const end = input.deadline ? new Date(input.deadline) : new Date(start.getTime() + oldLength);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return { ok: false, httpStatus: 400, error: "Those dates aren't valid." };
  if (end <= start) return { ok: false, httpStatus: 400, error: "The end date must be after the start date." };

  // Renew with the other side of the old contract unless told otherwise.
  const defaultEmail = side === "owner" ? await counterpartyEmail(source) : (await User.findOne({ clerkId: source.ownerId }).select("email").lean())?.email;
  const email = (input.partyB_Email?.trim().toLowerCase() || defaultEmail || "").trim().toLowerCase();
  if (input.sendNow && !email) return { ok: false, httpStatus: 400, error: "Add the other party's email to send it now, or save it as a draft." };

  const ref = String(source.contractId).slice(0, 8).toUpperCase();
  const note = input.message?.trim();
  const now = new Date();

  // ---- The new contract ----
  const renewal = new Contract({
    ownerId: clerkId,
    contractId: crypto.randomUUID(),
    contractTitle: source.contractTitle,
    companyName: source.companyName,
    companyLogoUrl: source.companyLogoUrl,
    bgImageUrl: source.bgImageUrl,
    description: source.description,
    summary: source.summary,
    clauses: source.clauses,
    keypoints: source.keypoints,
    contractType: source.contractType,
    contractContent: source.contractContent,
    startDate: start,
    deadline: end,
    progress: 0,
    client: source.client,
    contractor: source.contractor,
    contractStatus: "draft",
    currentTurn: "owner",
    partyB_Email: email || undefined,
    renewedFrom: source._id,
    versionHistory: [
      {
        revision: 1,
        updatedBy: clerkId,
        updatedAt: now,
        contentSnapshot: source.contractContent || "",
        action: "created",
        message: `Renewal of "${source.contractTitle}" (Ref ${ref})${note ? `. ${note}` : ""}`.slice(0, 500),
      },
    ],
    lifecycle: [],
  });
  transition(renewal as never, "renewed_from", clerkId, {
    note: `Renewal of "${source.contractTitle}" (Ref ${ref}): ${fmt(start)} – ${fmt(end)}${note ? `. ${note}` : ""}`,
    ref: source._id,
  });

  if (input.sendNow) {
    const sent = sendForReview(renewal as never, email, clerkId, ownerEmails);
    if (!sent.ok) return { ok: false, httpStatus: sent.status, error: sent.error };
  }

  // ---- Payments: same plan, nothing paid, due dates moved to the new term ----
  const oldFinance = await Financial.findOne({ contract: source._id }).lean();
  const shift = start.getTime() - oldStart.getTime();

  await renewal.save();
  try {
    if (oldFinance) {
      const milestones = (oldFinance.milestones ?? []).map((m) => ({
        title: m.title,
        amount: m.amount,
        dueDate: m.dueDate ? new Date(new Date(m.dueDate).getTime() + shift) : undefined,
        isPaid: false,
      }));
      const total = oldFinance.totalAmount || milestones.reduce((a, m) => a + (Number(m.amount) || 0), 0);
      await Financial.create({
        financialId: `FIN-${renewal._id}`,
        contract: renewal._id,
        client: renewal.client,
        contractor: renewal.contractor,
        totalAmount: total,
        paidAmount: 0,
        dueAmount: total,
        currency: oldFinance.currency || "USD",
        milestones,
        transactions: [],
        paymentStatus: "not_started",
      });
    }

    // ---- Link the old contract to its renewal (its status doesn't change) ----
    source.renewedTo = [...(source.renewedTo ?? []), renewal._id];
    transition(source as never, "renew", clerkId, {
      note: `Renewed as a new contract for ${fmt(start)} – ${fmt(end)}`,
      ref: renewal._id,
    });
    await source.save();
  } catch (err) {
    // Don't leave a half-made renewal behind.
    await Financial.deleteOne({ contract: renewal._id }).catch(() => {});
    await Contract.deleteOne({ _id: renewal._id }).catch(() => {});
    throw err;
  }

  return {
    ok: true,
    id: String(renewal._id),
    contractStatus: renewal.contractStatus,
    message: input.sendNow
      ? "Renewal created and sent for review."
      : "Renewal created as a draft. Edit it and send it when you're ready.",
  };
}

function fmt(d: Date) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
