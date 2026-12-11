// app/api/contracts/route.ts
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

import { connectDB } from "@/lib/db";
import User from "@/db/models/User";
import Contract from "@/db/models/Contract";
import ClientProfile from "@/db/models/ClientProfile";
import { getUserContracts, toPublicContract } from "@/lib/userContracts";

export async function GET() {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Visibility, role and claiming rules live in lib/userContracts.ts (shared with /api/overview).
    const { contracts } = await getUserContracts(clerkId);
    return NextResponse.json(contracts.map(toPublicContract));
  } catch (err: unknown) {
    console.error("GET Contracts Error", err);
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      {
        error: "Failed to fetch contracts",
        details: errorMessage
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await connectDB();

    const { userId: clerkId } = await auth();
    if (!clerkId)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const user = await User.findOne({ clerkId });
    if (!user)
      return NextResponse.json({ error: "User not found" }, { status: 404 });

    const clientProfile = await ClientProfile.findOne({ user: user._id });
    if (!clientProfile)
      return NextResponse.json(
        { error: "Client profile not found" },
        { status: 404 }
      );

    const body = await req.json();

    // THE FIX: Explicitly inject the ownerId, initial status, and starting turn
    // The client can't preset lifecycle state; a new contract always starts here.
    for (const k of ["lifecycle", "renewedFrom", "renewedTo", "versionHistory", "ownerAgreed", "partyBAgreed", "ownerSigned", "partyBSigned", "partyB_ClerkId"]) delete body[k];
    const contract = await Contract.create({
      ...body,
      lifecycle: [{ type: "created", at: new Date(), by: clerkId, to: "draft" }],
      ownerId: clerkId,               // <--- Stamps you as the permanent Owner
      contractStatus: "draft",        // <--- Forces the State Machine to start at Draft
      currentTurn: "owner",           // <--- Gives you the edit pen first
      client: clientProfile._id
    });

    return NextResponse.json(contract, { status: 201 });
  } catch (err: unknown) {
    console.error("POST Contract Error", err);
    return NextResponse.json(
      { error: "Failed to create contract" },
      { status: 500 }
    );
  }
}
