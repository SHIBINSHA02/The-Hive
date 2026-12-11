import { handleMutualRequest } from "@/lib/mutualRequest";

/**
 * POST /api/contracts/[id]/request-completion   { withdraw?: true, note?: string }
 * Mark an ACTIVE contract complete; it completes when both parties have confirmed.
 * See lib/mutualRequest.ts.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleMutualRequest(req, id, "completion");
}
