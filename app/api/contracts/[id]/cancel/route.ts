import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import Contract from "@/db/models/Contract";
import { getContractAndRole } from "@/lib/contractAuth";
import { canDo, sideOf, transition } from "@/lib/contractLifecycle";
import { notifyParties } from "@/lib/contractNotify";

/**
 * POST /api/contracts/[id]/cancel
 *   Owner, before the other party has approved: withdraws the request (back to draft). The
 *   withdrawal is logged, so the contract's history shows it was sent and taken back.
 *   Anyone who has approved: withdraws their approval (a locked contract returns to negotiation).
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
    let message: string;

    if (side === "owner" && canDo(doc, "withdraw", side).ok) {
      doc.ownerAgreed = false;
      doc.partyBAgreed = false;
      doc.ownerSigned = false;
      doc.partyBSigned = false;
      doc.currentTurn = "owner";
      transition(doc as never, "withdraw", clerkId, { to: "draft" });
      message = "Request withdrawn. The contract is back in your drafts.";
    } else {
      const agreed = side === "owner" ? doc.ownerAgreed : doc.partyBAgreed;
      const reject = canDo(doc, "reject", side); // same statuses as withdrawing an approval
      if (!reject.ok) return NextResponse.json({ error: reject.error }, { status: reject.status });
      if (!agreed) return NextResponse.json({ error: "You haven't approved this contract, so there's nothing to withdraw." }, { status: 400 });

      if (side === "owner") doc.ownerAgreed = false;
      else doc.partyBAgreed = false;
      doc.ownerSigned = false;
      doc.partyBSigned = false;
      transition(doc as never, "withdraw_approval", clerkId, {
        to: doc.contractStatus === "locked" ? "in_negotiation" : undefined,
      });
      message = "Your approval has been withdrawn.";
    }

    await doc.save();
    await notifyParties(doc);

    return NextResponse.json({ success: true, message, status: doc.contractStatus });
  } catch (error) {
    console.error("Cancel Contract Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
