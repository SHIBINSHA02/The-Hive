import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import Contract from "@/db/models/Contract";
import { getContractAndRole } from "@/lib/contractAuth";
import { appendVersion, normalizeVersions } from "@/lib/contractVersions";
import { canDo, otherSide, sideOf, transition } from "@/lib/contractLifecycle";
import { notifyParties } from "@/lib/contractNotify";

/**
 * POST /api/contracts/[id]/reject
 * Two cases:
 *   - On your turn, with a proposal from the other side: the text goes back to the version before
 *     it (as a new "reverted" version, so nothing is lost) and it's their turn again.
 *   - Otherwise (e.g. you approved and changed your mind): your approval is withdrawn and you get
 *     the turn so you can edit.
 * Both approvals are cleared either way; a locked contract goes back to negotiation.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const authResult = await getContractAndRole(id, clerkId);
    if (!authResult) return NextResponse.json({ error: "Contract not found or access denied" }, { status: 404 });

    await connectDB();
    const doc = await Contract.findById(authResult.contract._id);
    if (!doc) return NextResponse.json({ error: "Contract not found" }, { status: 404 });

    const side = sideOf(authResult.role);
    const allowed = canDo(doc, "reject", side);
    if (!allowed.ok) return NextResponse.json({ error: allowed.error }, { status: allowed.status });

    doc.ownerSigned = false;
    doc.partyBSigned = false;

    const createdAt = (doc as unknown as { createdAt?: Date }).createdAt;
    const versions = normalizeVersions(doc.versionHistory as never, doc.contractContent || "", createdAt);
    const latest = versions[versions.length - 1];
    const parent = versions[versions.length - 2];
    const isMyTurn = doc.currentTurn === side;
    const nextStatus = doc.contractStatus === "locked" ? "in_negotiation" : doc.contractStatus;

    let message: string;
    if (isMyTurn && latest?.action === "proposed_edit" && latest.updatedBy !== clerkId && parent) {
      doc.contractContent = parent.content;
      doc.versionHistory = appendVersion(
        doc.versionHistory as never,
        latest.content,
        { content: parent.content, updatedBy: clerkId, action: "reverted", message: `Rejected the changes in version ${latest.revision}` },
        createdAt
      ) as never;
      // Restoring the earlier version means standing behind it: it counts as the rejecter's approval.
      doc.ownerAgreed = side === "owner";
      doc.partyBAgreed = side === "partyB";
      doc.currentTurn = otherSide(side);
      transition(doc as never, "reject", clerkId, {
        to: nextStatus as never,
        note: `Rejected version ${latest.revision}; the text is back to version ${parent.revision}.`,
      });
      message = `Changes rejected. The text is back to version ${parent.revision} and it's their turn.`;
    } else {
      // Only my approval is taken back; the other side's stays.
      if (side === "owner") doc.ownerAgreed = false;
      else doc.partyBAgreed = false;
      doc.currentTurn = side;
      transition(doc as never, "withdraw_approval", clerkId, { to: nextStatus as never });
      message = "Approval withdrawn. It's your turn: edit the text or approve again.";
    }

    await doc.save();
    await notifyParties(doc);

    return NextResponse.json({ success: true, message, status: doc.contractStatus, currentTurn: doc.currentTurn });
  } catch (error) {
    console.error("Reject Contract Action Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
