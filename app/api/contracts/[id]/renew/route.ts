import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { v4 as uuidv4 } from "uuid";
import { connectDB } from "@/lib/db";
import Contract from "@/db/models/Contract";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await context.params;

    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Find the source contract
    const sourceContract = await Contract.findById(id);
    if (!sourceContract) {
      return NextResponse.json({ error: "Source contract not found" }, { status: 404 });
    }

    // Security check: Only the owner can renew/duplicate
    if (sourceContract.ownerId !== clerkId) {
      return NextResponse.json({ error: "Only the contract owner can renew it" }, { status: 403 });
    }

    // Prepare the new contract data by duplicating fields and resetting specific ones
    const newContractData = {
      ownerId: sourceContract.ownerId,
      contractId: `RENEWAL-${uuidv4().slice(0, 8)}`,
      contractTitle: `${sourceContract.contractTitle} (Renewed)`,
      companyName: sourceContract.companyName,
      companyLogoUrl: sourceContract.companyLogoUrl,
      bgImageUrl: sourceContract.bgImageUrl,
      description: sourceContract.description,
      startDate: new Date(),
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // Default to +30 days
      progress: 0,
      client: sourceContract.client,
      contractor: sourceContract.contractor,
      summary: sourceContract.summary,
      clauses: sourceContract.clauses,
      keypoints: sourceContract.keypoints,
      contractType: sourceContract.contractType,
      contractContent: sourceContract.contractContent,
      contractStatus: "draft",
      currentTurn: "owner",
      
      // Reset signatures and agreement fields
      partyB_Email: "",
      partyB_ClerkId: "",
      ownerSigned: false,
      partyBSigned: false,
      ownerAgreed: false,
      partyBAgreed: false,
      ownerRequestedTermination: false,
      partyBRequestedTermination: false,
      
      // Clear version history
      versionHistory: []
    };

    const newContract = await Contract.create(newContractData);

    return NextResponse.json(newContract, { status: 201 });
  } catch (err: any) {
    console.error("Renewal Error:", err);
    return NextResponse.json({ error: err.message || "Failed to renew contract" }, { status: 500 });
  }
}
