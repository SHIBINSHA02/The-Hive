"use client";

// One place for "which required fields are still empty" across the builder: the stepper, every step's
// Continue button, the URL guard and the review page all read from here.

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useContract } from "../_context/ContractContext";

export const STEP_PATHS = ["step-1", "step-2", "step-3", "step-4", "step-5", "preview"] as const;
export const STEP_LABELS = ["Parties", "Basics", "Payment", "Legal", "Add-ons", "Review"] as const;
export const REVIEW_INDEX = STEP_PATHS.length - 1;

export type StepConfig = { step: number; title: string; description: string; fields: readonly string[] };


export const isFilled = (v?: string) => !!v && v.trim() !== "";

/** URL of a builder page for the given contract type. */
export function builderHref(type: string, index: number) {
  return `/dashboard/mycontracts/create-contract/${STEP_PATHS[index]}?type=${type}`;
}

/** Builder URL that opens the step holding `key` and focuses that field. */
export function fieldHref(type: string, steps: readonly StepConfig[], key: string) {
  const i = stepOfField(steps, key);
  return i < 0 ? null : `${builderHref(type, i)}#field-${key}`;
}

/** Index of the step that asks for `key`, or -1. */
export function stepOfField(steps: readonly StepConfig[], key: string) {
  return steps.findIndex((s) => s.fields.includes(key));
}

export function useStepStatus() {
  const { template, formData, selectedClauses } = useContract();

  return useMemo(() => {
    const steps = template.templateConfig.steps as readonly StepConfig[];
    // Required *now*: add-on fields only while their add-on is on, conditional fields only while shown.
    const isRequired = (key: string) => template.isFieldRequired(key, formData, selectedClauses);

    const missing = steps.map((s) => s.fields.filter((k) => isRequired(k) && !isFilled(formData[k])));
    const totalRequired = steps.reduce((n, s) => n + s.fields.filter(isRequired).length, 0);
    const missingCount = missing.reduce((n, m) => n + m.length, 0);
    const firstIncomplete = missing.findIndex((m) => m.length > 0); // -1 when everything is filled

    return {
      steps,
      missing,
      totalRequired,
      filledRequired: totalRequired - missingCount,
      progress: totalRequired ? (totalRequired - missingCount) / totalRequired : 1,
      firstIncomplete,
      isComplete: (i: number) => (i < steps.length ? missing[i].length === 0 : firstIncomplete === -1),
      /** A step can be opened once every step before it is complete. */
      isReachable: (i: number) => firstIncomplete === -1 || i <= firstIncomplete,
    };
  }, [template, formData, selectedClauses]);
}

/** Sends the user back to the first unfinished step if they open a later step by URL. */
export function useStepGuard(index: number) {
  const router = useRouter();
  const { contractType, isInitialized } = useContract();
  const { isReachable, firstIncomplete } = useStepStatus();
  const reachable = isReachable(index);

  useEffect(() => {
    if (isInitialized && !reachable && firstIncomplete >= 0) {
      router.replace(builderHref(contractType, firstIncomplete));
    }
  }, [isInitialized, reachable, firstIncomplete, contractType, router]);
}
