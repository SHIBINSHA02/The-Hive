// contexts/ContractRecordContext.tsx
// The contract being looked at, loaded once per contract and shared by all of its pages (details, document,
// conversation, risk check, editors). Mounted by each .../[contractname]/layout.tsx.
//
// Moving between those pages shows the copy already here at once and refreshes it in the background.
// `isFresh` turns true when that refresh is in: editors wait for it, so nobody edits an outdated copy.
"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useParams, usePathname } from "next/navigation";
import type { Contract, Financial } from "@/types/contract";
import { createStrictContext } from "./createStrictContext";

export interface UserRoles {
  isClient: boolean;
  isContractor: boolean;
  isOwner: boolean;
  isPartyB: boolean;
}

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
  const [contract, setContract] = useState<Contract | null>(null);
  const [finance, setFinance] = useState<Financial | null>(null);
  const [userRoles, setUserRoles] = useState<UserRoles | null>(null);
  const [failure, setFailure] = useState<{ page: string; message: string } | null>(null);
  // The page the data was last loaded for.
  const [freshFor, setFreshFor] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    // An older answer arriving late must not replace a newer one.
    const isLatest = () => request === latestRequest.current;
    try {
      const res = await fetch(`/api/contracts/${encodeURIComponent(contractId)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("We couldn't load this contract.");
      const json = await res.json();
      if (isLatest()) {
        setContract(json.contract);
        setFinance(json.finance ?? null);
        setUserRoles(json.userRoles ?? null);
        setFailure(null);
        setFreshFor(pathname);
      }
      return json.contract as Contract;
    } catch (err) {
      if (isLatest()) setFailure({ page: pathname, message: err instanceof Error ? err.message : "Something went wrong." });
      return null;
    }
  }, [contractId, pathname]);

  // Runs on the first page, and again whenever another page of this contract is opened.
  useEffect(() => {
    refresh();
  }, [refresh]);

  const patchContract = useCallback((patch: Partial<Contract>) => setContract((prev) => (prev ? { ...prev, ...patch } : prev)), []);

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
    [contractId, contractHref, contract, finance, userRoles, error, isFresh, refresh, patchContract],
  );
  return <Provider value={value}>{children}</Provider>;
}
