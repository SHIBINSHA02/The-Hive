// lib/mutualRequest.ts
// Ending or completing an ACTIVE contract needs both parties: each side asks, and it happens when
// the second one does. Asking again withdraws your request. Shared by /request-termination and
// /request-completion.
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import Contract from "@/db/models/Contract";
import Financial from "@/db/models/Finance";
import { getContractAndRole } from "@/lib/contractAuth";
import { canDo, sideOf, transition } from "@/lib/contractLifecycle";
import { notifyParties } from "@/lib/contractNotify";

type Kind = "termination" | "completion";

const FIELDS = {
  termination: { owner: "ownerRequestedTermination", partyB: "partyBRequestedTermination", to: "terminated", stamp: "terminatedAt" },
  completion: { owner: "ownerRequestedCompletion", partyB: "partyBRequestedCompletion", to: "completed", stamp: "completedAt" },
} as const;

export async function handleMutualRequest(req: Request, id: string, kind: Kind) {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const result = await getContractAndRole(id, clerkId);
    if (!result) return NextResponse.json({ error: "Contract not found" }, { status: 404 });

    await connectDB();
    const doc = await Contract.findById(result.contract._id);
    if (!doc) return NextResponse.json({ error: "Contract not found" }, { status: 404 });

    const side = sideOf(result.role);
    const allowed = canDo(doc, kind === "termination" ? "request_termination" : "request_completion", side);
    if (!allowed.ok) return NextResponse.json({ error: allowed.error }, { status: allowed.status });

    const body = await req.json().catch(() => ({}));
    const f = FIELDS[kind];
    const d = doc as unknown as Record<string, unknown>;
    const mine = side === "owner" ? f.owner : f.partyB;
    const theirs = side === "owner" ? f.partyB : f.owner;

    // { withdraw: true } takes your request back.
    if (body.withdraw === true) {
      if (!d[mine]) return NextResponse.json({ error: "You haven't asked for this." }, { status: 400 });
      d[mine] = false;
      transition(doc as never, kind === "termination" ? "request_termination" : "request_completion", clerkId, { note: "Request withdrawn" });
      await doc.save();
      await notifyParties(doc);
      return NextResponse.json({ message: "Request withdrawn", status: doc.contractStatus });
    }

    if (d[mine]) return NextResponse.json({ error: "You've already asked. Waiting for the other party." }, { status: 409 });

    // A contract is completed only after every payment phase is paid (ending early has no such rule).
    if (kind === "completion") {
      const finance = (await Financial.findOne({ contract: doc._id }).lean()) as { milestones?: { isPaid?: boolean }[] } | null;
      const milestones = finance?.milestones ?? [];
      const due = milestones.filter((m) => !m.isPaid).length;
      if (due > 0) {
        return NextResponse.json(
          {
            error: `${due} of ${milestones.length} ${milestones.length === 1 ? "payment is" : "payments are"} still due. Mark every payment as paid before completing the contract.`,
          },
          { status: 409 },
        );
      }
    }

    d[mine] = true;
    transition(doc as never, kind === "termination" ? "request_termination" : "request_completion", clerkId, {
      note: typeof body.note === "string" ? body.note : undefined,
    });

    let message = kind === "termination" ? "You asked to end this contract. Waiting for the other party." : "You marked this contract complete. Waiting for the other party to confirm.";
    if (d[theirs]) {
      d[f.stamp] = new Date();
      transition(doc as never, kind === "termination" ? "terminate" : "complete", "system", {
        to: f.to,
        note: kind === "termination" ? "Both parties agreed to end the contract." : "Both parties confirmed the work is complete.",
      });
      message = kind === "termination" ? "Both parties agreed. The contract has ended." : "Both parties confirmed. The contract is complete.";
    }

    await doc.save();
    await notifyParties(doc);
    return NextResponse.json({ message, status: doc.contractStatus });
  } catch (error) {
    console.error(`Request ${kind} error:`, error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
