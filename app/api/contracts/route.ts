// app/api/contracts/route.ts
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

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
