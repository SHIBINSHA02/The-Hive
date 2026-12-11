// lib/userContracts.ts
// Which contracts a signed-in user can see, and what role they play in each.
// Shared by GET /api/contracts (My contracts) and GET /api/overview so both agree.
import { currentUser } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import User from "@/db/models/User";
import Contract from "@/db/models/Contract";
import ClientProfile from "@/db/models/ClientProfile";
import ContractProfile from "@/db/models/ContractProfile";

export type ViewerRole = "owner" | "client" | "contractor" | "partyB";

export interface UserContract {
  _id: string;
  contractId: string;
  contractTitle: string;
  companyName: string;
  companyLogoUrl?: string;
  bgImageUrl?: string;
  description?: string;
  summary?: string;
  startDate: string;
  deadline: string;
  progress: number;
  contractStatus: string;
  clauses: string[];
  keypoints: string[];
  contractContent: string;
  clientName?: string;
  contractorName?: string;
  viewerRole?: ViewerRole;
  counterpartyName?: string;
  /** Renewals: this contract renews another one / has been renewed (see lib/contractLifecycle.ts). */
  isRenewal?: boolean;
  renewalCount?: number;
}

/** Fields the API responses don't expose but the overview needs to work out what's pending. */
export interface UserContractState {
  currentTurn?: "owner" | "partyB";
  ownerSigned: boolean;
  partyBSigned: boolean;
  ownerRequestedTermination: boolean;
  partyBRequestedTermination: boolean;
  updatedAt: string | null;
  hasDates: { start: boolean; deadline: boolean };
}

export interface UserContractsResult {
  user: { _id: unknown; name?: string; email?: string } | null;
  contracts: (UserContract & { state: UserContractState })[];
}

const VISIBLE_STATUSES = ["draft", "sent_for_review", "in_negotiation", "locked", "active", "completed", "terminated"];

export async function getUserContracts(clerkId: string): Promise<UserContractsResult> {
  await connectDB();

  const user = await User.findOne({ clerkId });
  if (!user) return { user: null, contracts: [] };

  const clientProfile = await ClientProfile.findOne({ user: user._id });
  const contractorProfile = await ContractProfile.findOne({ user: user._id });
  const clientProfileId = clientProfile?._id?.toString();
  const contractorProfileId = contractorProfile?._id?.toString();

  // Every email the user can be invited by: the stored one plus all Clerk addresses.
  const clerkUser = await currentUser();
  const userEmails = Array.from(
    new Set(
      [user.email, ...(clerkUser?.emailAddresses.map((e) => e.emailAddress) ?? [])]
        .filter((e): e is string => Boolean(e))
        .map((e) => e.toLowerCase().trim()),
    ),
  );

  const conditions: Record<string, unknown>[] = [{ ownerId: clerkId }, { partyB_ClerkId: clerkId }];
  if (userEmails.length > 0) conditions.push({ partyB_Email: { $in: userEmails } });
  if (clientProfile) conditions.push({ client: clientProfile._id });
  if (contractorProfile) conditions.push({ contractor: contractorProfile._id });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- populated lean documents
  const contracts: any[] = await Contract.find({ $or: conditions, contractStatus: { $in: VISIBLE_STATUSES } })
    .populate("client")
    .populate("contractor")
    .sort({ createdAt: -1 })
    .lean();

  // Claim contracts that matched by email but aren't linked to this Clerk account yet.
  const unlinked = contracts.filter(
    (c) =>
      !c.partyB_ClerkId &&
      c.ownerId !== clerkId &&
      c.partyB_Email &&
      userEmails.includes(c.partyB_Email.toLowerCase().trim()),
  );
  if (unlinked.length > 0) {
    await Contract.updateMany({ _id: { $in: unlinked.map((c) => c._id) } }, { $set: { partyB_ClerkId: clerkId } });
    unlinked.forEach((c) => {
      c.partyB_ClerkId = clerkId;
    });
  }

  const idOf = (ref: unknown): string => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = ref as any;
    return r?._id?.toString?.() ?? r?.toString?.() ?? (r ? String(r) : "");
  };

  const formatted = contracts
    .map((contract) => {
      // Drafts are only visible to their owner.
      if (contract.contractStatus === "draft" && contract.ownerId !== clerkId) return null;

      const clientId = idOf(contract.client);
      const contractorId = idOf(contract.contractor);
      const isPartyB =
        (contract.partyB_ClerkId && contract.partyB_ClerkId === clerkId) ||
        (contract.partyB_Email && userEmails.includes(contract.partyB_Email.toLowerCase().trim()));

      const viewerRole: ViewerRole | undefined =
        contract.ownerId === clerkId
          ? "owner"
          : clientProfileId && clientId && clientId === clientProfileId
            ? "client"
            : contractorProfileId && contractorId && contractorId === contractorProfileId
              ? "contractor"
              : isPartyB
                ? "partyB"
                : undefined;

      const clientName: string | undefined = contract.client?.name;
      const contractorName: string | undefined = contract.contractor?.name;
      const counterpartyName =
        viewerRole === "client"
          ? contractorName
          : viewerRole === "contractor"
            ? clientName
            : viewerRole === "partyB"
              ? contract.companyName
              : undefined;

      return {
        _id: contract._id.toString(),
        contractId: contract.contractId,
        contractTitle: contract.contractTitle,
        companyName: contract.companyName,
        companyLogoUrl: contract.companyLogoUrl,
        bgImageUrl: contract.bgImageUrl,
        description: contract.description,
        summary: contract.summary,
        startDate: contract.startDate ? new Date(contract.startDate).toISOString() : new Date().toISOString(),
        deadline: contract.deadline ? new Date(contract.deadline).toISOString() : new Date().toISOString(),
        progress: contract.progress || 0,
        contractStatus: contract.contractStatus || "pending",
        clauses: contract.clauses || [],
        keypoints: contract.keypoints || [],
        contractContent: contract.contractContent || "",
        clientName,
        contractorName,
        viewerRole,
        counterpartyName,
        isRenewal: Boolean(contract.renewedFrom),
        renewalCount: Array.isArray(contract.renewedTo) ? contract.renewedTo.length : 0,
        state: {
          currentTurn: contract.currentTurn,
          ownerSigned: Boolean(contract.ownerSigned),
          partyBSigned: Boolean(contract.partyBSigned),
          ownerRequestedTermination: Boolean(contract.ownerRequestedTermination),
          partyBRequestedTermination: Boolean(contract.partyBRequestedTermination),
          updatedAt: contract.updatedAt ? new Date(contract.updatedAt).toISOString() : null,
          hasDates: { start: Boolean(contract.startDate), deadline: Boolean(contract.deadline) },
        },
      };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  return { user: { _id: user._id, name: user.name, email: user.email }, contracts: formatted };
}

/** The response shape of GET /api/contracts (no internal state). */
export function toPublicContract(contract: UserContract & { state: UserContractState }): UserContract {
  const rest: Partial<UserContract & { state: UserContractState }> = { ...contract };
  delete rest.state;
  return rest as UserContract;
}
