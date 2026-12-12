// contexts/ContractRecordContext.tsx
// The contract being looked at, loaded once per contract and shared by all of its pages (details, document,
// conversation, risk check, editors). Mounted by each .../[contractname]/layout.tsx.
//
// Moving between those pages shows the copy already here at once and refreshes it in the background.
// `isFresh` turns true when that refresh is in: editors wait for it, so nobody edits an outdated copy.
"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useParams, usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { messageOf } from "@/lib/api";
import { contractQuery } from "@/lib/queries";
import type { Contract, Financial } from "@/types/contract";
import type { UserRoles } from "@/types/dashboard";
import { createStrictContext } from "./createStrictContext";

interface ContractRecord {
  contractId: string;
  /** This contract's main page, e.g. /dashboard/mycontracts/draft/123. Its sub-pages hang off it. */
  contractHref: string;
  contract: Contract | null;
  finance: Financial | null;
  userRoles: UserRoles | null;
  /** Nothing to show yet (first load only; later refreshes keep the page in place). */
  loading: boolean;
  /** Why the latest load failed; empty when it worked. */
  error: string;
  /** The data was loaded after the current page was opened. */
  isFresh: boolean;
  /** Loads the contract again. Resolves to the new contract, or null if that failed. */
  refresh(): Promise<Contract | null>;
  /** Change the local copy (e.g. show a new logo before it is saved). */
  patchContract(patch: Partial<Contract>): void;
  setFinance(finance: Financial | null): void;
}

const [Provider, useContractRecord] = createStrictContext<ContractRecord>("ContractRecord");
export { useContractRecord };

/** The contract itself, for components that are only rendered once it has loaded. */
export function useLoadedContract(): Contract {
  const { contract } = useContractRecord();
  if (!contract) throw new Error("useLoadedContract must be used after the contract has loaded.");
  return contract;
}

export function ContractRecordProvider({ children }: { children: ReactNode }) {
  const { contractname } = useParams<{ contractname: string }>();
  // key: another contract starts from scratch instead of showing the previous one's data.
  return (
    <RecordProvider key={contractname} contractId={decodeURIComponent(contractname)}>
      {children}
    </RecordProvider>
  );
}

function RecordProvider({ contractId, children }: { contractId: string; children: ReactNode }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  // Only `refresh` below loads it (the query is disabled), so the text never changes under someone editing it.
  const { data, refetch } = useQuery(contractQuery(contractId));
  const contract = data?.contract ?? null;
  const finance = data?.finance ?? null;
  const userRoles = data?.userRoles ?? null;
  const [failure, setFailure] = useState<{ page: string; message: string } | null>(null);
  // The page the data was last loaded for.
  const [freshFor, setFreshFor] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    const result = await refetch();
    // An older answer arriving late must not count as this page's.
    if (request === latestRequest.current) {
      if (result.isSuccess) {
        setFailure(null);
        setFreshFor(pathname);
      } else {
        setFailure({ page: pathname, message: messageOf(result.error) });
      }
    }
    return result.isSuccess ? result.data.contract : null;
  }, [refetch, pathname]);

  // Runs on the first page, and again whenever another page of this contract is opened.
  useEffect(() => {
    // Sets state only once the server has answered, not during the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  const patchContract = useCallback(
    (patch: Partial<Contract>) => {
      queryClient.setQueryData(contractQuery(contractId).queryKey, (prev) => prev && { ...prev, contract: { ...prev.contract, ...patch } });
    },
    [queryClient, contractId],
  );
  const setFinance = useCallback(
    (next: Financial | null) => {
      queryClient.setQueryData(contractQuery(contractId).queryKey, (prev) => prev && { ...prev, finance: next });
    },
    [queryClient, contractId],
  );

  // "/dashboard/mycontracts/<stage>/<id>" without the sub-page.
  const contractHref = pathname.split("/").slice(0, 5).join("/");
  const isFresh = freshFor === pathname;
  // A failure on the previous page is not this page's: this one is still loading.
  const error = failure?.page === pathname ? failure.message : "";

  const value = useMemo(
    () => ({
      contractId,
      contractHref,
      contract,
      finance,
      userRoles,
      loading: !contract && !error,
      error,
      isFresh,
      refresh,
      patchContract,
      setFinance,
    }),
    [contractId, contractHref, contract, finance, userRoles, error, isFresh, refresh, patchContract, setFinance],
  );
  return <Provider value={value}>{children}</Provider>;
}
