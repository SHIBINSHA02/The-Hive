"use client";

import { FormField } from "@/components/contract/FormField";
import { focusRing } from "@/components/contract/ui";
import { useContract } from "../_context/ContractContext";
import { FieldGroup, StepShell, Tag } from "../_components/StepShell";
import { clauseTitle } from "../_components/useStepStatus";

/** First sentence of a clause, without its heading, numbering or placeholders. */
function clauseSummary(text: string) {
  const body = text
    .trim()
    .split("\n")
    .slice(1)
    .join(" ")
    .replace(/\{\{[^}]+\}\}/g, "…")
    .replace(/\s*\d+\.\s+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sentence = body.split(/(?<=\.)\s/)[0] ?? body;
  return sentence.length > 140 ? `${sentence.slice(0, 137).trimEnd()}…` : sentence;
}

export default function StepFivePage() {
  const { template, selectedClauses, toggleClause } = useContract();
  const clauseIds = Object.keys(template.optionalClauses);

  const fieldsFor = (id: string) =>
    Array.from(new Set(Array.from(template.optionalClauses[id].matchAll(/\{\{([^}]+)\}\}/g), (m) => m[1])));

  return (
    <StepShell index={4}>
      <FieldGroup title="Notices" hint="Where formal notices about this contract are sent.">
        <FormField fieldKey="NOTICE_METHOD" wide />
        <FormField fieldKey="NOTICE_ADDRESS_PARTY_A" />
        <FormField fieldKey="NOTICE_ADDRESS_PARTY_B" />
      </FieldGroup>

      <FieldGroup title="Signatories" hint="The people who will sign for each side.">
        <FormField fieldKey="PARTY_A_SIGNATORY_NAME" />
        <FormField fieldKey="PARTY_A_SIGNATORY_TITLE" />
        <FormField fieldKey="PARTY_B_SIGNATORY_NAME" />
        <FormField fieldKey="PARTY_B_SIGNATORY_TITLE" />
      </FieldGroup>

      <section className="rounded-3xl border border-hv-line p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-medium tracking-[-0.03em] text-hv-ink">Extra clauses</h3>
          <Tag tone={selectedClauses.length ? "brand" : "grey"}>
            {selectedClauses.length} of {clauseIds.length} added
          </Tag>
          <p className="basis-full text-sm text-hv-sub">Optional protections you can add on top of the standard terms.</p>
        </div>

        <ul className="grid gap-2">
          {clauseIds.map((id) => {
            const on = selectedClauses.includes(id);
            const extra = fieldsFor(id);
            return (
              <li key={id} className={`rounded-2xl transition-colors ${on ? "bg-hv-brand-soft/60" : "bg-hv-chip"}`}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => toggleClause(id)}
                  className={`flex w-full items-start gap-4 rounded-2xl p-4 text-left ${focusRing}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium text-hv-ink">{clauseTitle(id)}</span>
                    <span className="mt-0.5 block text-sm text-hv-sub">{clauseSummary(template.optionalClauses[id])}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors ${on ? "bg-hv-brand" : "bg-hv-line-strong"}`}
                  >
                    <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${on ? "left-[1.125rem]" : "left-0.5"}`} />
                  </span>
                </button>
                {on && extra.length > 0 && (
                  <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2">
                    {extra.map((key) => (
                      <FormField key={key} fieldKey={key} />
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </StepShell>
  );
}
