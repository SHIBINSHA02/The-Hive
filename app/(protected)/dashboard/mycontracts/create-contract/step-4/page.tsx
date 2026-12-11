"use client";

import { FormField } from "@/components/contract/FormField";
import { FieldGroup, StepShell } from "../_components/StepShell";

export default function StepFourPage() {
  return (
    <StepShell index={3}>
      <FieldGroup title="Confidentiality & ownership" hint="How long secrets stay secret, and who owns what gets made.">
        <FormField fieldKey="CONFIDENTIALITY_TERM" />
        <FormField fieldKey="IP_OWNERSHIP_MODEL" />
      </FieldGroup>

      <FieldGroup title="Liability" hint="The most either side can be asked to pay if something goes wrong.">
        <FormField fieldKey="LIABILITY_CAP" wide />
      </FieldGroup>

      <FieldGroup title="Ending early" hint="How either side can end the agreement before the end date.">
        <FormField fieldKey="TERMINATION_NOTICE_DAYS" />
        <FormField fieldKey="CURE_PERIOD_DAYS" />
      </FieldGroup>

      <FieldGroup title="Law & disputes" hint="Which law applies, and how disagreements are settled.">
        <FormField fieldKey="GOVERNING_LAW_STATE" />
        <FormField fieldKey="GOVERNING_LAW_COUNTRY" />
        <FormField fieldKey="DISPUTE_RESOLUTION_METHOD" />
        <FormField fieldKey="ARBITRATION_LOCATION" />
      </FieldGroup>
    </StepShell>
  );
}
