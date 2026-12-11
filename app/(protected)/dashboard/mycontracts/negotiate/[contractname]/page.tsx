// app/(protected)/dashboard/mycontracts/negotiate/[contractname]/page.tsx
// Read-only view of a contract in negotiation. The owner can change the logo here;
// "Negotiate" opens the editor at ./negotiate.
"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";

import { Check, Clock, PenLine, Pencil } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { LogoUpload, NextStepCard } from "@/components/contract/ui";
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

  // Same "next step" card as every other contract page. Its action ("Review and approve") is the page's
  // primary action, shown once: in the header on larger screens and in the bottom bar on phones.
  const statusBar = status && (
    <NextStepCard
      tone={status.tone === "go" ? "green" : "plain"}
      icon={status.tone === "go" ? Check : Clock}
      title={status.tone === "go" ? "Your move" : `Waiting for ${other}`}
      body={status.text}
    />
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
        // On your turn, edit the text right on the document page and send it as a proposal.
        ...(data && data.currentTurn === me && ["sent_for_review", "in_negotiation"].includes(data.contractStatus ?? "")
          ? [
              {
                key: "edit-document",
                label: "Edit document",
                icon: Pencil,
                tone: "default" as const,
                href: `/dashboard/mycontracts/negotiate/${encodeURIComponent(contractId)}/document?edit=1`,
              },
            ]
          : []),
      ]}
    />
  );
}
