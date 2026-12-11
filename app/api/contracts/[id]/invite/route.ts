import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import Contract from "@/db/models/Contract";
import { getContractAndRole } from "@/lib/contractAuth";
import { sendForReview, sideOf } from "@/lib/contractLifecycle";
import { notifyParties } from "@/lib/contractNotify";

/**
 * POST /api/contracts/[id]/invite  { email }
 * Sends a draft to the other party for review (draft → sent_for_review). Owner only.
 * The rules and the lifecycle entry live in lib/contractLifecycle.ts (sendForReview).
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const exists = await getContractAndRole(id, clerkId);
    if (!exists) return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    if (sideOf(exists.role) !== "owner") {
      return NextResponse.json({ error: "Only the contract owner can send it for review." }, { status: 403 });
    }

    await connectDB();
    const doc = await Contract.findById(exists.contract._id);
    if (!doc) return NextResponse.json({ error: "Contract not found" }, { status: 404 });

    const me = await currentUser();
    const myEmails = me?.emailAddresses.map((e) => e.emailAddress) ?? [];
    const result = sendForReview(doc as never, String(body.email ?? ""), clerkId, myEmails);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

    await doc.save();
    await notifyParties(doc);

    return NextResponse.json({
      message: "Invitation sent successfully",
      status: doc.contractStatus,
      partyB_Email: doc.partyB_Email,
    });
  } catch (error) {
    console.error("Invite Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
