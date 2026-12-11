"use client";

/**
 * FormField.tsx
 * -------------
 * One field of the contract builder: label, input (text, long text, date, currency or image),
 * the "Refine with AI" action, and the lock for details filled from the user's profile.
 */

import { useId, useState } from "react";
import { useContract } from "@/app/(protected)/dashboard/mycontracts/create-contract/_context/ContractContext";
import { useShowErrors } from "@/app/(protected)/dashboard/mycontracts/create-contract/_components/StepShell";
import { CheckCircle2, ChevronDown, ImagePlus, Loader2, Lock, Sparkles, X } from "lucide-react";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

type FormFieldProps = {
  fieldKey: string;
  /** Span both columns of a FieldGroup. Long text and image fields always do. */
  wide?: boolean;
};

const PARTY_A_FIELDS = ["PARTY_A_NAME", "PARTY_A_EMAIL", "PARTY_A_SIGNATORY_NAME"];
const PARTY_B_FIELDS = ["PARTY_B_NAME", "PARTY_B_EMAIL", "PARTY_B_SIGNATORY_NAME"];

export const inputClass =
  "w-full rounded-2xl bg-hv-chip px-4 py-3 text-[15px] text-hv-ink placeholder:text-hv-muted outline-none ring-1 ring-transparent transition-[background-color,box-shadow] hover:ring-hv-line-strong focus:bg-hv-card focus:ring-2 focus:ring-hv-brand disabled:cursor-not-allowed disabled:text-hv-sub disabled:hover:ring-transparent";

export function FormField({ fieldKey, wide }: FormFieldProps) {
  const { template, formData, updateField, contractType, userProfile, creatorRole, selectedClauses } = useContract();
  const showErrors = useShowErrors();
  const id = useId();

  const config = template.contractPlaceholders[fieldKey];
  const aiPermission = template.placeholderAIPermissions[fieldKey];
  const value = formData[fieldKey] ?? "";

  const [isRefining, setIsRefining] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  // A field that doesn't apply right now (e.g. arbitration seat when disputes go to court) isn't shown.
  if (!config || !template.isFieldActive(fieldKey, formData, selectedClauses)) return null;
  const required = template.isFieldRequired(fieldKey, formData, selectedClauses);

  // Only the party that was filled from the selected role's profile is locked.
  let isLocked = false;
  if (creatorRole === "contractor" && userProfile?.contractorProfile) isLocked = PARTY_B_FIELDS.includes(fieldKey);
  else if (creatorRole === "client" && userProfile?.clientProfile) isLocked = PARTY_A_FIELDS.includes(fieldKey);

  const isDisabled = isRefining || isLocked;
  const isLong = config.type === "text";
  const isImage = config.type === "image";
  const label = String(config.label).replace(/\s*\(optional\)\s*$/i, "");
  const invalid = showErrors && required && !value.trim();
  const isNumber = config.type === "number";
  const options: readonly string[] | undefined = fieldKey === "PAYMENT_CURRENCY" ? undefined : config.options;
  const helpId = `${id}-help`;
  const canRefine = aiPermission?.allowAI && value.trim().length > 5 && !isLocked;

  const announceFocus = () => window.dispatchEvent(new CustomEvent("field-focus", { detail: fieldKey }));

  const handleRefine = async () => {
    if (!value.trim()) return;
    setIsRefining(true);
    setShowSuccess(false);
    try {
      const response = await fetch("/api/contract/refine-field", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contractType, fieldKey, fieldValue: value }),
      });
      const data = await response.json();
      if (data.refinedValue) {
        updateField(fieldKey, data.refinedValue);
        setShowSuccess(true);
        setTimeout(() => setShowSuccess(false), 2000);
      }
    } catch (error) {
      console.error("AI Refinement failed:", error);
    } finally {
      setIsRefining(false);
    }
  };

  const fieldClass = `${inputClass} ${invalid ? "!bg-hv-red-soft/50 !ring-hv-red/60" : ""}`;

  return (
    <div data-field={fieldKey} className={`flex min-w-0 flex-col gap-2 ${wide || isLong || isImage ? "sm:col-span-2" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[15px] font-medium text-hv-ink">
          {label}
        </label>
        {isLocked ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-hv-brand">
            <Lock className="size-3" /> From your profile
          </span>
        ) : (
          !required && <span className="text-sm text-hv-muted">Optional</span>
        )}
      </div>

      <div className="relative">
        {isLong ? (
          <textarea
            id={id}
            value={value}
            onChange={(e) => updateField(fieldKey, e.target.value)}
            onFocus={announceFocus}
            rows={4}
            className={`${fieldClass} min-h-28 resize-y ${aiPermission?.allowAI ? "pb-12" : ""}`}
            placeholder={config.placeholder}
            disabled={isDisabled}
            aria-invalid={invalid || undefined}
          />
        ) : isImage ? (
          <ImageInput id={id} value={value} disabled={isDisabled} onFocus={announceFocus} onChange={(v) => updateField(fieldKey, v)} />
        ) : options ? (
          <>
            <select
              id={id}
              value={value}
              onChange={(e) => updateField(fieldKey, e.target.value)}
              onFocus={announceFocus}
              className={`${fieldClass} appearance-none pr-10 ${value ? "" : "text-hv-muted"}`}
              disabled={isDisabled}
              aria-invalid={invalid || undefined}
              aria-describedby={config.help ? helpId : undefined}
            >
              <option value="" disabled>
                {config.placeholder}
              </option>
              {options.map((o) => (
                <option key={o} value={o} className="text-hv-ink">
                  {o}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-hv-sub" />
          </>
        ) : isNumber ? (
          <div className="relative">
            <input
              id={id}
              type="text"
              inputMode="numeric"
              value={value}
              onChange={(e) => updateField(fieldKey, e.target.value.replace(/[^0-9.]/g, ""))}
              onFocus={announceFocus}
              className={`${fieldClass} tabular-nums ${config.unit ? "pr-20" : ""}`}
              placeholder={config.placeholder}
              disabled={isDisabled}
              aria-invalid={invalid || undefined}
              aria-describedby={config.help ? helpId : undefined}
            />
            {config.unit && (
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-hv-muted">{config.unit}</span>
            )}
          </div>
        ) : fieldKey === "PAYMENT_CURRENCY" ? (
          <>
            <select
              id={id}
              value={value}
              onChange={(e) => updateField(fieldKey, e.target.value)}
              onFocus={announceFocus}
              className={`${fieldClass} appearance-none pr-10`}
              disabled={isDisabled}
              aria-invalid={invalid || undefined}
            >
              <option value="" disabled>
                Choose a currency
              </option>
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-hv-sub" />
          </>
        ) : (
          <input
            id={id}
            type={config.type === "date" ? "date" : fieldKey.endsWith("_EMAIL") ? "email" : "text"}
            inputMode={fieldKey === "PAYMENT_AMOUNT" ? "decimal" : undefined}
            value={value}
            onChange={(e) => updateField(fieldKey, e.target.value)}
            onFocus={announceFocus}
            className={`${fieldClass} ${isLocked ? "pr-10" : ""}`}
            placeholder={config.placeholder}
            disabled={isDisabled}
            aria-invalid={invalid || undefined}
            aria-describedby={config.help ? helpId : undefined}
          />
        )}

        {isLocked && !isLong && (
          <CheckCircle2 className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-hv-brand" />
        )}

        {isLong && canRefine && (
          <button
            type="button"
            onClick={handleRefine}
            disabled={isRefining}
            className={`absolute bottom-3 right-3 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium shadow-sm ring-1 transition-colors ${
              showSuccess
                ? "bg-hv-green-soft text-hv-green ring-hv-green/20"
                : "bg-hv-card text-hv-brand ring-hv-line hover:ring-hv-brand/40"
            }`}
          >
            {isRefining ? (
              <>
                <Loader2 className="size-3.5 animate-spin" /> Refining…
              </>
            ) : showSuccess ? (
              <>
                <CheckCircle2 className="size-3.5" /> Refined
              </>
            ) : (
              <>
                <Sparkles className="size-3.5" /> Refine with AI
              </>
            )}
          </button>
        )}

        {isRefining && <div className="absolute inset-0 cursor-wait rounded-2xl bg-hv-card/40" />}
      </div>

      {config.help && !invalid && (
        <p id={helpId} className="text-sm text-hv-muted">
          {config.help}
        </p>
      )}
      {invalid && <p className="text-sm text-hv-red">Required</p>}
    </div>
  );
}

function ImageInput({
  id,
  value,
  disabled,
  onFocus,
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  onFocus: () => void;
  onChange: (dataUrl: string) => void;
}) {
  if (value) {
    return (
      <div className="flex items-center gap-4 rounded-2xl bg-hv-chip p-3">
        <img src={value} alt="" className="size-16 rounded-xl bg-white object-contain p-1" />
        <span className="flex-1 text-sm text-hv-sub">Image added</span>
        <button
          type="button"
          onClick={() => onChange("")}
          disabled={disabled}
          className="grid size-9 place-items-center rounded-full text-hv-sub hover:bg-hv-card hover:text-hv-ink"
          aria-label="Remove image"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-hv-line-strong px-4 py-8 text-center transition-colors hover:border-hv-brand hover:bg-hv-brand-soft/40 focus-within:border-hv-brand"
    >
      <ImagePlus className="size-6 text-hv-sub" />
      <span className="text-sm font-medium text-hv-ink">Choose an image</span>
      <span className="text-xs text-hv-muted">PNG, JPG or SVG</span>
      <input
        id={id}
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={disabled}
        onFocus={onFocus}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onloadend = () => onChange(reader.result as string);
          reader.readAsDataURL(file);
        }}
      />
    </label>
  );
}
