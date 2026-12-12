// app/(protected)/dashboard/_context/OverviewContext.tsx
// Everything the Overview page shows, from one request to /api/overview.
"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { createStrictContext } from "@/contexts/createStrictContext";

interface OverviewData {
  fullName: string | null;
  attention: { key: string; title: string; company: string; reason: string; href: string }[];
  upcoming: { key: string; date: string; title: string; detail: string; href: string }[];
  ratesDate?: string | null;
  money: { currency: string; contracts: number; total: string; paid: string; outstanding: string; outstandingShort: string; paidPercent: number }[];
  stages: { key: string; label: string; count: number }[];
  recent: { _id: string; title: string; company: string; status: string; updatedAt: string | null; href: string }[];
}

interface OverviewValue {
  data: OverviewData | null;
  totalContracts: number;
  loading: boolean;
  error: string;
  reload(): void;
}

const [Provider, useOverview] = createStrictContext<OverviewValue>("Overview");
export { useOverview };

export function OverviewProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("/api/overview");
      if (!res.ok) throw new Error("We couldn't load your overview.");
      setData(await res.json());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const totalContracts = data?.stages.reduce((n, s) => n + s.count, 0) ?? 0;
  const value = useMemo(() => ({ data, totalContracts, loading, error, reload }), [data, totalContracts, loading, error, reload]);
  return <Provider value={value}>{children}</Provider>;
}
