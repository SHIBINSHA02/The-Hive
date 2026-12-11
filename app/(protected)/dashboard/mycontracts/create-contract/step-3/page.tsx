"use client";

import { FormField } from "@/components/contract/FormField";
import { FieldGroup, StepShell } from "../_components/StepShell";
import { PaymentSchedule } from "../_components/PaymentSchedule";

export default function StepThreePage() {
  return (
    <StepShell index={2}>
      <FieldGroup title="Contract value" hint="The total the client pays for the work.">
        <FormField fieldKey="PAYMENT_AMOUNT" />
        <FormField fieldKey="PAYMENT_CURRENCY" />
      </FieldGroup>

      <PaymentSchedule />

      <FieldGroup title="Terms">
        <FormField fieldKey="PAYMENT_METHOD" />
        <FormField fieldKey="LATE_PAYMENT_INTEREST" />
        <FormField fieldKey="TAXES_DESCRIPTION" />
      </FieldGroup>
    </StepShell>
  );
}
