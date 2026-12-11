import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/db";
import Contract from "@/db/models/Contract";
import Financial from "@/db/models/Finance";
import User from "@/db/models/User";
import { getContractAndRole } from "@/lib/contractAuth";
import { canDo, isClosed, otherSide, sideOf, transition, buildTimeline, RENEWABLE } from "@/lib/contractLifecycle";
import { notifyParties } from "@/lib/contractNotify";
import { appendVersion, normalizeVersions } from "@/lib/contractVersions";
import { counterpartyEmail } from "@/lib/contractParty";

export const dynamic = "force-dynamic";
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  const { userId: clerkId } = await auth();
  if (!clerkId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const result = await getContractAndRole(id, clerkId);
  if (!result)
    return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Safety: If this is Party B and we haven't linked their Clerk ID yet, do it now
  if (result.role === "partyB" && !result.contract.partyB_ClerkId) {
    const idFilter = mongoose.Types.ObjectId.isValid(id) 
      ? { $or: [{ _id: id }, { contractId: id }] }
      : { contractId: id };
    await Contract.findOneAndUpdate(idFilter, { $set: { partyB_ClerkId: clerkId } });
  }

  // result now includes 'owner' in the role union
  const { contract, role, userRoles } = result;

  const client = (contract as any).client as { name?: string } | undefined;
  const contractor = (contract as any).contractor as { name?: string } | undefined;

  const clientName: string | undefined = client?.name;
  const contractorName: string | undefined = contractor?.name;

  // Names of the two negotiating sides: the owner (sender) and Party B (the invited person).
  const c = contract as any;
  const ownerUser = await User.findOne({ clerkId: c.ownerId });
  const partyBUser = c.partyB_ClerkId ? await User.findOne({ clerkId: c.partyB_ClerkId }) : null;
  const ownerName: string = ownerUser?.name || ownerUser?.email || clientName || "Owner";
  const partyBName: string = partyBUser?.name || c.partyB_Email || contractorName || "Other party";

  const counterpartyName =
    role === "owner"
      ? partyBName
      : role === "partyB"
      ? ownerName
      : role === "client"
      ? contractorName
      : clientName;

  // Version history as full snapshots, oldest first. Authors are sent as sides, not Clerk IDs.
  const authorOf = (by?: string) =>
    by === "SYSTEM_AGREEMENT" ? "both" : by && by === c.ownerId ? "owner" : by && by === c.partyB_ClerkId ? "partyB" : undefined;
  const versions = normalizeVersions(c.versionHistory, c.contractContent ?? "", c.createdAt).map((v) => ({
    revision: v.revision,
    content: v.content,
    action: v.action,
    message: v.message,
    updatedAt: v.updatedAt ? new Date(v.updatedAt).toISOString() : null,
    author: authorOf(v.updatedBy),
  }));

  // Renewal links (a renewal is its own contract). The other party only sees links to contracts
  // they're part of, and never the owner's unsent drafts.
  const viewer = await User.findOne({ clerkId });
  const viewerEmail = viewer?.email?.toLowerCase();
  const linkIds = [c.renewedFrom, ...(c.renewedTo ?? [])].filter(Boolean);
  const linked = linkIds.length
    ? await Contract.find({ _id: { $in: linkIds } }).select("ownerId contractTitle contractStatus partyB_ClerkId partyB_Email startDate deadline").lean()
    : [];
  // Show a linked contract only to its parties, and a draft only to its owner (either side can renew).
  const visible = (l: any) =>
    l.ownerId === clerkId ||
    (l.contractStatus !== "draft" && (l.partyB_ClerkId === clerkId || (!!viewerEmail && l.partyB_Email?.toLowerCase() === viewerEmail)));
  const linkOf = (l: any) => ({
    id: String(l._id),
    title: l.contractTitle,
    status: l.contractStatus,
    startDate: l.startDate ? new Date(l.startDate).toISOString() : null,
    deadline: l.deadline ? new Date(l.deadline).toISOString() : null,
  });
  const renewedFrom = linked.find((l: any) => c.renewedFrom && String(l._id) === String(c.renewedFrom));
  const renewedTo = linked.filter((l: any) => (c.renewedTo ?? []).some((r: any) => String(r) === String(l._id)));

  const formattedContract = {
    _id: (contract as any)._id?.toString?.() ?? (contract as any)._id,
    contractId: (contract as any).contractId,
    contractTitle: (contract as any).contractTitle,
    companyName: (contract as any).companyName,
    companyLogoUrl: (contract as any).companyLogoUrl,
    bgImageUrl: (contract as any).bgImageUrl,
    description: (contract as any).description,
    summary: (contract as any).summary,
    startDate: (contract as any).startDate
      ? new Date((contract as any).startDate).toISOString()
      : new Date().toISOString(),
    deadline: (contract as any).deadline
      ? new Date((contract as any).deadline).toISOString()
      : new Date().toISOString(),
    progress: (contract as any).progress ?? 0,
    contractStatus: ((contract as any).contractStatus === "pending" || !(contract as any).contractStatus) 
      ? "draft" 
      : (contract as any).contractStatus,
    partyB_Email: (contract as any).partyB_Email,
    clauses: (contract as any).clauses ?? [],
    keypoints: (contract as any).keypoints ?? [],
    contractContent: (contract as any).contractContent ?? "",
    contractType: (contract as any).contractType ?? null,
    ownerSigned: (contract as any).ownerSigned ?? false,
    partyBSigned: (contract as any).partyBSigned ?? false,
    ownerAgreed: (contract as any).ownerAgreed ?? false,
    partyBAgreed: (contract as any).partyBAgreed ?? false,
    ownerRequestedTermination: (contract as any).ownerRequestedTermination ?? false,
    partyBRequestedTermination: (contract as any).partyBRequestedTermination ?? false,
    currentTurn: (contract as any).currentTurn ?? "owner",
    // LECTURE: Add this line to send the backup snapshots to the browser!
    versionHistory: (contract as any).versionHistory ?? [],
    versions,
    viewerRole: role,
    // Lifecycle: every step so far, renewal links, and what can happen next.
    timeline: buildTimeline(c, c.previousPartyB_ClerkId),
    renewedFrom: renewedFrom && visible(renewedFrom) ? linkOf(renewedFrom) : null,
    renewedTo: renewedTo.filter(visible).map(linkOf),
    canRenew: !!role && canDo(c, "renew", sideOf(role)).ok,
    canDelete: role === "owner" && canDo(c, "delete", "owner").ok,
    ownerRequestedCompletion: c.ownerRequestedCompletion ?? false,
    partyBRequestedCompletion: c.partyBRequestedCompletion ?? false,
    // Who to renew with by default: the other side of this contract.
    renewPartyEmail: RENEWABLE.includes(c.contractStatus) ? (role === "owner" ? await counterpartyEmail(c) : ownerUser?.email ?? null) : null,
    terminatedAt: c.terminatedAt ? new Date(c.terminatedAt).toISOString() : null,
    // Who walked away before the deal started, and why (from the lifecycle log).
    exit: (() => {
      const e = [...(c.lifecycle ?? [])].reverse().find((x: any) => x.type === "end_negotiation");
      if (!e) return null;
      const by = e.by === c.ownerId ? "owner" : "partyB";
      return { by, reason: e.note ?? null, at: e.at ? new Date(e.at).toISOString() : null };
    })(),
    completedAt: c.completedAt ? new Date(c.completedAt).toISOString() : null,
    ownerName,
    partyBName,
    clientName,
    contractorName,
    counterpartyName,
  };

  const finalContract = {
    ...formattedContract,
    ownerEmail: ownerUser?.email || "Unknown",
  };

  const finance = await Financial.findOne({ contract: contract._id });

  return NextResponse.json({ contract: finalContract, finance, role, userRoles });
}

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  // Nothing in the app replaces a whole contract; PUT goes through the same rules as PATCH.
  return PATCH(req, context);
}

// Fields the browser may never set: status, turn, approvals, history and links change only through
// the lifecycle routes (invite, agree, reject, cancel, terminate, request-*, renew).
const PROTECTED = [
  "_id", "ownerId", "contractId", "client", "contractor", "conversationId",
  "contractStatus", "currentTurn", "versionHistory", "lifecycle",
  "ownerAgreed", "partyBAgreed", "ownerSigned", "partyBSigned",
  "ownerRequestedTermination", "partyBRequestedTermination", "ownerRequestedCompletion", "partyBRequestedCompletion",
  "partyB_ClerkId", "previousPartyB_Email", "previousPartyB_ClerkId",
  "terminatedAt", "completedAt", "renewedFrom", "renewedTo", "embeddings", "createdAt", "updatedAt",
];
// Cosmetic fields the owner may change at any open stage without it counting as a proposal.
const COSMETIC = ["companyLogoUrl", "bgImageUrl"];

/**
 * PATCH /api/contracts/[id]
 *   Draft: the owner edits anything (text, details, payments, the other party's email).
 *   In review / negotiating: the side whose turn it is proposes changes to the text and payments;
 *     the turn passes to the other side and both approvals reset. Optional { message } note.
 *   Locked / active: terms are fixed. Completed / terminated: read-only.
 *   The owner may change the logo or background at any open stage.
 */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { userId: clerkId } = await auth();
  if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const exists = await getContractAndRole(id, clerkId);
  if (!exists) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await connectDB();
  const doc = await Contract.findById(exists.contract._id);
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const message: string | undefined = typeof body.message === "string" ? body.message : undefined;
  const { finance, ...rest } = body as Record<string, unknown> & { finance?: any };
  delete rest.message;
  for (const k of PROTECTED) delete rest[k];

  const side = sideOf(exists.role);
  const status = doc.contractStatus;
  if (isClosed(status)) {
    return NextResponse.json(
      { error: `This contract is ${status} and can't be changed.${side === "owner" ? " Renew it to start a new contract." : ""}` },
      { status: 409 }
    );
  }

  const keys = Object.keys(rest);
  const onlyCosmetic = !finance && keys.length > 0 && keys.every((k) => COSMETIC.includes(k));

  if (onlyCosmetic) {
    if (side !== "owner") return NextResponse.json({ error: "Only the contract owner can change the logo." }, { status: 403 });
    for (const k of keys) doc.set(k, rest[k]);
    await doc.save();
    return NextResponse.json(doc);
  }

  // Everything else changes the terms.
  const isDraft = status === "draft";
  const allowed = canDo(doc, isDraft ? "edit_draft" : "propose", side);
  if (!allowed.ok) {
    const error = ["locked", "active"].includes(status) ? "The terms are fixed now. They can't be edited." : allowed.error;
    return NextResponse.json({ error }, { status: allowed.status });
  }
  // During negotiation only the text and payments are negotiated; details stay as they were sent.
  const editable = isDraft ? keys : keys.filter((k) => k === "contractContent");

  if (finance) {
    const milestones = Array.isArray(finance.milestones) ? finance.milestones : [];
    const paidAmt = milestones.filter((m: any) => m.isPaid).reduce((acc: number, m: any) => acc + Number(m.amount), 0);
    const totalAmt = Number(finance.totalAmount) || 0;
    await Financial.findOneAndUpdate(
      { contract: doc._id },
      {
        $set: {
          contract: doc._id,
          client: doc.client,
          contractor: doc.contractor,
          financialId: `FIN-${doc._id}`,
          totalAmount: totalAmt,
          currency: finance.currency || "USD",
          paidAmount: paidAmt,
          dueAmount: totalAmt - paidAmt,
          milestones,
        },
      },
      { upsert: true, new: true }
    );
  }

  for (const k of editable) {
    if (k === "contractContent") continue;
    doc.set(k, rest[k]);
  }

  const newText = typeof rest.contractContent === "string" ? rest.contractContent : undefined;
  const textChanged = newText !== undefined && newText !== (doc.contractContent ?? "");
  const termsChanged = textChanged || !!finance;

  if (textChanged) {
    doc.versionHistory = appendVersion(
      doc.versionHistory as never,
      doc.contractContent ?? "",
      { content: newText!, updatedBy: clerkId, action: isDraft ? "edited" : "proposed_edit", message },
      (doc as unknown as { createdAt?: Date }).createdAt
    ) as never;
    doc.contractContent = newText!;
  }

  if (!isDraft && termsChanged) {
    // A proposal: the proposer stands behind their version (counts as their approval), the other
    // side's approval resets, and the other side gets the turn.
    doc.ownerAgreed = side === "owner";
    doc.partyBAgreed = side === "partyB";
    doc.currentTurn = otherSide(side);
    transition(doc as never, "propose", clerkId, {
      to: "in_negotiation",
      note: [textChanged ? "text" : null, finance ? "payments" : null].filter(Boolean).join(" and ") + " changed",
    });
  }

  await doc.save();
  if (!isDraft && termsChanged) await notifyParties(doc);
  return NextResponse.json(doc);
}

/**
 * DELETE /api/contracts/[id]
 * The owner can delete a draft, or a terminated contract that isn't part of a renewal chain.
 * Active and completed contracts are records and are never deleted.
 */
export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { userId: clerkId } = await auth();
  if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const result = await getContractAndRole(id, clerkId);
  if (!result) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const allowed = canDo(result.contract as never, "delete", sideOf(result.role));
  if (!allowed.ok) return NextResponse.json({ error: allowed.error }, { status: allowed.status });

  await connectDB();
  const internalId = result.contract._id;
  await Financial.deleteOne({ contract: internalId });
  await Contract.findByIdAndDelete(internalId);
  return NextResponse.json({ success: true });
}
