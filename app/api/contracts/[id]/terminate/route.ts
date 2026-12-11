import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import Contract from "@/db/models/Contract";
import { getContractAndRole } from "@/lib/contractAuth";
import { canDo, sideOf, transition } from "@/lib/contractLifecycle";
import { notifyParties } from "@/lib/contractNotify";

/**
 * POST /api/contracts/[id]/terminate   { reason? }
 * EXIT THE DEAL before it starts (in review, negotiating or locked): either party can walk away.
 * The contract becomes terminated (closed for good) and stays in both parties' histories, with who
 * exited and why. Either party can renew it later as a new contract.
 * An ACTIVE contract can't be ended alone: use /request-termination (both parties must agree).
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const result = await getContractAndRole(id, clerkId);
    if (!result) return NextResponse.json({ error: "Contract not found" }, { status: 404 });

    await connectDB();
    const doc = await Contract.findById(result.contract._id);
    if (!doc) return NextResponse.json({ error: "Contract not found" }, { status: 404 });

    const side = sideOf(result.role);
    const allowed = canDo(doc, "end_negotiation", side);
    if (!allowed.ok) {
      const error = doc.contractStatus === "active" ? "An active contract ends only when both parties agree. Ask to end it instead." : allowed.error;
      return NextResponse.json({ error }, { status: allowed.status });
    }

    const body = await req.json().catch(() => ({}));
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";

    // Both parties stay linked: the closed contract remains in both histories.
    doc.ownerAgreed = false;
    doc.partyBAgreed = false;
    doc.terminatedAt = new Date();
    transition(doc as never, "end_negotiation", clerkId, { to: "terminated", note: reason || undefined });

    await doc.save();
    await notifyParties(doc);

    return NextResponse.json({ message: "You exited the deal", status: doc.contractStatus });
  } catch (error) {
    console.error("Terminate Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
