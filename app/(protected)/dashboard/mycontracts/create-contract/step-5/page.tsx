"use client";

// Step 5: where notices go, who signs, and the add-on protections. Each protection is a card with a
// switch; turning it on prefills its settings with sensible defaults, shows them for editing, and
// scrolls the live preview to the section it writes. Its settings are required only while it's on.

import { Copy, Eye, ShieldCheck } from "lucide-react";
import { FormField } from "@/components/contract/FormField";
import { showClauseInPreview } from "@/components/contract/LivePreview";
import { focusRing } from "@/components/contract/ui";
import { useContract } from "../_context/ContractContext";
import { FieldGroup, StepShell, Tag } from "../_components/StepShell";
import { useStepStatus } from "../_components/useStepStatus";

const isFilled = (v?: string) => !!v && v.trim() !== "";

export default function StepFivePage() {
  const { template, formData, updateFields, selectedClauses, toggleClause, creatorRole } = useContract();
  const { missing } = useStepStatus();
  const missingHere = new Set(missing[4] ?? []);
  const catalog = template.clauseCatalog;
  const onCount = catalog.filter((c) => selectedClauses.includes(c.id)).length;

  const byEmail = formData.NOTICE_METHOD === "Email";
  const copyFor = (side: "A" | "B") => (byEmail ? formData[`PARTY_${side}_EMAIL`] : formData[`PARTY_${side}_ADDRESS`]);

  const copyButton = (side: "A" | "B") => {
    const source = copyFor(side);
    const target = `NOTICE_ADDRESS_PARTY_${side}`;
    if (!isFilled(source) || formData[target] === source) return null;
    return (
      <button
        type="button"
        onClick={() => updateFields({ [target]: source })}
        className={`inline-flex h-8 items-center gap-1.5 self-start rounded-full bg-hv-chip px-3 text-xs font-medium text-hv-ink hover:bg-hv-line ${focusRing}`}
      >
        <Copy className="size-3.5" /> Use Party {side}&apos;s {byEmail ? "email" : "address"}
      </button>
    );
  };

  // Signatory defaults to the party's own name when that party is an individual.
  const signatoryButton = (side: "A" | "B") => {
    const name = formData[`PARTY_${side}_NAME`];
    const key = `PARTY_${side}_SIGNATORY_NAME`;
    if (!isFilled(name) || isFilled(formData[key])) return null;
    return (
      <button
        type="button"
        onClick={() =>
          updateFields({
            [key]: name!,
            ...(formData[`PARTY_${side}_TYPE`] === "Individual" && !isFilled(formData[`PARTY_${side}_SIGNATORY_TITLE`])
              ? { [`PARTY_${side}_SIGNATORY_TITLE`]: "Self" }
              : {}),
          })
        }
        className={`inline-flex h-8 items-center gap-1.5 self-start rounded-full bg-hv-chip px-3 text-xs font-medium text-hv-ink hover:bg-hv-line sm:col-span-2 ${focusRing}`}
      >
        <Copy className="size-3.5" /> {name} signs for Party {side}
      </button>
    );
  };

  return (
    <StepShell index={4}>
      <FieldGroup title="Notices" hint="Where formal notices (termination, breach, disputes) are sent.">
        <FormField fieldKey="NOTICE_METHOD" wide />
        <div className="flex min-w-0 flex-col gap-2">
          <FormField fieldKey="NOTICE_ADDRESS_PARTY_A" />
          {copyButton("A")}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <FormField fieldKey="NOTICE_ADDRESS_PARTY_B" />
          {copyButton("B")}
        </div>
      </FieldGroup>

      <FieldGroup title="Signatories" hint="The people who will sign for each side.">
        {creatorRole !== "client" && signatoryButton("A")}
        <FormField fieldKey="PARTY_A_SIGNATORY_NAME" />
        <FormField fieldKey="PARTY_A_SIGNATORY_TITLE" />
        {creatorRole !== "contractor" && signatoryButton("B")}
        <FormField fieldKey="PARTY_B_SIGNATORY_NAME" />
        <FormField fieldKey="PARTY_B_SIGNATORY_TITLE" />
      </FieldGroup>

      <section className="rounded-3xl border border-hv-line p-3.5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-medium tracking-[-0.03em] text-hv-ink">Protections</h3>
          <Tag tone={onCount ? "brand" : "grey"}>
            {onCount} of {catalog.length} on
          </Tag>
          <p className="basis-full text-sm text-hv-sub">
            Each one writes its own section into the contract using the settings you choose. Confidentiality, IP ownership,
            liability and termination are always included.
          </p>
        </div>

        <ul className="grid gap-3">
          {catalog.map((c) => {
            const on = selectedClauses.includes(c.id);
            const unfinished = on && c.fields.some((k) => missingHere.has(k));
            return (
              <li
                key={c.id}
                className={`rounded-2xl transition-colors ${on ? "bg-hv-card ring-2 ring-hv-brand" : "bg-hv-chip"}`}
              >
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => {
                    toggleClause(c.id);
                    if (!on) setTimeout(() => showClauseInPreview(c.id), 60);
                  }}
                  className={`flex w-full items-start gap-4 rounded-2xl p-4 text-left ${focusRing}`}
                >
                  <span
                    className={`grid size-10 shrink-0 place-items-center rounded-full ${on ? "bg-hv-brand text-white" : "bg-hv-card text-hv-sub"}`}
                  >
                    <ShieldCheck className="size-[1.125rem]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[15px] font-medium text-hv-ink">{c.title}</span>
                      {c.recommended && !on && <Tag tone="green">Recommended</Tag>}
                      {unfinished && <Tag tone="amber">Needs settings</Tag>}
                      <Tag>{c.protects === "Both" ? "Protects both" : `Protects ${c.protects.toLowerCase()}`}</Tag>
                    </span>
                    <span className="mt-1 block text-sm text-hv-sub">{c.summary}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative mt-2 h-6 w-10 shrink-0 rounded-full transition-colors ${on ? "bg-hv-brand" : "bg-hv-line-strong"}`}
                  >
                    <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${on ? "left-[1.125rem]" : "left-0.5"}`} />
                  </span>
                </button>

                {on && (
                  <div
                    className="border-t border-hv-line px-4 pb-4 pt-4"
                    onFocusCapture={() => showClauseInPreview(c.id)}
                  >
                    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                      {c.fields.map((key) => (
                        <FormField key={key} fieldKey={key} />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => showClauseInPreview(c.id)}
                      className={`mt-4 hidden h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-hv-brand hover:bg-hv-brand-soft xl:inline-flex ${focusRing}`}
                    >
                      <Eye className="size-4" /> See it in the preview
                    </button>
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
