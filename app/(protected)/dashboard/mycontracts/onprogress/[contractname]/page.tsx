"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { RefreshCcw, Loader2 } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { Contract, Financial } from "@/types/contract";

export default function OnProgressContractPage() {
  const { contractname } = useParams();
  const contractId = decodeURIComponent(contractname as string);
  const router = useRouter();

  const [data, setData] = useState<Contract | null>(null);
  const [finance, setFinance] = useState<Financial | null>(null);
  const [userRoles, setUserRoles] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isRenewing, setIsRenewing] = useState(false);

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
    } catch (err: any) {
      setError(err.message || "Something went wrong");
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
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleRequestTermination = async () => {
    try {
      const res = await fetch(`/api/contracts/${contractId}/request-termination`, {
        method: "POST"
      });
      if (!res.ok) throw new Error("Failed to request termination");
      
      await fetchData(); // Refresh data to get latest status
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleRenew = async () => {
    if (!confirm("Are you sure you want to renew this contract? It will create a new draft with the same content.")) return;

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
      alert("Contract renewed! Redirecting to your new draft...");
      router.push(`/dashboard/mycontracts/draft/${encodeURIComponent(newContract._id)}`);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsRenewing(false);
    }
  };

  return (
    <ContractDetailsView 
      contractId={contractId}
      data={data}
      finance={finance}
      userRoles={userRoles}
      loading={loading}
      error={error}
      onPayMilestone={handlePayMilestone}
      onRequestTerminate={handleRequestTermination}
      headerActions={userRoles?.isOwner && (
        <button
          onClick={handleRenew}
          disabled={isRenewing}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold hover:bg-indigo-700 transition-all shadow-md shadow-indigo-200 disabled:bg-indigo-400"
        >
          {isRenewing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCcw size={16} />}
          Renew Contract
        </button>
      )}
    />
  );
}
