// app/(protected)/dashboard/mycontracts/negotiate/[contractname]/page.tsx
// Read-only view of a contract in negotiation. The owner can change the logo here;
// "Negotiate" opens the editor at ./negotiate.
"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { PenLine } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { LogoUpload, btnInk } from "@/components/contract/ui";
import { Contract, Financial } from "@/types/contract";

export default function NegotiateContractPage() {
  const { contractname } = useParams();
  const contractId = decodeURIComponent(contractname as string);

  const [data, setData] = useState<Contract | null>(null);
  const [finance, setFinance] = useState<Financial | null>(null);
  const [viewerRole, setViewerRole] = useState<"client" | "contractor" | "owner" | "partyB" | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/contracts/${contractId}`, { method: "GET", cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch contract");

      const json = await res.json();
      setData(json.contract);
      setFinance(json.finance ?? null);
      setViewerRole(json.role);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Show the new logo straight away, then save it.
  const saveLogo = async (dataUrl: string) => {
    setData((prev) => (prev ? { ...prev, companyLogoUrl: dataUrl } : null));
    try {
      await fetch(`/api/contracts/${contractId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyLogoUrl: dataUrl }),
      });
    } catch (err) {
      console.error("Failed to update logo", err);
    }
  };

  return (
    <ContractDetailsView
      contractId={contractId}
      data={data}
      finance={finance}
      loading={loading}
      error={error}
      logoOverlay={viewerRole === "owner" && <LogoUpload onFile={saveLogo} />}
      headerActions={
        <Link href={`/dashboard/mycontracts/negotiate/${encodeURIComponent(contractId)}/negotiate`} className={btnInk}>
          <PenLine className="size-4" />
          Negotiate
        </Link>
      }
    />
  );
}
