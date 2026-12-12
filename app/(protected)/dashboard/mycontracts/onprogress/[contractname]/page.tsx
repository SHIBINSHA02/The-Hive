// app/(protected)/dashboard/mycontracts/onprogress/[contractname]/page.tsx
// An active contract. Payments, completion and ending early live in the shared view; the page adds renewing.
"use client";

import { RefreshCcw } from "lucide-react";
import ContractDetailsView, { type ContractAction } from "@/components/contract/ContractDetailsView";
import { useContractActions } from "@/contexts/ContractActionsContext";
import { useContractRecord } from "@/contexts/ContractRecordContext";

export default function OnProgressContractPage() {
  const { contract } = useContractRecord();
  const { openRenew } = useContractActions();

  const actions: ContractAction[] = contract?.canRenew
    ? [{ key: "renew", label: "Renew contract", icon: RefreshCcw, tone: "primary", onClick: openRenew }]
    : [];

  return <ContractDetailsView actions={actions} />;
}
