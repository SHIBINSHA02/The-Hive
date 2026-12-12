"use client";

// The contract as it is being written, next to the builder form. The field being edited is highlighted
// and scrolled into view; blanks are labelled chips that jump to the field that fills them.

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowDown, CheckCircle2, FileText, X } from "lucide-react";
import { useContract } from "@/app/(protected)/dashboard/mycontracts/create-contract/_context/ContractContext";
import { focusField } from "@/app/(protected)/dashboard/mycontracts/create-contract/_components/StepShell";
import { STEP_PATHS, fieldHref, stepOfField, type StepConfig } from "@/app/(protected)/dashboard/mycontracts/create-contract/_components/useStepStatus";
import { ContractPaper, MARK_END, MARK_START, PaperProvider } from "./ContractPaper";
import { findSection, headingSlug, parseContract } from "./parseContract";

/** Asks the live preview to scroll to (and briefly tint) the section an add-on clause writes. */
export function showClauseInPreview(clauseId: string) {
  window.dispatchEvent(new CustomEvent("clause-focus", { detail: clauseId }));
}

const NOT_TEXT = new Set(["COMPANY_LOGO", "BACKGROUND_IMAGE", "PARTY_A_SIGNATURE", "PARTY_B_SIGNATURE", "PAYMENT_SCHEDULE"]);

export function LivePreview({ onClose }: { onClose?: () => void } = {}) {
  const { formData, template, selectedClauses, contractType } = useContract();
  const router = useRouter();
  const pathname = usePathname();
  const scrollRef = useRef<HTMLDivElement>(null);
  const blankIndex = useRef(0);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  // FormField announces which field has focus.
  useEffect(() => {
    const onFocus = (e: Event) => setActiveKey((e as CustomEvent<string>).detail);
    window.addEventListener("field-focus", onFocus);
    return () => window.removeEventListener("field-focus", onFocus);
  }, []);

  const steps = template.templateConfig.steps as readonly StepConfig[];
  const hasData = Object.values(formData).some((v) => v && String(v).trim() !== "");

  const { doc, blanks } = useMemo(() => {
    const values: Record<string, string> = { ...(formData as Record<string, string>) };
    const v = activeKey ? values[activeKey] : undefined;
    if (activeKey && v && v.trim() && !NOT_TEXT.has(activeKey) && !v.includes("\n")) values[activeKey] = MARK_START + v + MARK_END;
    const text = template.generateContract({ placeholderValues: values, selectedOptionalClauses: selectedClauses, isDraft: true });
    return { doc: parseContract(text), blanks: (text.match(/\[MISSING:/g) || []).length };
  }, [formData, selectedClauses, template, activeKey]);

  const fieldLabel = (key: string) => String(template.contractPlaceholders[key]?.label ?? key).replace(/\s*\(optional\)\s*$/i, "");

  // Clicking a blank: focus it if it's on this step, otherwise open its step.
  const onBlank = (key: string) => {
    const here = STEP_PATHS.indexOf(pathname.split("/").pop() as (typeof STEP_PATHS)[number]);
    onClose?.();
    if (stepOfField(steps, key) === here) focusField(key);
    else {
      const href = fieldHref(contractType, steps, key);
      if (href) router.push(href);
    }
  };

  // Clause templates in use, to find which section a clause or field writes.
  const clauseTexts = useMemo(() => {
    const core = template.coreClauses as Record<string, string>;
    const optional = template.optionalClauses as Record<string, string>;
    return { ...core, ...Object.fromEntries(selectedClauses.filter((id) => id in optional).map((id) => [id, optional[id]])) };
  }, [template, selectedClauses]);

  const scrollToSection = (slug: string | null, tint: boolean) => {
    const section = slug ? findSection(doc, slug) : undefined;
    const el = section ? scrollRef.current?.querySelector(`[id="${section.id}"]`) : null;
    if (!section || !el) return false;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    if (tint) setFlash(section.id);
    return true;
  };
  const scrollRefFn = useRef(scrollToSection);
  useEffect(() => {
    scrollRefFn.current = scrollToSection;
  });

  // Step 5's protection cards ask to show the section they write.
  useEffect(() => {
    const onClause = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const text = (template.optionalClauses as Record<string, string>)[id] ?? (template.coreClauses as Record<string, string>)[id];
      if (text) scrollRefFn.current(headingSlug(text), true);
    };
    window.addEventListener("clause-focus", onClause);
    return () => window.removeEventListener("clause-focus", onClause);
  }, [template]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2500);
    return () => clearTimeout(t);
  }, [flash]);

  // Bring the field being edited into view (only when the focused field changes, not on every keystroke).
  // Fields that only choose wording (lists, numbers inside a sentence) may have no highlighted text: then
  // show the section that uses them.
  useEffect(() => {
    if (!activeKey) return;
    const t = setTimeout(() => {
      const mark = scrollRef.current?.querySelector(".active-highlight");
      if (mark) {
        mark.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      const uses = new RegExp(`\\{\\{(?:#if\\s+!?)?${activeKey}\\b`);
      const clause = Object.values(clauseTexts).find((text) => uses.test(text) && headingSlug(text));
      if (clause) scrollRefFn.current(headingSlug(clause), false);
    }, 150);
    return () => clearTimeout(t);
  }, [activeKey, clauseTexts]);

  const nextBlank = () => {
    const list = scrollRef.current?.querySelectorAll<HTMLElement>(".missing-token");
    if (!list?.length) return;
    const el = list[blankIndex.current % list.length];
    blankIndex.current += 1;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.animate([{ boxShadow: "0 0 0 4px rgb(37 99 235 / 0.4)" }, { boxShadow: "0 0 0 0 rgb(37 99 235 / 0)" }], { duration: 1100 });
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[1.75rem] bg-hv-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-hv-line py-3 pl-5 pr-3 sm:pl-6">
        <div className="mr-auto min-w-0">
          <h2 className="text-[15px] font-medium text-hv-ink">Live preview</h2>
          <p className="truncate text-xs text-hv-muted">Click a highlighted blank to fill it in</p>
        </div>
        {hasData &&
          (blanks > 0 ? (
            <button
              type="button"
              onClick={nextBlank}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-hv-blue-soft px-3.5 text-sm font-medium text-hv-blue ring-1 ring-inset ring-hv-blue/25 transition-colors hover:bg-hv-blue/15"
            >
              <span className="tabular-nums">{blanks}</span> {blanks === 1 ? "blank" : "blanks"}
              <ArrowDown className="size-3.5" />
            </button>
          ) : (
            <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-hv-green-soft px-3.5 text-sm font-medium text-hv-green">
              <CheckCircle2 className="size-4" /> Complete
            </span>
          ))}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-hv-chip text-hv-ink hover:bg-hv-line"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      <div ref={scrollRef} className="@container min-h-0 flex-1 overflow-y-auto bg-hv-chip p-2 sm:p-4">
        {!hasData ? (
          <div className="grid h-full min-h-80 place-items-center rounded-2xl bg-hv-card p-4 sm:p-8 text-center">
            <div>
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-hv-chip">
                <FileText className="size-6 text-hv-muted" />
              </span>
              <h3 className="mt-5 text-lg font-medium tracking-[-0.02em] text-hv-ink">Your contract appears here</h3>
              <p className="mx-auto mt-1 max-w-64 text-sm text-hv-sub">Start filling in the form and the document writes itself as you type.</p>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-[46rem] rounded-xl bg-white px-4 py-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_30px_rgba(0,0,0,0.05)] @md:px-8 @md:py-10 @2xl:px-12 @2xl:py-12">
            <PaperProvider
              kicker={template.templateConfig.name}
              logo={formData.COMPANY_LOGO || undefined}
              fieldLabel={fieldLabel}
              activeKey={activeKey}
              onBlank={onBlank}
            >
              <ContractPaper doc={doc} compact highlightSection={flash} />
            </PaperProvider>
          </div>
        )}
      </div>
    </div>
  );
}
