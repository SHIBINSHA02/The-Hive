// components/contract/DocumentView.tsx
// The contract document on its own page: the text in the main panel (scrolls inside on xl) and a small
// sidebar: switch between the current version and the changes, plus the payment terms and clauses.
// Used by the .../[contractname]/document pages.
"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, usePathname } from "next/navigation";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ReactDiffViewer from "react-diff-viewer-continued";
import { AlertTriangle, ArrowLeft, Check, FileText } from "lucide-react";
import { Money } from "@/components/preferences/PreferencesProvider";
import { formatDate } from "@/components/dashboard/contractStatus";
import type { Contract, Financial } from "@/types/contract";
import { PageShell, chip, fillMin, focusRing, pageTitle, tile } from "./ui";
import { useUrlChoice } from "@/lib/useUrlState";

// useSearchParams (Current/Changes in the URL) needs a Suspense boundary in the App Router.
export default function DocumentView() {
  return (
    <Suspense fallback={null}>
      <DocumentPage />
    </Suspense>
  );
}

function DocumentPage() {
  const { contractname } = useParams();
  const contractId = decodeURIComponent(contractname as string);
  const pathname = usePathname();
  const backHref = pathname.replace(/\/document\/?$/, "");

  const [contract, setContract] = useState<Contract | null>(null);
  const [finance, setFinance] = useState<Financial | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Current / Changes lives in the URL (?view=changes).
  const [view, setView] = useUrlChoice("view", "current", ["current", "changes"] as const);
  const showChanges = view === "changes";
  const setShowChanges = (on: boolean) => setView(on ? "changes" : "current");

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/contracts/${contractId}`, { cache: "no-store" });
        if (!res.ok) throw new Error("We couldn't load this contract.");
        const data = await res.json();
        setContract(data.contract);
        setFinance(data.finance ?? null);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoading(false);
      }
    })();
  }, [contractId]);

  const backLink = (
    <Link
      href={backHref}
      className={`inline-flex items-center gap-2 rounded-full text-sm font-medium text-hv-sub transition-colors hover:text-hv-ink ${focusRing}`}
    >
      <ArrowLeft className="size-4" />
      Back to contract
    </Link>
  );

  if (loading)
    return (
      <PageShell fill>
        {backLink}
        <div className="animate-pulse space-y-8 xl:flex xl:min-h-0 xl:flex-1 xl:flex-col" aria-busy="true">
          <div className="space-y-4">
            <div className="h-7 w-40 rounded-full bg-hv-card" />
            <div className="h-12 w-2/3 rounded-xl bg-hv-card" />
          </div>
          <div className={`grid gap-6 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_22rem] ${fillMin}`}>
            <div className="h-96 rounded-3xl bg-hv-card xl:h-auto" />
            <div className="h-48 rounded-3xl bg-hv-card xl:self-start" />
          </div>
        </div>
      </PageShell>
    );

  if (error || !contract)
    return (
      <PageShell>
        {backLink}
        <div className={`${tile} flex items-center gap-3 text-hv-red`}>
          <AlertTriangle className="size-5 shrink-0" />
          <p className="text-[15px]">{error || "Contract not found."}</p>
        </div>
      </PageShell>
    );

  const history = contract.versionHistory ?? [];
  const hasHistory = history.length > 0;
  const lastChange = hasHistory ? formatDate(history[history.length - 1].updatedAt) : null;
  const diffOn = showChanges && hasHistory;
  const clauses = contract.clauses ?? [];
  const milestones = finance?.milestones ?? [];
  const sideHeading = "text-lg font-medium tracking-[-0.02em] text-hv-ink";

  return (
    <PageShell fill>
      <header className="space-y-6">
        {backLink}
        <div>
          <p className={chip}>{contract.contractTitle || "Contract"}</p>
          <h1 className={`mt-4 ${pageTitle}`}>Document</h1>
        </div>
      </header>

      <div className={`grid gap-6 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[minmax(0,1fr)] ${fillMin}`}>
        {/* The document: one panel, scrolls inside on xl */}
        <section className="rounded-3xl bg-hv-card xl:min-h-0 xl:overflow-y-auto">
          {diffOn ? (
            <div className="overflow-x-auto p-2">
              <ReactDiffViewer
                oldValue={history[history.length - 1].contentSnapshot}
                newValue={contract.contractContent || ""}
                splitView={true}
                useDarkTheme={false}
                leftTitle="Previous version"
                rightTitle="Current version"
              />
            </div>
          ) : contract.contractContent ? (
            <article className="prose prose-zinc max-w-none p-6 prose-headings:font-medium prose-headings:tracking-tight sm:p-8">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{contract.contractContent}</ReactMarkdown>
            </article>
          ) : (
            <div className="flex h-full flex-col items-center justify-center px-6 py-16 text-center">
              <FileText className="size-7 text-hv-muted" />
              <p className="mt-3 text-[15px] font-medium text-hv-ink">No document text</p>
              <p className="mt-1 max-w-sm text-sm text-hv-sub">The contract body hasn&apos;t been written yet.</p>
            </div>
          )}
        </section>

        {/* Sidebar: versions, payments, clauses. Only as tall as its content; scrolls if the window is short. */}
        <aside className="flex flex-col gap-6 xl:max-h-full xl:self-start xl:overflow-y-auto">
          <section className={tile}>
            <h2 className={sideHeading}>Versions</h2>

            {hasHistory ? (
              <>
                <div className="mt-4 flex gap-1 rounded-full bg-hv-chip p-1.5" role="group" aria-label="Show">
                  {[
                    { v: false, text: "Current" },
                    { v: true, text: "Changes" },
                  ].map((o) => (
                    <button
                      key={o.text}
                      type="button"
                      aria-pressed={showChanges === o.v}
                      onClick={() => setShowChanges(o.v)}
                      className={`h-10 flex-1 rounded-full px-4 text-[15px] font-medium transition-colors ${focusRing} ${
                        showChanges === o.v ? "bg-hv-ink text-white" : "text-hv-sub hover:text-hv-ink"
                      }`}
                    >
                      {o.text}
                    </button>
                  ))}
                </div>
                <dl className="mt-4 divide-y divide-hv-line text-[15px]">
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-hv-sub">Earlier versions</dt>
                    <dd className="font-medium tabular-nums text-hv-ink">{history.length}</dd>
                  </div>
                  {lastChange && (
                    <div className="flex items-baseline justify-between gap-4 pt-3">
                      <dt className="text-hv-sub">Last changed</dt>
                      <dd className="font-medium text-hv-ink">{lastChange}</dd>
                    </div>
                  )}
                </dl>
              </>
            ) : (
              <p className="mt-3 text-[15px] text-hv-sub">This is the first version. Changes will show here once someone edits it.</p>
            )}
          </section>

          <section className={tile}>
            <h2 className={sideHeading}>Payments</h2>
            {finance ? (
              <>
                <dl className="mt-4 divide-y divide-hv-line text-[15px]">
                  {[
                    { k: "Total", v: finance.totalAmount, tone: "text-hv-ink" },
                    { k: "Paid", v: finance.paidAmount, tone: "text-hv-green" },
                    { k: "Remaining", v: finance.dueAmount, tone: "text-hv-brand" },
                  ].map((row) => (
                    <div key={row.k} className="flex items-baseline justify-between gap-4 py-3 first:pt-0">
                      <dt className="text-hv-sub">{row.k}</dt>
                      <dd className={`min-w-0 truncate text-right font-medium tabular-nums ${row.tone}`}>
                        <Money amount={row.v || 0} currency={finance.currency} digits={0} />
                      </dd>
                    </div>
                  ))}
                </dl>

                {milestones.length > 0 && (
                  <ol className="mt-3 space-y-2">
                    {milestones.map((m, idx) => (
                      <li key={idx} className="flex items-center gap-3 rounded-2xl bg-hv-chip px-4 py-3">
                        <span
                          className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-medium tabular-nums ${
                            m.isPaid ? "bg-hv-green-soft text-hv-green" : "bg-white text-hv-sub"
                          }`}
                        >
                          {m.isPaid ? <Check className="size-3.5" /> : idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-hv-ink">{m.title || `Installment ${idx + 1}`}</p>
                          <p className="text-xs text-hv-sub">
                            {m.isPaid ? "Paid" : `Due ${formatDate(m.dueDate) ?? "—"}`}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-medium tabular-nums text-hv-ink">
                          <Money amount={m.amount} currency={finance.currency} digits={0} />
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            ) : (
              <p className="mt-3 text-[15px] text-hv-sub">No payment terms set yet.</p>
            )}
          </section>

          <section className={tile}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className={sideHeading}>Clauses</h2>
              {clauses.length > 0 && <span className="text-sm tabular-nums text-hv-muted">{clauses.length}</span>}
            </div>
            {clauses.length > 0 ? (
              <ol className="mt-4 divide-y divide-hv-line">
                {clauses.map((c, idx) => (
                  <li key={idx} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="w-5 shrink-0 text-sm tabular-nums text-hv-muted">{idx + 1}.</span>
                    <p className="text-sm leading-relaxed text-hv-body">{c}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-[15px] text-hv-sub">No clauses listed.</p>
            )}
          </section>
        </aside>
      </div>
    </PageShell>
  );
}
