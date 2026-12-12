"use client";

// Frame shared by every builder step: heading, the step's content, and Back / Continue.
// Continue is never a dead button: while required fields are empty it marks them and jumps to the first.

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ArrowRight } from "lucide-react";
import { btnInk, btnLine } from "@/components/contract/ui";
import { useContract } from "../_context/ContractContext";
import { builderHref, REVIEW_INDEX, useStepGuard, useStepStatus } from "./useStepStatus";

const ShowErrorsContext = createContext(false);
/** True once the user tried to continue with required fields empty; fields then show "Required". */
export const useShowErrors = () => useContext(ShowErrorsContext);

export function focusField(key: string) {
  const wrapper = document.querySelector<HTMLElement>(`[data-field="${key}"]`);
  if (!wrapper) return;
  wrapper.scrollIntoView({ behavior: "smooth", block: "center" });
  wrapper.querySelector<HTMLElement>("input:not([type=file]), textarea, select, button")?.focus({ preventScroll: true });
}

export function StepShell({ index, children }: { index: number; children: ReactNode }) {
  const router = useRouter();
  const { contractType } = useContract();
  const { steps, missing } = useStepStatus();
  const [showErrors, setShowErrors] = useState(false);
  useStepGuard(index);

  // Links like ".../step-3?type=...#field-PAYMENT_METHOD" (from blanks in the preview) focus that field.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#field-")) return;
    const t = setTimeout(() => {
      focusField(decodeURIComponent(hash.slice(7)));
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }, 350);
    return () => clearTimeout(t);
  }, [index]);

  const step = steps[index];
  const left = missing[index];
  const isLast = index === steps.length - 1;

  const onContinue = () => {
    if (left.length > 0) {
      setShowErrors(true);
      focusField(left[0]);
      return;
    }
    router.push(builderHref(contractType, isLast ? REVIEW_INDEX : index + 1));
  };

  return (
    <ShowErrorsContext.Provider value={showErrors}>
      <div className="flex flex-col gap-5 sm:gap-8">
        <header>
          <p className="text-sm font-medium text-hv-brand">
            Step {index + 1} of {steps.length}
          </p>
          <h2 className="mt-1 text-[1.75rem] font-medium leading-tight tracking-[-0.04em] text-hv-ink">{step.title}</h2>
          <p className="mt-1 text-[15px] text-hv-sub">{step.description}</p>
        </header>

        <div className="flex flex-col gap-4">{children}</div>

        {/* Phones: one row, round Back + wide Continue (the "fields left" note sits above). */}
        <footer className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-hv-line pt-5 sm:flex-nowrap sm:justify-between sm:pt-6">
          {left.length > 0 && (
            <p
              className={`w-full text-center text-sm sm:order-2 sm:ml-auto sm:w-auto sm:text-right ${showErrors ? "text-hv-red" : "text-hv-muted"}`}
              aria-live="polite"
            >
              {left.length} required {left.length === 1 ? "field" : "fields"} left
            </p>
          )}
          <Link
            href={index === 0 ? "/dashboard/mycontracts/create-contract" : builderHref(contractType, index - 1)}
            aria-label={index === 0 ? "Back to templates" : "Back"}
            className={`${btnLine} w-12 shrink-0 px-0 sm:order-1 sm:w-auto sm:px-6`}
          >
            <ChevronLeft className="size-[1.125rem]" strokeWidth={2.25} />
            <span className="hidden sm:inline">{index === 0 ? "Templates" : "Back"}</span>
          </Link>
          <button type="button" onClick={onContinue} className={`${btnInk} min-w-0 flex-1 px-4 sm:order-3 sm:flex-none sm:px-6`}>
            <span className="truncate">
              {isLast ? "Review contract" : <>Continue<span className="hidden sm:inline"> to {steps[index + 1]?.title ?? "next step"}</span></>}
            </span>
            <ArrowRight className="size-4 shrink-0" />
          </button>
        </footer>
      </div>
    </ShowErrorsContext.Provider>
  );
}

/** Titled box that groups related fields; two columns from `sm`, long text fields span both. */
export function FieldGroup({
  title,
  hint,
  badge,
  children,
}: {
  title: string;
  hint?: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-hv-line p-3.5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-medium tracking-[-0.03em] text-hv-ink">{title}</h3>
        {badge}
        {hint && <p className="basis-full text-sm text-hv-sub">{hint}</p>}
      </div>
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/** Small rounded label used next to group titles. */
export function Tag({ children, tone = "grey" }: { children: ReactNode; tone?: "grey" | "brand" | "green" | "amber" }) {
  const tones = {
    grey: "bg-hv-chip text-hv-sub",
    brand: "bg-hv-brand-soft text-hv-brand",
    green: "bg-hv-green-soft text-hv-green",
    amber: "bg-amber-50 text-amber-800",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}
