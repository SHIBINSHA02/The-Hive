// contexts/NegotiationContext.tsx
// The negotiation editor's state (.../negotiate/[contractname]/negotiate): your unsent edits to the text and
// payments, the note that goes with them, what changed between versions, and the moves you can make
// (propose, approve, reject, discard, exit). Read by the status panel, the Document tab and the payment editor.
"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { versionsOf } from "@/components/contract/versionLabels";
import { diffText } from "@/lib/contractVersions";
import type { ContractVersionView, Financial } from "@/types/contract";
import { useContractRecord } from "./ContractRecordContext";
import { createStrictContext } from "./createStrictContext";
import { useToast } from "./ToastContext";

type DocumentMode = "changes" | "edit" | "history";
type Stat = { additions: number; deletions: number } | null;
/** The move being sent to the server, if any. */
type Pending = "propose" | "agree" | "reject" | "exit" | null;

interface Negotiation {
  isMyTurn: boolean;
  isDirty: boolean;
  pending: Pending;
  /** Every version of the text, oldest first. */
  versions: ContractVersionView[];
  /** +/- lines of the latest version against the one before it. */
  latestStat: Stat;
  /** +/- lines of the unsent edits, when there are any. */
  draftStat: Stat;

  /** The text and payments as edited here (the contract's own until you change something). */
  content: string;
  setContent(text: string): void;
  finance: Financial | null;
  setFinance(finance: Financial): void;
  note: string;
  setNote(note: string): void;

  /** View the Document tab opens on (undefined: whatever needs attention) and a key that reopens it. */
  documentMode: DocumentMode | undefined;
  documentKey: string;
  reviewChanges(): void;

  propose(): Promise<void>;
  agree(): Promise<void>;
  reject(): Promise<void>;
  discard(): void;
  /** Walk away from the deal (optional reason). The contract closes as terminated for both sides. */
  exitDeal(reason: string): Promise<void>;
}

const [Provider, useNegotiation, useOptionalNegotiation] = createStrictContext<Negotiation>("Negotiation");
export { useNegotiation, useOptionalNegotiation };

export function NegotiationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const { contractId, contract, finance: savedFinance, refresh } = useContractRecord();

  // null = not edited, so the contract's own text / payments are shown.
  const [draftContent, setContent] = useState<string | null>(null);
  const [draftFinance, setFinance] = useState<Financial | null>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<Pending>(null);
  const [documentMode, setDocumentMode] = useState<DocumentMode | undefined>(undefined);
  const [reopened, setReopened] = useState(0);

  const savedContent = contract?.contractContent ?? "";
  const content = draftContent ?? savedContent;
  const finance = draftFinance ?? savedFinance;
  const isMyTurn = !!contract && contract.currentTurn === (contract.viewerRole === "owner" ? "owner" : "partyB");
  const isDirty = content !== savedContent || JSON.stringify(finance) !== JSON.stringify(savedFinance);

  const versions = useMemo(() => (contract ? versionsOf(contract) : []), [contract]);
  const latestStat = useMemo(
    () => (versions.length > 1 ? diffText(versions[versions.length - 2].content, versions[versions.length - 1].content) : null),
    [versions],
  );
  const draftStat = useMemo(
    () => (isMyTurn && content !== savedContent ? diffText(savedContent, content) : null),
    [isMyTurn, content, savedContent],
  );

  const clearEdits = () => {
    setContent(null);
    setFinance(null);
    setNote("");
  };
  const reopenDocument = (mode?: DocumentMode) => {
    setDocumentMode(mode);
    setReopened((n) => n + 1);
  };

  /** Runs one move: marks it pending, calls the API, and shows a failure as a toast. */
  const move = async (kind: Exclude<Pending, null>, path: string, init: RequestInit, fallback: string, done: (json: { status?: string; message?: string }) => Promise<void> | void) => {
    setPending(kind);
    try {
      const res = await fetch(`/api/contracts/${encodeURIComponent(contractId)}${path}`, {
        ...init,
        ...(init.body ? { headers: { "Content-Type": "application/json" } } : {}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || fallback);
      await done(json);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPending(null);
    }
  };

  const propose = () =>
    move("propose", "", { method: "PATCH", body: JSON.stringify({ contractContent: content, finance, message: note }) }, "Failed to propose changes", async () => {
      // Reload to pick up the turn change and cleared agreement flags.
      await refresh();
      clearEdits();
      reopenDocument();
      showToast("success", "Changes sent. It's now the other party's turn.");
    });

  const agree = () =>
    move("agree", "/agree", { method: "POST" }, "Failed to agree to contract", async ({ status }) => {
      if (status === "active") {
        router.push(`/dashboard/mycontracts/onprogress/${encodeURIComponent(contractId)}`);
        return;
      }
      await refresh();
      clearEdits();
      showToast("success", "Approved. Waiting for the other party to agree.");
    });

  const reject = () =>
    move("reject", "/reject", { method: "POST" }, "Failed to reject proposal", async ({ message }) => {
      await refresh();
      clearEdits();
      reopenDocument();
      showToast("success", message || "Proposal rejected.");
    });

  const exitDeal = (reason: string) =>
    move("exit", "/terminate", { method: "POST", body: JSON.stringify({ reason }) }, "Couldn't exit the deal.", () =>
      router.push(`/dashboard/mycontracts/other/${encodeURIComponent(contractId)}`),
    );

  const discard = () => {
    clearEdits();
    showToast("success", "Edits discarded.");
  };

  const reviewChanges = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab"); // Document is the default tab here
    router.replace(`?${params.toString()}`, { scroll: false });
    reopenDocument("changes");
    setTimeout(() => document.getElementById("panel-document")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  return (
    <Provider
      value={{
        isMyTurn,
        isDirty,
        pending,
        versions,
        latestStat,
        draftStat,
        content,
        setContent,
        finance,
        setFinance,
        note,
        setNote,
        documentMode,
        documentKey: `${reopened}-${versions.length}-${contract?.currentTurn}`,
        reviewChanges,
        propose,
        agree,
        reject,
        discard,
        exitDeal,
      }}
    >
      {children}
    </Provider>
  );
}
