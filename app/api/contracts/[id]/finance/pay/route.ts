import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import Financial from "@/db/models/Finance";
import Contract from "@/db/models/Contract";
import { getContractAndRole } from "@/lib/contractAuth";
import { PAYMENT_METHODS, type PaymentMethod } from "@/types/contract";

/**
 * POST /api/contracts/[id]/finance/pay
 * { milestoneIndex, method, paidOn: "yyyy-mm-dd", reference?, note? }
 * The contractor records that one payment phase was paid in full, with how and when. The phase is
 * marked paid and a matching transaction is kept in the ledger.
 */
const METHOD_KEYS = PAYMENT_METHODS.map((m) => m.key) as readonly string[];

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { userId: clerkId } = await auth();

    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const milestoneIndex = Number(body.milestoneIndex);
    if (!Number.isInteger(milestoneIndex) || milestoneIndex < 0) {
      return NextResponse.json({ error: "Which payment is this for?" }, { status: 400 });
    }

    // Transaction details
    const method = String(body.method ?? "");
    if (!METHOD_KEYS.includes(method)) {
      return NextResponse.json({ error: "Choose how it was paid." }, { status: 400 });
    }
    const paidOn = new Date(`${String(body.paidOn ?? "")}T12:00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.paidOn ?? "")) || Number.isNaN(paidOn.getTime())) {
      return NextResponse.json({ error: "Enter the date it was paid." }, { status: 400 });
    }
    // A day of slack for time zones.
    if (paidOn.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
      return NextResponse.json({ error: "The payment date can't be in the future." }, { status: 400 });
    }
    const reference = typeof body.reference === "string" ? body.reference.trim().slice(0, 100) : "";
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";

    await connectDB();

    // 1. Only a party to this contract can touch its payments, and only the contractor (the side that
    //    receives the money) marks a payment as paid, which matches what the Payments tab offers.
    const access = await getContractAndRole(id, clerkId);
    if (!access) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }
    if (!access.userRoles.isContractor) {
      return NextResponse.json({ error: "Only the contractor can mark a payment as paid." }, { status: 403 });
    }

    const contractDoc = await Contract.findById(access.contract._id);
    if (!contractDoc) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    // THE FIX: Prevent payment on unsigned contracts
    // ==========================================
    if (contractDoc.contractStatus !== "active") {
      return NextResponse.json({ 
        error: "Cannot process payments. Contract must be fully signed and active." 
      }, { status: 400 });
    }
    
    // 2. Find the associated Finance document
    const financeDoc = await Financial.findOne({ contract: contractDoc._id });
    if (!financeDoc) {
      return NextResponse.json({ error: "Financial ledger not found" }, { status: 404 });
    }

    // 3. Ensure the milestone exists and isn't already paid
    if (!financeDoc.milestones[milestoneIndex]) {
      return NextResponse.json({ error: "Milestone not found" }, { status: 404 });
    }
    
    if (financeDoc.milestones[milestoneIndex].isPaid) {
      return NextResponse.json({ error: "Milestone is already paid" }, { status: 400 });
    }

    // 4. Update the specific milestone and record the transaction
    financeDoc.milestones[milestoneIndex].isPaid = true;
    financeDoc.transactions.push({
      transactionId: `TXN-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      type: "credit",
      amount: financeDoc.milestones[milestoneIndex].amount,
      description: note || financeDoc.milestones[milestoneIndex].title || `Installment ${milestoneIndex + 1}`,
      paymentMethod: method as PaymentMethod,
      status: "paid",
      date: paidOn,
      milestoneIndex,
      reference: reference || undefined,
      recordedBy: clerkId,
    });

    // 5. Recalculate totals
    const newlyPaidAmount = financeDoc.milestones[milestoneIndex].amount;
    financeDoc.paidAmount += newlyPaidAmount;
    financeDoc.dueAmount -= newlyPaidAmount;

    // Safety net against floating point weirdness
    if (financeDoc.dueAmount < 0) financeDoc.dueAmount = 0;

    // The last phase settles the contract in full, even if the phase amounts were rounded and don't
    // add up to the total exactly.
    if (financeDoc.milestones.every((m: { isPaid: boolean }) => m.isPaid)) {
      financeDoc.paidAmount = financeDoc.totalAmount;
      financeDoc.dueAmount = 0;
    }

    // 6. Determine overall status
    if (financeDoc.paidAmount >= financeDoc.totalAmount) {
      financeDoc.paymentStatus = "completed";
    } else if (financeDoc.paidAmount > 0) {
      financeDoc.paymentStatus = "partial";
    } else {
      financeDoc.paymentStatus = "in_progress";
    }

    financeDoc.lastPaymentDate = paidOn;

    // 7. Save to database
    await financeDoc.save();

    return NextResponse.json(financeDoc);

  } catch (error: unknown) {
    console.error("Finance Payment Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}