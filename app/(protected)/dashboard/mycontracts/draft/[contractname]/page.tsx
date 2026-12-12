// app/(protected)/dashboard/mycontracts/draft/[contractname]/page.tsx
// A draft: the owner can edit it, delete it, or send it to the other party for review.
"use client";

import { Edit3, Mail, Trash2 } from "lucide-react";
import ContractDetailsView, { type ContractAction } from "@/components/contract/ContractDetailsView";
import { useContractActions } from "@/contexts/ContractActionsContext";
import { useContractRecord } from "@/contexts/ContractRecordContext";

export default function DraftContractDetailsPage() {
  const { contract, contractHref } = useContractRecord();
  const { sendInvite, isSendingInvite, deleteContract, isDeleting } = useContractActions();
  const counterpartyEmail = contract?.partyB_Email?.includes("@") ? contract.partyB_Email : null;

  const actions: ContractAction[] =
    contract?.viewerRole === "owner"
      ? [
          { key: "edit", label: "Edit draft", icon: Edit3, href: `${contractHref}/edit` },
          {
            key: "delete",
            label: "Delete",
            icon: Trash2,
            tone: "danger",
            busy: isDeleting,
            onClick: deleteContract,
            confirm: {
              title: "Delete this draft?",
              body: "The draft and everything in it will be permanently deleted. This can't be undone.",
              confirmLabel: "Delete draft",
            },
          },
          {
            key: "send",
            label: "Send for review",
            icon: Mail,
            tone: "primary",
            busy: isSendingInvite,
            onClick: sendInvite,
            confirm: counterpartyEmail
              ? {
                  title: "Send for review?",
                  body: `${counterpartyEmail} will get an invitation to review this contract. You can keep negotiating the terms after that.`,
                  confirmLabel: "Send invite",
                }
              : undefined,
          },
        ]
      : [];

  return <ContractDetailsView actions={actions} />;
}
