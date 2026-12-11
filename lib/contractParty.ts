// lib/contractParty.ts
import User from "@/db/models/User";
import ClientProfile from "@/db/models/ClientProfile";
import ContractProfile from "@/db/models/ContractProfile";

type PartyFields = {
  ownerId?: string;
  partyB_Email?: string | null;
  previousPartyB_Email?: string | null;
  client?: unknown;
  contractor?: unknown;
};

const idOf = (ref: unknown) =>
  ref && typeof ref === "object" && "_id" in (ref as object) ? (ref as { _id: unknown })._id : ref;

/**
 * Email of the person on the other side from the owner. Uses the invite email, then the one saved
 * when they ended the contract, then the account behind the contract's client/contractor profile
 * (for contracts terminated before that email was saved).
 */
export async function counterpartyEmail(c: PartyFields): Promise<string | null> {
  const direct = c.partyB_Email || c.previousPartyB_Email;
  if (direct) return direct.toLowerCase();
  for (const [Model, ref] of [
    [ContractProfile, c.contractor],
    [ClientProfile, c.client],
  ] as const) {
    const id = idOf(ref);
    if (!id) continue;
    const profile = await (Model as typeof ClientProfile).findById(id).lean();
    if (!profile?.user) continue;
    const user = await User.findById(profile.user).lean();
    if (user?.email && user.clerkId !== c.ownerId) return user.email.toLowerCase();
  }
  return null;
}
