"use client";

import { AlertTriangle } from "lucide-react";
import { FormField } from "@/components/contract/FormField";
import { useContract } from "../_context/ContractContext";
import { FieldGroup, StepShell, Tag } from "../_components/StepShell";

function parseDay(s?: string) {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function describeLength(days: number) {
  if (days < 14) return `${days} ${days === 1 ? "day" : "days"}`;
  if (days < 60) return `${Math.round(days / 7)} weeks`;
  const months = Math.round(days / 30.44);
  if (months < 24) return `${months} months`;
  return `${(days / 365.25).toFixed(1).replace(/\.0$/, "")} years`;
}

export default function StepTwoPage() {
  const { formData } = useContract();
  const start = parseDay(formData.START_DATE);
  const end = parseDay(formData.END_DATE);
  const days = start && end ? Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1 : null;

  const lengthBadge =
    days === null ? null : days < 1 ? (
      <Tag tone="amber">
        <AlertTriangle className="size-3" /> Ends before it starts
      </Tag>
    ) : (
      <Tag tone="green">{describeLength(days)}</Tag>
    );

  return (
    <StepShell index={1}>
      <FieldGroup title="Agreement">
        <FormField fieldKey="AGREEMENT_TITLE" />
        <FormField fieldKey="EFFECTIVE_DATE" />
      </FieldGroup>

      <FieldGroup title="Timeline" badge={lengthBadge} hint="When the work starts and ends.">
        <FormField fieldKey="START_DATE" />
        <FormField fieldKey="END_DATE" />
        <FormField fieldKey="CONTRACT_TERM_DESCRIPTION" />
      </FieldGroup>

      <FieldGroup title="Scope of work" hint="Be specific: this is what both sides will be held to.">
        <FormField fieldKey="SERVICE_DESCRIPTION" />
        <FormField fieldKey="DELIVERABLES" />
        <FormField fieldKey="SERVICE_LOCATION" wide />
      </FieldGroup>
    </StepShell>
  );
}
