// app/(protected)/dashboard/mycontracts/negotiate/[contractname]/page.tsx
// Read-only view of a contract in negotiation. The owner can change the logo here;
// "Negotiate" opens the editor at ./negotiate.
"use client";

import { Check, Clock, PenLine, Pencil } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { NextStepCard } from "@/components/contract/ui";
import { useContractRecord } from "@/contexts/ContractRecordContext";

export default function NegotiateContractPage() {
  const { contract: data, contractHref } = useContractRecord();

  // Where things stand, and the one thing to do next.
  const editorHref = `${contractHref}/negotiate`;
  const me = data?.viewerRole === "owner" ? "owner" : "partyB";
  const iApproved = me === "owner" ? data?.ownerAgreed : data?.partyBAgreed;
  const theyApproved = me === "owner" ? data?.partyBAgreed : data?.ownerAgreed;
  const other = data?.counterpartyName || "The other party";
  const status = !data
    ? null
    : !iApproved && theyApproved
      ? { tone: "go", text: `${other} approved the latest version. Review it and approve to start the contract.`, cta: "Review and approve" }
      : !iApproved
        ? { tone: "go", text: data.currentTurn === me ? "It's your turn. Review the contract, then approve it or propose changes." : `${other} is reviewing it. You can still approve the current version.`, cta: "Review and approve" }
        : { tone: "wait", text: `You approved the latest version. Waiting for ${other} to approve or propose changes.`, cta: "Open negotiation" };

  // Same "next step" card as every other contract page. Its action ("Review and approve") is the page's
  // primary action, shown once: in the header on larger screens and in the bottom bar on phones.
  const statusBar = status && (
    <NextStepCard
      tone={status.tone === "go" ? "green" : "plain"}
      icon={status.tone === "go" ? Check : Clock}
      title={status.tone === "go" ? "Your move" : `Waiting for ${other}`}
      body={status.text}
    />
  );

  return (
    <ContractDetailsView
      topContent={statusBar}
      actions={[
        {
          key: "negotiate",
          label: status?.cta ?? "Negotiate",
          icon: PenLine,
          tone: "primary",
          href: editorHref,
        },
        // On your turn, edit the text right on the document page and send it as a proposal.
        ...(data && data.currentTurn === me && ["sent_for_review", "in_negotiation"].includes(data.contractStatus ?? "")
          ? [
              {
                key: "edit-document",
                label: "Edit document",
                icon: Pencil,
                tone: "default" as const,
                href: `${contractHref}/document?edit=1`,
              },
            ]
          : []),
      ]}
    />
  );
}
