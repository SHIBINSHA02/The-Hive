"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { useToast } from "@/components/contract/ui";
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
      if (!res.ok) throw new Error("Failed to delete contract");
      router.push("/dashboard/mycontracts");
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
        loading={loading}
        error={error}
        actions={
          data?.contractStatus === "terminated" && data.viewerRole === "owner"
            ? [
                {
                  key: "delete",
                  label: "Delete contract",
                  icon: Trash2,
                  tone: "danger",
                  onClick: handleDelete,
                  confirm: {
                    title: "Delete this contract?",
                    body: "It will be permanently removed for you. This can't be undone.",
                    confirmLabel: "Delete contract",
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
