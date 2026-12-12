"use client";

/**
 * create-contract/layout.tsx
 * --------------------------
 * Shell of the contract builder: header, stepper, and the form / live-preview split.
 * The template picker (/create-contract) renders on its own.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Eye, RotateCcw } from "lucide-react";
import { isValidContractType } from "@/lib/contract-templates/registry";
import { LivePreview } from "@/components/contract/LivePreview";
import { PageShell, btnInk, chip, focusRing, pageTitle } from "@/components/contract/ui";
import { ContractProvider, useContract } from "./_context/ContractContext";
import { STEP_LABELS, STEP_PATHS, REVIEW_INDEX, builderHref, useStepStatus } from "./_components/useStepStatus";

export default function CreateContractLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const type = searchParams.get("type");

  if (pathname.endsWith("/create-contract")) return <>{children}</>;

  if (!type || !isValidContractType(type)) {
    return (
      <PageShell>
        <div className="mx-auto mt-10 max-w-lg rounded-[1.75rem] bg-hv-card p-4 sm:p-8 text-center">
          <h1 className="text-2xl font-medium tracking-[-0.03em] text-hv-ink">Pick a template first</h1>
          <p className="mt-2 text-[15px] text-hv-sub">This link doesn&apos;t say which kind of contract to create.</p>
          <Link href="/dashboard/mycontracts/create-contract" className={`${btnInk} mt-6`}>
            See templates
          </Link>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <ContractProvider contractType={type}>
        <Builder>{children}</Builder>
      </ContractProvider>
    </PageShell>
  );
}

function currentIndex(pathname: string) {
  const i = STEP_PATHS.indexOf(pathname.split("/").pop() as (typeof STEP_PATHS)[number]);
  return i === -1 ? 0 : i;
}

function Builder({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { template } = useContract();
  const index = currentIndex(pathname);
  const isReview = index === REVIEW_INDEX;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-4">
          <Link href="/dashboard/mycontracts/create-contract" className={`${chip} gap-1.5 transition-colors hover:text-hv-ink ${focusRing}`}>
            <ArrowLeft className="size-3.5" />
            {template.templateConfig.name}
          </Link>
          <h1 className={pageTitle}>
            New contract{" "}
            <span className="text-hv-muted">{isReview ? "ready for a last look." : "saved as you type."}</span>
          </h1>
        </div>
        <StartOver />
      </header>

      <Stepper index={index} />

      {isReview ? (
        children
      ) : (
        // Side by side only from xl: below that (sidebar + two columns) each half is too narrow to read,
        // so the form gets the full width and the preview opens from the floating button instead.
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="min-w-0 rounded-[1.75rem] bg-hv-card p-3 sm:p-8">{children}</div>
          <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] min-w-0 xl:block">
            <LivePreview />
          </aside>
          <MobilePreview />
        </div>
      )}
    </>
  );
}

function Stepper({ index }: { index: number }) {
  const router = useRouter();
  const { contractType } = useContract();
  const { isComplete, isReachable, filledRequired, totalRequired, progress } = useStepStatus();

  return (
    <nav aria-label="Builder steps" className="rounded-[1.75rem] bg-hv-card p-3 sm:p-4">
      <ol className="-m-1 flex gap-1 p-1 hv-scroll-x">
        {STEP_LABELS.map((label, i) => {
          const active = i === index;
          const done = !active && i !== REVIEW_INDEX && isComplete(i);
          const locked = !isReachable(i);
          return (
            <li key={label} className="shrink-0 snap-start sm:flex-1">
              <button
                type="button"
                disabled={locked}
                aria-current={active ? "step" : undefined}
                onClick={() => router.push(builderHref(contractType, i))}
                className={`flex h-11 w-full items-center gap-2.5 rounded-full pl-1.5 pr-4 text-[15px] font-medium transition-colors ${focusRing} ${
                  active
                    ? "bg-hv-ink text-white"
                    : locked
                      ? "cursor-not-allowed text-hv-muted"
                      : "text-hv-ink hover:bg-hv-chip"
                }`}
              >
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-full text-sm ${
                    active ? "bg-white/15" : done ? "bg-hv-green-soft text-hv-green" : "bg-hv-chip"
                  }`}
                >
                  {done ? <Check className="size-4" strokeWidth={2.5} /> : i + 1}
                </span>
                <span className={active ? "" : "hidden md:inline"}>{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 flex items-center gap-3 px-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-hv-chip">
          <div className="h-full rounded-full bg-hv-brand transition-[width] duration-500" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
        <p className="shrink-0 text-sm tabular-nums text-hv-sub">
          {filledRequired} of {totalRequired} required
        </p>
      </div>
    </nav>
  );
}

function StartOver() {
  const router = useRouter();
  const { resetForm, contractType } = useContract();
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={`-ml-4 inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium text-hv-sub sm:ml-0 transition-colors hover:bg-hv-card hover:text-hv-ink ${focusRing}`}
      >
        <RotateCcw className="size-4" /> Start over
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label="Clear this draft?" className="flex items-center gap-2 rounded-full bg-hv-card p-1.5 pl-4 text-sm">
      <span className="text-hv-ink">Clear every field?</span>
      <button
        type="button"
        onClick={() => {
          resetForm();
          setConfirming(false);
          router.push(builderHref(contractType, 0));
        }}
        className={`h-8 rounded-full bg-hv-red px-3.5 font-medium text-white hover:opacity-90 ${focusRing}`}
      >
        Clear
      </button>
      <button type="button" onClick={() => setConfirming(false)} className={`h-8 rounded-full px-3.5 font-medium text-hv-sub hover:bg-hv-chip ${focusRing}`}>
        Cancel
      </button>
    </div>
  );
}

/** Below `xl` the preview opens in a sheet from a floating button. */
function MobilePreview() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-hv-ink px-5 text-[15px] font-medium text-white shadow-lg md:bottom-6 md:right-6 ${focusRing}`}
      >
        <Eye className="size-4" /> Preview
      </button>
      {open && (
        <div className="fixed inset-0 z-[80] flex flex-col justify-end bg-hv-ink/40 motion-safe:animate-[hv-in_0.2s_ease-out]" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Contract preview"
            className="h-[88dvh] motion-safe:animate-[hv-up_0.3s_ease-out]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-full [&>div]:rounded-b-none">
              <LivePreview onClose={() => setOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
