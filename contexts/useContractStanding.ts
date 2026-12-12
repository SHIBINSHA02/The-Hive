// contexts/useContractStanding.ts
// Where the open contract stands, worked out from the shared contract: the two sides and what each has asked
// for, and how much has been paid. In the negotiation editor the money follows your unsent payment edits.
"use client";

import { useContractRecord, useLoadedContract } from "./ContractRecordContext";
import { useOptionalNegotiation } from "./NegotiationContext";

export function useContractStanding() {
  const contract = useLoadedContract();
  const { finance: savedFinance, userRoles } = useContractRecord();
  const negotiation = useOptionalNegotiation();
  const finance = negotiation ? negotiation.finance : savedFinance;

  // The two sides: the owner, and everyone else (Party B, or the client/contractor on the other side).
  const isOwner = contract.viewerRole ? contract.viewerRole === "owner" : !!userRoles?.isOwner;
  const iAskedToEnd = !!(isOwner ? contract.ownerRequestedTermination : contract.partyBRequestedTermination);
  const otherAskedToEnd = !!(isOwner ? contract.partyBRequestedTermination : contract.ownerRequestedTermination);
  const iConfirmed = !!(isOwner ? contract.ownerRequestedCompletion : contract.partyBRequestedCompletion);
  const otherConfirmed = !!(isOwner ? contract.partyBRequestedCompletion : contract.ownerRequestedCompletion);

  // The latest request to end from one side, for its date and reason (a withdrawal clears it).
  const endRequestBy = (side: "owner" | "partyB") => {
    // Only the two parties ask; a step with no side is the counterparty's (linked through a profile, not a user ID).
    const step = [...(contract.timeline ?? [])].reverse().find((s) => s.type === "request_termination" && (s.by ?? "partyB") === side);
    return step && step.note !== "Request withdrawn" ? step : null;
  };

  const milestones = finance?.milestones ?? [];
  const totalCount = milestones.length;
  const paidCount = milestones.filter((m) => m.isPaid).length;
  // Once every payment phase is paid the contract is fully paid, even when the phase amounts don't add up
  // to the total exactly (rounding when amounts were converted between currencies).
  const everyPhasePaid = totalCount > 0 && paidCount === totalCount;

  return {
    isOwner,
    otherName: contract.counterpartyName || "The other party",
    iAskedToEnd,
    otherAskedToEnd,
    myEndRequest: iAskedToEnd ? endRequestBy(isOwner ? "owner" : "partyB") : null,
    theirEndRequest: otherAskedToEnd ? endRequestBy(isOwner ? "partyB" : "owner") : null,
    iConfirmed,
    otherConfirmed,
    finance,
    totalCount,
    paidCount,
    paidAmount: everyPhasePaid ? finance?.totalAmount || 0 : finance?.paidAmount || 0,
    dueAmount: everyPhasePaid ? 0 : finance?.dueAmount || 0,
  };
}
