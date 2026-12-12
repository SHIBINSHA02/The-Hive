// app/(protected)/dashboard/_context/OverviewContext.tsx
// Everything the Overview page shows, from one request to /api/overview.
"use client";

import { useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { createStrictContext } from "@/contexts/createStrictContext";
import { overviewQuery } from "@/lib/queries";
import type { OverviewData } from "@/types/dashboard";

interface OverviewValue {
  data: OverviewData | null;
  totalContracts: number;
  /** Nothing to show yet; later refreshes happen in the background. */
  loading: boolean;
  /** Set only when there is nothing to show. */
  error: string;
  reload(): void;
}

const [Provider, useOverview] = createStrictContext<OverviewValue>("Overview");
export { useOverview };

export function OverviewProvider({ children }: { children: ReactNode }) {
  const { data = null, isPending: loading, isLoadingError, error, refetch } = useQuery(overviewQuery());

  const value = useMemo(
    () => ({
      data,
      totalContracts: data?.stages.reduce((n, s) => n + s.count, 0) ?? 0,
      loading,
      error: isLoadingError ? error.message : "",
      reload: () => void refetch(),
    }),
    [data, loading, isLoadingError, error, refetch],
  );
  return <Provider value={value}>{children}</Provider>;
}
