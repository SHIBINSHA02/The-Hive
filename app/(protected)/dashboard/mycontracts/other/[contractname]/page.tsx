// app/(protected)/dashboard/mycontracts/other/[contractname]/page.tsx
// Completed and terminated contracts are closed records. Only the owner can renew one (as a new
// contract), and delete only a terminated one that isn't part of a renewal (the API decides: canDelete).
"use client";

import { RefreshCw, Trash2 } from "lucide-react";
import ContractDetailsView, { type ContractAction } from "@/components/contract/ContractDetailsView";
import { useContractActions } from "@/contexts/ContractActionsContext";
import { useContractRecord } from "@/contexts/ContractRecordContext";

export default function OtherContractPage() {
  const { contract } = useContractRecord();
  const { openRenew, deleteContract, isDeleting } = useContractActions();

  const actions: ContractAction[] = [];
  if (contract?.canRenew) {
    actions.push({ key: "renew", label: "Renew contract", icon: RefreshCw, tone: "primary", onClick: openRenew });
  }
  if (contract?.canDelete) {
    actions.push({
      key: "delete",
      label: "Delete contract",
      icon: Trash2,
      tone: "danger",
      busy: isDeleting,
      onClick: deleteContract,
      confirm: {
        title: "Delete this contract?",
        body: "It will be permanently removed for both of you. This can't be undone.",
        confirmLabel: "Delete contract",
      },
    });
  }

  return <ContractDetailsView actions={actions} />;
}
