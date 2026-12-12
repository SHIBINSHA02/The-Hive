// app/(protected)/dashboard/requests/_context/RequestsContext.tsx
// The Requests page's data and state: what was received and sent, the open tab and search (kept in the URL),
// and withdrawing a sent request. Uses the URL, so it needs a <Suspense> above it.
"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createStrictContext } from "@/contexts/createStrictContext";
import { useToast } from "@/contexts/ToastContext";
import { api, contractUrl, messageOf } from "@/lib/api";
import { requestsQuery, useInvalidateContractLists } from "@/lib/queries";
import { useUrlChoice, useUrlSearch } from "@/lib/useUrlState";
import type { RequestContract } from "@/types/dashboard";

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
  confirmWithdraw(): void;
}

const [Provider, useRequests] = createStrictContext<RequestsValue>("Requests");
export { useRequests };

const NONE: RequestContract[] = [];

export function RequestsProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const invalidateContractLists = useInvalidateContractLists();
  const { data, isPending: loading, isLoadingError, error, refetch } = useQuery(requestsQuery());
  // Tab and search live in the URL (?tab=sent&q=...). The URL says "received"/"sent", like the tab labels.
  const [tabParam, setTabParam] = useUrlChoice("tab", "received", ["received", "sent"] as const);
  const [query, setQuery] = useUrlSearch("q");
  const [withdrawTarget, setWithdrawTarget] = useState<RequestContract | null>(null);

  const withdraw = useMutation({
    mutationFn: (request: RequestContract) =>
      api<{ message?: string }>(contractUrl(request._id || request.contractId, "/cancel"), {
        method: "POST",
        fallback: "Couldn't withdraw the request.",
      }),
    onSuccess: ({ message }) => {
      showToast("success", message || "Request withdrawn. It's back in your drafts.");
      return invalidateContractLists(); // the dialog closes once the list is up to date
    },
    onError: (err) => showToast("error", messageOf(err)),
    onSettled: () => setWithdrawTarget(null),
  });

  return (
    <Provider
      value={{
        received: data?.received ?? NONE,
        sent: data?.sent ?? NONE,
        loading,
        error: isLoadingError ? error.message : "",
        reload: () => void refetch(),
        tab: tabParam === "sent" ? "outbox" : "inbox",
        setTab: (tab) => setTabParam(tab === "outbox" ? "sent" : "received"),
        query,
        setQuery,
        withdrawTarget,
        withdrawing: withdraw.isPending,
        askWithdraw: setWithdrawTarget,
        cancelWithdraw: () => setWithdrawTarget(null),
        confirmWithdraw: () => {
          if (withdrawTarget) withdraw.mutate(withdrawTarget);
        },
      }}
    >
      {children}
    </Provider>
  );
}
