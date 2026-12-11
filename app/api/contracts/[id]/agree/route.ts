import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import Contract from "@/db/models/Contract";
import { getContractAndRole } from "@/lib/contractAuth";
import { appendVersion } from "@/lib/contractVersions";
import { canDo, sideOf, transition } from "@/lib/contractLifecycle";
import { notifyParties } from "@/lib/contractNotify";

/**
 * POST /api/contracts/[id]/agree
 * Approves the current version. When both sides have approved the same version the contract
 * becomes active, and that final text is saved as an "accepted" version.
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
    const allowed = canDo(doc, "approve", side);
    if (!allowed.ok) return NextResponse.json({ error: allowed.error }, { status: allowed.status });

    if (side === "owner") doc.ownerAgreed = true;
    else doc.partyBAgreed = true;
    transition(doc as never, "approve", clerkId);

    if (doc.ownerAgreed && doc.partyBAgreed) {
      doc.ownerSigned = true;
      doc.partyBSigned = true;
      doc.progress = 100; // finalized for execution (unchanged from before)
      doc.versionHistory = appendVersion(
        doc.versionHistory as never,
        doc.contractContent || "",
        { content: doc.contractContent || "", updatedBy: "SYSTEM_AGREEMENT", action: "accepted" },
        (doc as unknown as { createdAt?: Date }).createdAt
      ) as never;
      transition(doc as never, "activate", "system", { to: "active", note: "Both parties approved the same version." });
    }

    await doc.save();
    await notifyParties(doc);

    return NextResponse.json({
      success: true,
      status: doc.contractStatus,
      ownerAgreed: doc.ownerAgreed,
      partyBAgreed: doc.partyBAgreed,
      message: doc.contractStatus === "active" ? "Both parties approved. The contract is now active." : "Approved. Waiting for the other party.",
    });
  } catch (error) {
    console.error("Agree Contract Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
