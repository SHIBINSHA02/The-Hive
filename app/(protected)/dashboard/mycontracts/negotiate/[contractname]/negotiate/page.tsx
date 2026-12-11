// app/(protected)/dashboard/mycontracts/negotiate/[contractname]/negotiate/page.tsx
// Negotiation editor: the shared contract view in edit mode (on your turn), with the turn/actions
// panel above the tabs and a small toast for results.
"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, AlertTriangle, X } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import NegotiationControls from "./_components/NegotiationControls";
import NegotiationDocument, { versionsOf } from "./_components/NegotiationDocument";
import { diffText } from "@/lib/contractVersions";
import { Contract, Financial } from "@/types/contract";

type Toast = { kind: "success" | "error"; message: string } | null;

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

export default function NegotiationPage() {
  const { contractname } = useParams();
  const router = useRouter();
  const contractId = decodeURIComponent(contractname as string);
  const viewHref = `/dashboard/mycontracts/negotiate/${encodeURIComponent(contractId)}`;

  const [data, setData] = useState<Contract | null>(null);
  const [finance, setFinance] = useState<Financial | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<Toast>(null);

  // Edit state
  const [editContent, setEditContent] = useState("");
  const [localFinance, setLocalFinance] = useState<Financial | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAgreeing, setIsAgreeing] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [isTerminating, setIsTerminating] = useState(false);
  const [note, setNote] = useState("");
  // Bumped to reopen the Document tab on its Changes view ("See changes" in the panel).
  const [docKey, setDocKey] = useState(0);
  // View the Document tab opens on after a remount (undefined = whatever needs attention).
  const [docMode, setDocMode] = useState<"changes" | "edit" | "history" | undefined>(undefined);
  const searchParams = useSearchParams();

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/contracts/${contractId}`, { method: "GET", cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch contract");

      const json = await res.json();
      setData(json.contract);
      const f = json.finance ?? null;
      setFinance(f);
      setLocalFinance(f);
      setEditContent(json.contract.contractContent || "");
    } catch (err: unknown) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const handlePropose = async () => {
    if (!data) return;
    try {
      setIsSubmitting(true);
      const res = await fetch(`/api/contracts/${contractId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contractContent: editContent, finance: localFinance, message: note }),
      });
      if (!res.ok) throw new Error("Failed to propose changes");

      // Reload to pick up the turn change and cleared agreement flags.
      setNote("");
      await fetchData();
      setDocMode(undefined);
      setDocKey((k) => k + 1);
      setToast({ kind: "success", message: "Changes sent. It's now the other party's turn." });
    } catch (err: unknown) {
      setToast({ kind: "error", message: errorText(err) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAgree = async () => {
    if (!data) return;
    try {
      setIsAgreeing(true);
      const res = await fetch(`/api/contracts/${contractId}/agree`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to agree to contract");

      const result = await res.json();
      if (result.status === "active") {
        router.push(`/dashboard/mycontracts/onprogress/${encodeURIComponent(contractId)}`);
        return;
      }
      await fetchData();
      setToast({ kind: "success", message: "Approved. Waiting for the other party to agree." });
    } catch (err: unknown) {
      setToast({ kind: "error", message: errorText(err) });
    } finally {
      setIsAgreeing(false);
    }
  };

  const handleReject = async () => {
    setIsRejecting(true);
    try {
      const res = await fetch(`/api/contracts/${contractId}/reject`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to reject proposal");

      const json = await res.json();
      await fetchData();
      setDocMode(undefined);
      setDocKey((k) => k + 1);
      setToast({ kind: "success", message: json.message || "Proposal rejected." });
    } catch (err: unknown) {
      setToast({ kind: "error", message: errorText(err) });
    } finally {
      setIsRejecting(false);
    }
  };

  const handleDiscard = () => {
    if (!data) return;
    setEditContent(data.contractContent || "");
    setLocalFinance(finance);
    setNote("");
    setToast({ kind: "success", message: "Edits discarded." });
  };

  // Exit the deal (confirmed in the panel, with an optional reason), then show the closed contract.
  const handleTerminate = async (reason: string) => {
    if (!data) return;
    try {
      setIsTerminating(true);
      const res = await fetch(`/api/contracts/${contractId}/terminate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn't exit the deal.");
      router.push(`/dashboard/mycontracts/other/${encodeURIComponent(contractId)}`);
    } catch (err: unknown) {
      setToast({ kind: "error", message: errorText(err) });
    } finally {
      setIsTerminating(false);
    }
  };

  const isOwner = data?.viewerRole === "owner";
  const isMyTurn = !!data && data.currentTurn === (isOwner ? "owner" : "partyB");
  const isFinanceDirty = JSON.stringify(localFinance) !== JSON.stringify(finance);
  const isDirty = !!data && (editContent !== data.contractContent || isFinanceDirty);

  const versions = useMemo(() => (data ? versionsOf(data) : []), [data]);
  const latestStat = useMemo(
    () => (versions.length > 1 ? diffText(versions[versions.length - 2].content, versions[versions.length - 1].content) : null),
    [versions]
  );
  const draftStat = useMemo(
    () => (data && isMyTurn && editContent !== data.contractContent ? diffText(data.contractContent || "", editContent) : null),
    [data, isMyTurn, editContent]
  );
  const reviewChanges = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab"); // Document is the default tab here
    router.replace(`?${params.toString()}`, { scroll: false });
    setDocMode("changes");
    setDocKey((k) => k + 1);
    setTimeout(() => document.getElementById("panel-document")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  return (
    <>
      <ContractDetailsView
        contractId={contractId}
        data={data}
        finance={finance}
        // Only the first load shows the skeleton; refreshes after an action keep the page in place.
        loading={loading && !data}
        error={error}
        backHref={viewHref}
        backLabel="Back to contract"
        tempFinance={localFinance}
        onFinanceChange={setLocalFinance}
        isEditing={isMyTurn}
        editContent={editContent}
        setEditContent={setEditContent}
        documentTabContent={
          data && (
            <NegotiationDocument
              key={`${docKey}-${versions.length}-${data.currentTurn}`}
              contract={data}
              editContent={editContent}
              setEditContent={setEditContent}
              isMyTurn={isMyTurn}
              initialMode={docMode}
            />
          )
        }
        topContent={
          data && (
            <NegotiationControls
              contract={data}
              versions={versions}
              latestStat={latestStat}
              draftStat={draftStat}
              note={note}
              setNote={setNote}
              onReviewChanges={reviewChanges}
              isDirty={isDirty}
              onPropose={handlePropose}
              onAgree={handleAgree}
              onCancel={handleDiscard}
              onReject={handleReject}
              onTerminate={handleTerminate}
              isSubmitting={isSubmitting}
              isAgreeing={isAgreeing}
              isRejecting={isRejecting}
              isTerminating={isTerminating}
            />
          )
        }
      />

      {toast && (
        <div
          role="status"
          className="hive-site fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 md:bottom-6 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl bg-hv-ink! px-4 py-3 text-sm text-white! shadow-lg"
        >
          {toast.kind === "success" ? (
            <CheckCircle2 className="size-4 shrink-0 text-hv-green" />
          ) : (
            <AlertTriangle className="size-4 shrink-0 text-hv-red" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setToast(null)} className="text-white/60 hover:text-white">
            <X className="size-4" />
          </button>
        </div>
      )}
    </>
  );
}
