// app/(protected)/dashboard/mycontracts/negotiate/[contractname]/page.tsx
// Read-only view of a contract in negotiation. The owner can change the logo here;
// "Negotiate" opens the editor at ./negotiate.
"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Check, Clock, PenLine } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { LogoUpload, focusRing } from "@/components/contract/ui";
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

  // Where things stand, and the one thing to do next.
  const editorHref = `/dashboard/mycontracts/negotiate/${encodeURIComponent(contractId)}/negotiate`;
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

  const statusBar = status && (
    <div className={`flex flex-col gap-3 rounded-[1.75rem] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 ${status.tone === "go" ? "bg-hv-green-soft" : "bg-hv-card"}`}>
      <p className="flex items-start gap-3 text-[15px] text-hv-body">
        {status.tone === "go" ? <Check className="mt-0.5 size-5 shrink-0 text-hv-green" /> : <Clock className="mt-0.5 size-5 shrink-0 text-amber-500" />}
        {status.text}
      </p>
      <Link
        href={editorHref}
        className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-medium transition-colors ${focusRing} ${
          status.tone === "go" ? "bg-hv-green text-white hover:opacity-90" : "text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] hover:bg-hv-chip"
        }`}
      >
        {status.tone === "go" ? <Check className="size-4" /> : <PenLine className="size-4" />}
        {status.cta}
      </Link>
    </div>
  );

  return (
    <ContractDetailsView
      topContent={statusBar}
      contractId={contractId}
      data={data}
      finance={finance}
      loading={loading}
      error={error}
      logoOverlay={viewerRole === "owner" && <LogoUpload onFile={saveLogo} />}
      actions={[
        {
          key: "negotiate",
          label: status?.cta ?? "Negotiate",
          icon: PenLine,
          tone: "primary",
          href: editorHref,
        },
      ]}
    />
  );
}
