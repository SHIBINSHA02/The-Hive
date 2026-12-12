// contexts/NegotiationContext.tsx
// The negotiation editor's state (.../negotiate/[contractname]/negotiate): your unsent edits to the text and
// payments, the note that goes with them, what changed between versions, and the moves you can make
// (propose, approve, reject, discard, exit). Read by the status panel, the Document tab and the payment editor.
"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { versionsOf } from "@/components/contract/versionLabels";
import { api, contractUrl, messageOf } from "@/lib/api";
import { useInvalidateContractLists } from "@/lib/queries";
import { diffText } from "@/lib/contractVersions";
import type { ContractVersionView, Financial } from "@/types/contract";
import { useContractRecord } from "./ContractRecordContext";
import { createStrictContext } from "./createStrictContext";
import { useToast } from "./ToastContext";

type DocumentMode = "changes" | "edit" | "history";
type Stat = { additions: number; deletions: number } | null;
/** The move being sent to the server, if any. */
type Pending = "propose" | "agree" | "reject" | "exit" | null;

type MoveResult = { status?: string; message?: string };
interface Move {
  kind: Exclude<Pending, null>;
  path: string;
  method: "POST" | "PATCH";
  body?: unknown;
  fallback: string;
  /** What to do once the server has accepted it; the move stays pending until this is done. */
  done(result: MoveResult): Promise<void> | void;
}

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
  const invalidateContractLists = useInvalidateContractLists();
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

  /** Runs one move: calls the API, and shows a failure as a toast. */
  const { mutateAsync, isPending, variables } = useMutation({
    mutationFn: async ({ path, method, body, fallback, done }: Move) => {
      const result = await api<MoveResult>(contractUrl(contractId, path), { method, body, fallback });
      void invalidateContractLists();
      await done(result);
    },
    onError: (err) => showToast("error", messageOf(err)),
  });
  const pending: Pending = isPending ? variables.kind : null;
  const move = (m: Move) => mutateAsync(m).catch(() => {}); // already shown as a toast

  const propose = () =>
    move({
      kind: "propose",
      path: "",
      method: "PATCH",
      body: { contractContent: content, finance, message: note },
      fallback: "Failed to propose changes",
      done: async () => {
        // Reload to pick up the turn change and cleared agreement flags.
        await refresh();
        clearEdits();
        reopenDocument();
        showToast("success", "Changes sent. It's now the other party's turn.");
      },
    });

  const agree = () =>
    move({
      kind: "agree",
      path: "/agree",
      method: "POST",
      fallback: "Failed to agree to contract",
      done: async ({ status }) => {
        if (status === "active") {
          router.push(`/dashboard/mycontracts/onprogress/${encodeURIComponent(contractId)}`);
          return;
        }
        await refresh();
        clearEdits();
        showToast("success", "Approved. Waiting for the other party to agree.");
      },
    });

  const reject = () =>
    move({
      kind: "reject",
      path: "/reject",
      method: "POST",
      fallback: "Failed to reject proposal",
      done: async ({ message }) => {
        await refresh();
        clearEdits();
        reopenDocument();
        showToast("success", message || "Proposal rejected.");
      },
    });

  const exitDeal = (reason: string) =>
    move({
      kind: "exit",
      path: "/terminate",
      method: "POST",
      body: { reason },
      fallback: "Couldn't exit the deal.",
      done: () => router.push(`/dashboard/mycontracts/other/${encodeURIComponent(contractId)}`),
    });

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
