import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

import { getContractAndRole } from "@/lib/contractAuth";

/**
 * /api/contract/generate-pdf/route.ts
 * -----------------------------------
 * GET: Retrieves a saved contract from the database and returns the legal text. (Used for documents shown as plain text.)
 */

/**
 * GET Method
 * ----------
 * Fetches an existing contract securely using the ContractAuth gatekeeper
 * and returns its text and title.
 */
export async function GET(req: NextRequest) {
  try {
    // 1. Extract the contractId from the URL (e.g., ?contractId=123)
    const { searchParams } = new URL(req.url);
    const contractId = searchParams.get("contractId");

    if (!contractId) {
      return NextResponse.json({ error: "Contract ID is required" }, { status: 400 });
    }

    // 2. Authenticate the user securely
    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 3. Fetch the contract using your established Auth Gatekeeper
    // This ensures users can only download contracts they are a party to
    const result = await getContractAndRole(contractId, clerkId);
    
    if (!result) {
      return NextResponse.json({ error: "Contract not found or access denied" }, { status: 404 });
    }

    const { contract } = result;

    // 4. Return the text and title
    // We cast to `any` defensively because seed data might have a different shape
    return NextResponse.json({
      fullText: (contract as any).contractContent || "",
      title: (contract as any).contractTitle || "Legal Agreement",
      generatedAt: (contract as any).createdAt || new Date().toISOString()
    });

  } catch (error: any) {
    console.error("Dashboard PDF Fetch Error:", error.message);
    
    return NextResponse.json(
      { error: error.message || "Failed to fetch contract for download" }, 
      { status: 500 }
    );
  }
}