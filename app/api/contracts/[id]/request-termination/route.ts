import { handleMutualRequest } from "@/lib/mutualRequest";

/**
 * POST /api/contracts/[id]/request-termination   { withdraw?: true, note?: string }
 * Ask to end an ACTIVE contract; it ends when both parties have asked. See lib/mutualRequest.ts.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleMutualRequest(req, id, "termination");
}
