import { connectDB } from "@/lib/db";
import mongoose from "mongoose";
import { currentUser } from "@clerk/nextjs/server";
import User from "@/db/models/User";
import Contract from "@/db/models/Contract";
import ClientProfile from "@/db/models/ClientProfile";
import ContractProfile from "@/db/models/ContractProfile";

export async function getContractAndRole(contractId: string, clerkId: string) {
  await connectDB();

  const user = await User.findOne({ clerkId });
  
  // Collect all potential emails for this user
  let userEmails: string[] = user?.email ? [user.email.toLowerCase().trim()] : [];
  
  const clerkUser = await currentUser();
  if (clerkUser) {
    const clerkEmails = clerkUser.emailAddresses.map(e => e.emailAddress.toLowerCase().trim());
    // Use a Set to unique-ify and spread back to array
    userEmails = Array.from(new Set([...userEmails, ...clerkEmails]));
  }

  const clientProfile = user ? await ClientProfile.findOne({ user: user._id }) : null;
  const contractorProfile = user ? await ContractProfile.findOne({ user: user._id }) : null;

  // 1. Add ownerId and Party B fields to the search conditions
  const conditions: Record<string, unknown>[] = [
    { ownerId: clerkId },
    { partyB_ClerkId: clerkId }
  ];
  
  if (userEmails.length > 0) {
    conditions.push({ partyB_Email: { $in: userEmails } });
  }

  if (clientProfile) conditions.push({ client: clientProfile._id });
  if (contractorProfile) conditions.push({ contractor: contractorProfile._id });

  // Use $or to check against _id (if valid ObjectId) or the string contractId
  const idCondition = mongoose.Types.ObjectId.isValid(contractId) 
    ? { $or: [{ _id: contractId }, { contractId: contractId }] }
    : { contractId: contractId };

  // $and keeps the id match and the access $or from colliding.
  const finalFilter = { $and: [idCondition, { $or: conditions }] };

  // 2. Update type to handle nulls from dummy IDs and the new ownerId
  type ContractLean = {
    _id: mongoose.Types.ObjectId;
    ownerId?: string;
    contractTitle?: string;
    partyB_Email?: string;
    partyB_ClerkId?: string;
    client?: { _id: { toString: () => string } } | null;
    contractor?: { _id: { toString: () => string } } | null;
  };

  const contract = await (
    Contract as unknown as {
      findOne: (q: object) => {
        populate: (p: string) => {
          populate: (p: string) => {
            lean: () => Promise<ContractLean | null>;
          };
        };
      };
    }
  ).findOne(finalFilter).populate("client").populate("contractor").lean();



  if (!contract) return null;

  // 3. Safely check roles using optional chaining (?.)
  const isClient =
    clientProfile &&
    contract.client &&
    contract.client._id?.toString() === clientProfile._id.toString();

  const isContractor =
    contractorProfile &&
    contract.contractor &&
    contract.contractor._id?.toString() === contractorProfile._id.toString();

  const isOwner = contract.ownerId && String(contract.ownerId) === String(clerkId);
  
  const isPartyB = 
    (contract.partyB_ClerkId && contract.partyB_ClerkId === clerkId) || 
    (contract.partyB_Email && userEmails.includes(contract.partyB_Email.toLowerCase().trim()));



  // New contracts link only the creator's side (see /api/contract/save). The unlinked side belongs to
  // whichever of the two parties isn't on the linked one.
  const isParty = Boolean(isOwner || isPartyB);
  const onClientSide = Boolean(isClient || (isParty && !isContractor && contract.contractor && !contract.client));
  const onContractorSide = Boolean(isContractor || (isParty && !isClient && contract.client && !contract.contractor));

  // Drafts belong to their owner alone, even when the other party's email is already filled in
  // (e.g. a renewal saved as a draft).
  if (!isOwner && (contract as { contractStatus?: string }).contractStatus === "draft") return null;

  // 4. Assign the correct role and sender ID
  let role: "client" | "contractor" | "owner" | "partyB";
  let senderProfileId = "";

  if (isOwner) {
    role = "owner";
    senderProfileId = clerkId; // Fallback to clerkId for drafts
  } else if (isPartyB) {
    role = "partyB";
    senderProfileId = clerkId; // Fallback for invited guest
  } else if (isClient) {
    role = "client";
    senderProfileId = contract.client?._id.toString() || "";
  } else if (isContractor) {
    role = "contractor";
    senderProfileId = contract.contractor?._id.toString() || "";
  } else {
    return null;
  }

  return {
    contract,
    role,
    senderProfileId,
    userRoles: {
      isClient: onClientSide,
      isContractor: onContractorSide,
      isOwner,
      isPartyB
    }
  };
}