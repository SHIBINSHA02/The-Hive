import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import { getContractAndRole } from "@/lib/contractAuth";
import { renewContract } from "@/lib/renewContract";
import { notifyParties } from "@/lib/contractNotify";
import Contract from "@/db/models/Contract";

/**
 * POST /api/contracts/[id]/renew
 *   { startDate?, deadline?, partyB_Email?, message?, sendNow? }
 * Either party, from an active, completed or terminated contract. Creates a NEW contract linked to
 * this one (see lib/renewContract.ts); this contract keeps its status. Returns { id, status }.
 * 409 with { existing } when a renewal is already in progress.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const found = await getContractAndRole(id, clerkId);
    if (!found) return NextResponse.json({ error: "Contract not found" }, { status: 404 });

    await connectDB();
    const body = await req.json().catch(() => ({}));
    const me = await currentUser();
    const result = await renewContract(
      found.contract._id,
      clerkId,
      {
        startDate: typeof body.startDate === "string" ? body.startDate : undefined,
        deadline: typeof body.deadline === "string" ? body.deadline : undefined,
        partyB_Email: typeof body.partyB_Email === "string" ? body.partyB_Email : undefined,
        message: typeof body.message === "string" ? body.message : undefined,
        sendNow: body.sendNow === true,
      },
      me?.emailAddresses.map((e) => e.emailAddress) ?? [],
      found.role === "owner" ? "owner" : "partyB"
    );

    if (!result.ok) {
      return NextResponse.json({ error: result.error, existing: result.existing }, { status: result.httpStatus ?? 400 });
    }

    if (result.contractStatus !== "draft") {
      const created = await Contract.findById(result.id).select("ownerId partyB_ClerkId").lean();
      if (created) await notifyParties(created);
    }
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("Renewal Error:", err);
    return NextResponse.json({ error: "Couldn't renew the contract." }, { status: 500 });
  }
}
