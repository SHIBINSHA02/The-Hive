"use client";

import { Briefcase, Building2 } from "lucide-react";
import { FormField } from "@/components/contract/FormField";
import { focusRing } from "@/components/contract/ui";
import { useContract } from "../_context/ContractContext";
import { FieldGroup, StepShell, Tag } from "../_components/StepShell";

export default function StepOnePage() {
  const { creatorRole, setCreatorRole, userProfile } = useContract();

  const roles = [
    userProfile?.clientProfile && { id: "client" as const, label: "Client", sub: "I'm paying for the work", Icon: Building2 },
    userProfile?.contractorProfile && { id: "contractor" as const, label: "Contractor", sub: "I'm doing the work", Icon: Briefcase },
  ].filter(Boolean) as { id: "client" | "contractor"; label: string; sub: string; Icon: typeof Building2 }[];

  const you = <Tag tone="brand">You</Tag>;

  return (
    <StepShell index={0}>
      {roles.length > 0 && (
        <section className="rounded-3xl bg-hv-chip p-5 sm:p-6">
          <h3 className="text-[15px] font-medium text-hv-ink">You&apos;re creating this as</h3>
          <p className="text-sm text-hv-sub">We fill in your side from your profile.</p>
          <div role="radiogroup" aria-label="Your role" className="mt-4 grid gap-2 sm:grid-cols-2">
            {roles.map(({ id, label, sub, Icon }) => {
              const selected = creatorRole === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setCreatorRole(id)}
                  className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors ${focusRing} ${
                    selected ? "bg-hv-card ring-2 ring-hv-brand" : "bg-hv-card/60 hover:bg-hv-card"
                  }`}
                >
                  <span className={`grid size-10 shrink-0 place-items-center rounded-full ${selected ? "bg-hv-brand text-white" : "bg-hv-chip text-hv-ink"}`}>
                    <Icon className="size-4" />
                  </span>
                  <span>
                    <span className="block text-[15px] font-medium text-hv-ink">{label}</span>
                    <span className="block text-sm text-hv-sub">{sub}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <FieldGroup title="Client" badge={<><Tag>Party A</Tag>{creatorRole === "client" && you}</>} hint="The person or company paying for the services.">
        <FormField fieldKey="PARTY_A_NAME" />
        <FormField fieldKey="PARTY_A_TYPE" />
        <FormField fieldKey="PARTY_A_EMAIL" wide />
        <FormField fieldKey="PARTY_A_ADDRESS" />
      </FieldGroup>

      <FieldGroup title="Contractor" badge={<><Tag>Party B</Tag>{creatorRole === "contractor" && you}</>} hint="The person or company providing the services.">
        <FormField fieldKey="PARTY_B_NAME" />
        <FormField fieldKey="PARTY_B_TYPE" />
        <FormField fieldKey="PARTY_B_EMAIL" wide />
        <FormField fieldKey="PARTY_B_ADDRESS" />
      </FieldGroup>
    </StepShell>
  );
}
