// app/(protected)/dashboard/requests/_context/RequestsContext.tsx
// The Requests page's data and state: what was received and sent, the open tab and search (kept in the URL),
// and withdrawing a sent request. Uses the URL, so it needs a <Suspense> above it.
"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createStrictContext } from "@/contexts/createStrictContext";
import { useToast } from "@/contexts/ToastContext";
import { useUrlChoice, useUrlSearch } from "@/lib/useUrlState";
import type { RequestContract } from "../_components/RequestCard";

export type RequestsTab = "inbox" | "outbox";

interface RequestsValue {
  received: RequestContract[];
  sent: RequestContract[];
  loading: boolean;
  error: string;
  reload(): void;

  tab: RequestsTab;
  setTab(tab: RequestsTab): void;
  query: string;
  setQuery(query: string): void;

  /** The request being withdrawn: set while its confirmation is open. */
  withdrawTarget: RequestContract | null;
  withdrawing: boolean;
  askWithdraw(request: RequestContract): void;
  cancelWithdraw(): void;
  confirmWithdraw(): Promise<void>;
}

const [Provider, useRequests] = createStrictContext<RequestsValue>("Requests");
export { useRequests };

export function RequestsProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const [received, setReceived] = useState<RequestContract[]>([]);
  const [sent, setSent] = useState<RequestContract[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Tab and search live in the URL (?tab=sent&q=...). The URL says "received"/"sent", like the tab labels.
  const [tabParam, setTabParam] = useUrlChoice("tab", "received", ["received", "sent"] as const);
  const [query, setQuery] = useUrlSearch("q");
  const [withdrawTarget, setWithdrawTarget] = useState<RequestContract | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);

  const load = useCallback(async (quiet = false) => {
    try {
      if (!quiet) setLoading(true);
      setError("");
      const res = await fetch("/api/contracts/requests");
      if (!res.ok) throw new Error("We couldn't load your requests.");
      const data = await res.json();
      setReceived((Array.isArray(data.received) ? data.received : []).filter(Boolean));
      setSent((Array.isArray(data.sent) ? data.sent : []).filter(Boolean));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const confirmWithdraw = async () => {
    if (!withdrawTarget) return;
    setWithdrawing(true);
    try {
      const id = withdrawTarget._id || withdrawTarget.contractId;
      const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/cancel`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't withdraw the request.");
      showToast("success", data.message || "Request withdrawn. It's back in your drafts.");
      await load(true);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Couldn't withdraw the request.");
    } finally {
      setWithdrawing(false);
      setWithdrawTarget(null);
    }
  };

  return (
    <Provider
      value={{
        received,
        sent,
        loading,
        error,
        reload: () => load(),
        tab: tabParam === "sent" ? "outbox" : "inbox",
        setTab: (tab) => setTabParam(tab === "outbox" ? "sent" : "received"),
        query,
        setQuery,
        withdrawTarget,
        withdrawing,
        askWithdraw: setWithdrawTarget,
        cancelWithdraw: () => setWithdrawTarget(null),
        confirmWithdraw,
      }}
    >
      {children}
    </Provider>
  );
}
