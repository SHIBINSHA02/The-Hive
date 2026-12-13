"use client";

/**
 * create-contract/page.tsx
 * ------------------------
 * Template picker: lists the templates in the registry and starts (or resumes) a draft.
 */

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FileText, Layers, RotateCcw } from "lucide-react";
import { getAllTemplateConfigs, getContractTemplate } from "@/lib/contract-templates/registry";
import { PageShell, btnInk, btnLine, chip, pageTitle } from "@/components/contract/ui";

type Draft = { filled: number; required: number; filledRequired: number };

const storageKey = (type: string) => `contract_draft_${type}`;

/** Reads a saved draft from this browser, if it has anything in it. */
function readDraft(type: string): Draft | null {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey(type)) || "{}") as Record<string, string>;
    const filledKeys = Object.keys(data).filter((k) => typeof data[k] === "string" && data[k].trim() !== "");
    if (filledKeys.length === 0) return null;
    const template = getContractTemplate(type);
    const clauses: unknown = JSON.parse(localStorage.getItem(`${storageKey(type)}_clauses`) || "[]");
    const selected = Array.isArray(clauses) ? clauses.filter((c): c is string => typeof c === "string") : [];
    const steps = template.templateConfig.steps as { fields: readonly string[] }[];
    const requiredKeys = steps.flatMap((s) => s.fields).filter((k) => template.isFieldRequired(k, data, selected));
    return {
      filled: filledKeys.length,
      required: requiredKeys.length,
      filledRequired: requiredKeys.filter((k) => filledKeys.includes(k)).length,
    };
  } catch {
    return null;
  }
}

export default function CreateContractPage() {
  const router = useRouter();
  const templates = getAllTemplateConfigs();
  const [drafts, setDrafts] = useState<Record<string, Draft | null>>({});

  useEffect(() => {
    setDrafts(Object.fromEntries(templates.map((t) => [t.contractType, readDraft(t.contractType)])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const open = (type: string) => router.push(`/dashboard/mycontracts/create-contract/step-1?type=${type}`);
  const startFresh = (type: string) => {
    localStorage.removeItem(storageKey(type));
    localStorage.removeItem(`${storageKey(type)}_clauses`);
    localStorage.removeItem(`${storageKey(type)}_role`);
    open(type);
  };

  return (
    <PageShell>
      <header className="space-y-4">
        <span className={chip}>
          {templates.length} {templates.length === 1 ? "template" : "templates"}
        </span>
        <h1 className={pageTitle}>
          New contract <span className="text-hv-muted">starts from a template.</span>
        </h1>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {templates.map((t) => {
          const draft = drafts[t.contractType];
          const fieldCount = getContractTemplate(t.contractType).templateConfig.steps.reduce(
            (n: number, s: { fields: readonly string[] }) => n + s.fields.filter((k) => !getContractTemplate(t.contractType).contractPlaceholders[k]?.clause).length,
            0
          );
          return (
            <article key={t.contractType} className="flex flex-col sm:min-h-[20rem] rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
              <div className="flex items-start justify-between gap-3">
                <span className="grid size-12 place-items-center rounded-2xl bg-hv-brand-soft text-hv-brand">
                  <FileText className="size-5" />
                </span>
                {t.category && (
                  <span className="rounded-full bg-hv-chip px-3 py-1 text-sm font-medium text-hv-sub">{t.category}</span>
                )}
              </div>

              <h2 className="mt-6 text-2xl font-medium tracking-[-0.04em] text-hv-ink">{t.name}</h2>
              <p className="mt-1 text-[15px] text-hv-sub">{t.description}</p>
              <p className="mt-3 text-sm text-hv-muted">
                {t.steps.length} steps · {fieldCount} fields · live preview
              </p>

              <div className="mt-auto pt-6">
                {draft ? (
                  <>
                    <div className="mb-4 rounded-2xl bg-hv-chip px-4 py-3">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-hv-ink">Draft in progress</span>
                        <span className="tabular-nums text-hv-sub">
                          {draft.filledRequired}/{draft.required} required
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-hv-line">
                        <div
                          className="h-full rounded-full bg-hv-brand"
                          style={{ width: `${draft.required ? (draft.filledRequired / draft.required) * 100 : 0}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => open(t.contractType)} className={`${btnInk} flex-1`}>
                        Continue draft <ArrowRight className="size-4" />
                      </button>
                      <button type="button" onClick={() => startFresh(t.contractType)} className={btnLine}>
                        <RotateCcw className="size-4" /> Start fresh
                      </button>
                    </div>
                  </>
                ) : (
                  <button type="button" onClick={() => open(t.contractType)} className={`${btnInk} w-full`}>
                    Start <ArrowRight className="size-4" />
                  </button>
                )}
              </div>
            </article>
          );
        })}

        <div className="flex flex-col sm:min-h-[20rem] items-center justify-center rounded-[1.75rem] border-2 border-dashed border-hv-line-strong p-5 sm:p-8 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-hv-card text-hv-muted">
            <Layers className="size-5" />
          </span>
          <h2 className="mt-5 text-lg font-medium tracking-[-0.03em] text-hv-ink">More templates on the way</h2>
          <p className="mt-1 max-w-64 text-[15px] text-hv-sub">NDAs, employment and freelance agreements are coming next.</p>
        </div>
      </div>
    </PageShell>
  );
}
