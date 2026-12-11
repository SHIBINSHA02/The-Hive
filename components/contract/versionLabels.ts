// components/contract/versionLabels.ts
// Plain-language labels for contract versions ("You proposed changes", "Both parties agreed"),
// shared by the negotiation editor and the document page.
import type { Contract, ContractVersionView } from "@/types/contract";

export function versionsOf(contract: Contract): ContractVersionView[] {
  const v = contract.versions ?? [];
  return v.length
    ? v
    : [{ revision: 1, content: contract.contractContent || "", action: "created", updatedAt: null }];
}

/** "You", the other party's name, or "Both parties". */
export function authorName(v: ContractVersionView, contract: Contract) {
  const me = contract.viewerRole === "owner" ? "owner" : "partyB";
  if (v.author === "both") return "Both parties";
  if (!v.author) return v.action === "created" ? (contract.viewerRole === "owner" ? "You" : contract.counterpartyName || "Sender") : "Someone";
  return v.author === me ? "You" : contract.counterpartyName || "The other party";
}

export function describeVersion(v: ContractVersionView, contract: Contract) {
  const who = authorName(v, contract);
  switch (v.action) {
    case "created":
      return `${who === "You" ? "You" : who} sent the first version`;
    case "proposed_edit":
      return `${who} proposed changes`;
    case "reverted":
      return `${who} rejected changes`;
    case "renewed":
      return `${who} renewed the contract`;
    case "accepted":
      return "Both parties agreed";
    default:
      return "Text updated";
  }
}
