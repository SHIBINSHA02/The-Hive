"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { RefreshCcw } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import RenewDialog from "@/components/contract/RenewDialog";
import { useToast } from "@/components/contract/ui";
import { getContractHref } from "@/components/dashboard/contractStatus";
import { Contract, Financial } from "@/types/contract";

export default function OnProgressContractPage() {
  const { contractname } = useParams();
  const contractId = decodeURIComponent(contractname as string);
  const router = useRouter();

  const [data, setData] = useState<Contract | null>(null);
  const [finance, setFinance] = useState<Financial | null>(null);
  const [userRoles, setUserRoles] = useState<{ isClient: boolean; isContractor: boolean; isOwner: boolean; isPartyB: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [renewOpen, setRenewOpen] = useState(false);
  const { toast, showToast } = useToast();

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/contracts/${contractId}`, { method: "GET", cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch contract");
      const json = await res.json();
      setData(json.contract);
      setFinance(json.finance ?? null);
      setUserRoles(json.userRoles ?? null);
      return json.contract as Contract;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      return null;
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handlePayMilestone = async (milestoneIndex: number) => {
    try {
      const res = await fetch(`/api/contracts/${contractId}/finance/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ milestoneIndex }),
      });
      if (!res.ok) throw new Error("Payment update failed");
      setFinance(await res.json());
      showToast("success", "Marked as paid.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  // Termination and completion are mutual: the contract closes once both sides have asked.
  const mutualRequest = async (kind: "termination" | "completion", withdraw = false) => {
    try {
      const res = await fetch(`/api/contracts/${contractId}/request-${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(withdraw ? { withdraw: true } : {}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Something went wrong.");
      const updated = await fetchData();
      if (updated && updated.contractStatus !== "active") {
        showToast("success", updated.contractStatus === "completed" ? "Contract completed." : "Contract ended.");
        router.replace(getContractHref(updated._id ?? contractId, updated.contractStatus));
      } else {
        showToast("success", withdraw ? "Request taken back." : "Request sent. Waiting for the other party.");
      }
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  return (
    <>
      <ContractDetailsView
        contractId={contractId}
        data={data}
        finance={finance}
        userRoles={userRoles}
        loading={loading}
        error={error}
        onPayMilestone={handlePayMilestone}
        onRequestTerminate={() => mutualRequest("termination")}
        onRequestComplete={(withdraw) => mutualRequest("completion", withdraw)}
        onRenew={() => setRenewOpen(true)}
        actions={
          data?.canRenew
            ? [{ key: "renew", label: "Renew contract", icon: RefreshCcw, tone: "primary", onClick: () => setRenewOpen(true) }]
            : []
        }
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
