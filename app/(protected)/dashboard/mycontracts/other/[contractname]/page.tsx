"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { RefreshCw, Trash2 } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { useToast } from "@/components/contract/ui";
import RenewDialog from "@/components/contract/RenewDialog";
import { getContractHref } from "@/components/dashboard/contractStatus";
import type { ContractAction } from "@/components/contract/ContractDetailsView";
import { Contract, Financial } from "@/types/contract";

export default function OtherContractPage() {
  const { contractname } = useParams();
  const router = useRouter();
  const contractId = decodeURIComponent(contractname as string);

  const [data, setData] = useState<Contract | null>(null);
  const [finance, setFinance] = useState<Financial | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { toast, showToast } = useToast();
  const [renewOpen, setRenewOpen] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/contracts/${contractId}`, {
        method: "GET",
        cache: "no-store"
      });

      if (!res.ok) throw new Error("Failed to fetch contract");

      const json = await res.json();
      setData(json.contract);
      setFinance(json.finance ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleDelete = async () => {
    try {
      const res = await fetch(`/api/contracts/${contractId}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Failed to delete contract");
      router.push("/dashboard/mycontracts");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  // Completed and terminated contracts are closed records. Only the owner can renew one (as a new
  // contract), and delete only a terminated one that isn't part of a renewal (the API decides: canDelete).
  const actions: ContractAction[] = [];
  if (data?.canRenew) {
    actions.push({ key: "renew", label: "Renew contract", icon: RefreshCw, tone: "primary", onClick: () => setRenewOpen(true) });
  }
  if (data?.canDelete) {
    actions.push({
      key: "delete",
      label: "Delete contract",
      icon: Trash2,
      tone: "danger",
      onClick: handleDelete,
      confirm: {
        title: "Delete this contract?",
        body: "It will be permanently removed for both of you. This can't be undone.",
        confirmLabel: "Delete contract",
      },
    });
  }

  return (
    <>
      <ContractDetailsView
        contractId={contractId}
        data={data}
        finance={finance}
        loading={loading}
        error={error}
        actions={actions}
        onRenew={() => setRenewOpen(true)}
      />
      {renewOpen && data && (
        <RenewDialog
          contract={data}
          contractId={contractId}
          onClose={() => setRenewOpen(false)}
          onDone={({ id, status, message }) => {
            showToast("success", message);
            router.push(getContractHref(id, status));
          }}
        />
      )}
      {toast}
    </>
  );
}
