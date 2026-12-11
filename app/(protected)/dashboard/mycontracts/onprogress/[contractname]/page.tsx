"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { RefreshCcw } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { useToast } from "@/components/contract/ui";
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
  const [isRenewing, setIsRenewing] = useState(false);
  const { toast, showToast } = useToast();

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
      setUserRoles(json.userRoles ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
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
        body: JSON.stringify({ milestoneIndex })
      });
      
      if (!res.ok) throw new Error("Payment update failed");
      
      const updated = await res.json();
      setFinance(updated);
      showToast("success", "Marked as paid.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  const handleRequestTermination = async () => {
    try {
      const res = await fetch(`/api/contracts/${contractId}/request-termination`, {
        method: "POST"
      });
      if (!res.ok) throw new Error("Failed to request termination");
      
      await fetchData(); // Refresh data to get latest status
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  const handleRenew = async () => {
    try {
      setIsRenewing(true);
      const res = await fetch(`/api/contracts/${contractId}/renew`, {
        method: "POST"
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to renew contract");
      }

      const newContract = await res.json();
      showToast("success", "Renewed. Opening your new draft…");
      router.push(`/dashboard/mycontracts/draft/${encodeURIComponent(newContract._id)}`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsRenewing(false);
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
        onRequestTerminate={handleRequestTermination}
        actions={
          userRoles?.isOwner
            ? [
                {
                  key: "renew",
                  label: "Renew contract",
                  icon: RefreshCcw,
                  tone: "primary",
                  busy: isRenewing,
                  onClick: handleRenew,
                  confirm: {
                    title: "Renew this contract?",
                    body: "A new draft is created with the same content, ready for you to edit and send.",
                    confirmLabel: "Create renewal",
                  },
                },
              ]
            : []
        }
      />
      {toast}
    </>
  );
}
