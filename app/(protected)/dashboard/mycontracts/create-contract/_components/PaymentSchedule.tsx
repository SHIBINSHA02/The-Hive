"use client";

// Payment schedule editor. The schedule is stored in PAYMENT_SCHEDULE as a markdown table
// ("| Date | Amount |") so the contract generator and the deadlines page can read it; a schedule
// written in words is stored as plain text.

import { useId, useState } from "react";
import { CalendarDays, Plus, Trash2, Wand2 } from "lucide-react";
import { inputClass } from "@/components/contract/FormField";
import { focusRing } from "@/components/contract/ui";
import { useContract } from "../_context/ContractContext";
import { useShowErrors } from "./StepShell";

type Row = { date: string; amount: string };
type Frequency = "one-time" | "weekly" | "monthly";

const TABLE_HEADER = "| Date | Amount |";

function parseTable(s?: string): Row[] {
  if (!s || !s.includes(TABLE_HEADER)) return [];
  return s
    .split("\n")
    .filter((l) => l.includes("|") && !l.includes("---") && !l.includes("Date | Amount"))
    .map((l) => {
      const [date = "", amount = ""] = l.split("|").map((p) => p.trim()).filter((_, i, a) => i > 0 && i < a.length - 1);
      return { date, amount };
    });
}

function toTable(rows: Row[]) {
  if (rows.length === 0) return "";
  return `${TABLE_HEADER}\n| --- | --- |\n${rows.map((r) => `| ${r.date} | ${r.amount} |`).join("\n")}\n`;
}

const toNumber = (s?: string) => {
  const n = parseFloat((s ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};

const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDay = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export function PaymentSchedule() {
  const { formData, updateField } = useContract();
  const showErrors = useShowErrors();
  const textId = useId();
  const stored = formData.PAYMENT_SCHEDULE ?? "";

  const [mode, setMode] = useState<"table" | "text">(() => (stored && !stored.includes(TABLE_HEADER) ? "text" : "table"));
  const [rows, setRowsState] = useState<Row[]>(() => parseTable(stored));
  const [frequency, setFrequency] = useState<Frequency>("monthly");

  const currency = formData.PAYMENT_CURRENCY || "USD";
  const total = toNumber(formData.PAYMENT_AMOUNT);
  const canGenerate = !!formData.START_DATE && !!formData.END_DATE && Number.isFinite(total) && total > 0;

  const setRows = (next: Row[]) => {
    setRowsState(next);
    updateField("PAYMENT_SCHEDULE", toTable(next));
  };

  const switchMode = (next: "table" | "text") => {
    if (next === mode) return;
    setMode(next);
    updateField("PAYMENT_SCHEDULE", next === "table" ? toTable(rows) : "");
  };

  const generate = () => {
    if (!canGenerate) return;
    const start = parseDay(formData.START_DATE!);
    const end = parseDay(formData.END_DATE!);
    const dates: Date[] = [];
    if (frequency === "one-time") {
      dates.push(end);
    } else {
      const cur = new Date(start);
      while (cur <= end && dates.length < 520) {
        dates.push(new Date(cur));
        if (frequency === "weekly") cur.setDate(cur.getDate() + 7);
        else cur.setMonth(cur.getMonth() + 1);
      }
      if (dates.length === 0) dates.push(end);
    }
    // Split in cents; the last payment absorbs the rounding so the rows add up to the total exactly.
    const cents = Math.round(total * 100);
    const each = Math.floor(cents / dates.length);
    setRows(
      dates.map((d, i) => {
        const c = i === dates.length - 1 ? cents - each * (dates.length - 1) : each;
        return { date: isoDay(d), amount: `${(c / 100).toFixed(2)} ${currency}` };
      })
    );
  };

  const update = (i: number, field: keyof Row, value: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [field]: value } : r)));

  const sum = rows.reduce((n, r) => n + (toNumber(r.amount) || 0), 0);
  const matches = Number.isFinite(total) && Math.abs(sum - total) < 0.005;
  const invalid = showErrors && !stored.trim();

  return (
    <section data-field="PAYMENT_SCHEDULE" className={`rounded-3xl border p-3.5 sm:p-6 ${invalid ? "border-hv-red/50" : "border-hv-line"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-medium tracking-[-0.03em] text-hv-ink">Payment schedule</h3>
          <p className="text-sm text-hv-sub">When each payment is due.</p>
        </div>
        <Segmented<"table" | "text">
          label="Schedule format"
          value={mode}
          onChange={switchMode}
          options={[
            { value: "table", label: "Installments" },
            { value: "text", label: "In words" },
          ]}
        />
      </div>

      {mode === "text" ? (
        <div className="mt-5">
          <label htmlFor={textId} className="sr-only">
            Payment schedule
          </label>
          <textarea
            id={textId}
            rows={3}
            value={stored}
            onChange={(e) => updateField("PAYMENT_SCHEDULE", e.target.value)}
            onFocus={() => window.dispatchEvent(new CustomEvent("field-focus", { detail: "PAYMENT_SCHEDULE" }))}
            placeholder="e.g. 50% upfront, 50% on delivery"
            className={inputClass}
          />
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl bg-hv-chip p-2">
            <Segmented<Frequency>
              label="Payment frequency"
              value={frequency}
              onChange={setFrequency}
              options={[
                { value: "one-time", label: "One payment" },
                { value: "weekly", label: "Weekly" },
                { value: "monthly", label: "Monthly" },
              ]}
              onChip
            />
            <button
              type="button"
              onClick={generate}
              disabled={!canGenerate}
              className={`ml-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-hv-ink px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
            >
              <Wand2 className="size-4" /> {rows.length ? "Regenerate" : "Generate"}
            </button>
          </div>
          {!canGenerate && (
            <p className="mt-2 px-1 text-sm text-hv-muted">Add the amount above and the start and end dates in Basics to generate one.</p>
          )}

          {rows.length > 0 ? (
            <ul className="mt-4 divide-y divide-hv-line">
              {rows.map((row, i) => (
                <li key={i} className="flex items-center gap-2 py-2.5 sm:gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-hv-chip text-xs font-medium tabular-nums text-hv-sub">
                    {i + 1}
                  </span>
                  <input
                    type="date"
                    aria-label={`Payment ${i + 1} date`}
                    value={row.date}
                    onChange={(e) => update(i, "date", e.target.value)}
                    className={`${inputClass} !py-2.5 min-w-0 flex-1`}
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Payment ${i + 1} amount`}
                    value={row.amount}
                    onChange={(e) => update(i, "amount", e.target.value)}
                    placeholder={`1000 ${currency}`}
                    className={`${inputClass} !py-2.5 min-w-0 flex-1 tabular-nums`}
                  />
                  <button
                    type="button"
                    onClick={() => setRows(rows.filter((_, j) => j !== i))}
                    aria-label={`Remove payment ${i + 1}`}
                    className={`grid size-9 shrink-0 place-items-center rounded-full text-hv-muted transition-colors hover:bg-hv-red-soft hover:text-hv-red ${focusRing}`}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-hv-line py-8 text-center">
              <CalendarDays className="size-6 text-hv-muted" />
              <p className="text-sm text-hv-sub">No payments yet. Generate them or add one by hand.</p>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setRows([...rows, { date: "", amount: "" }])}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-hv-brand hover:bg-hv-brand-soft ${focusRing}`}
            >
              <Plus className="size-4" /> Add payment
            </button>
            {rows.length > 0 && Number.isFinite(total) && (
              <p className={`text-sm tabular-nums ${matches ? "text-hv-green" : "text-amber-700"}`}>
                {rows.length} {rows.length === 1 ? "payment" : "payments"} · {sum.toFixed(2)} of {total.toFixed(2)} {currency}
                {!matches && " — doesn't match the total"}
              </p>
            )}
          </div>
        </>
      )}

      {invalid && <p className="mt-3 text-sm text-hv-red">Required</p>}
    </section>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  onChip,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  onChip?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex rounded-full p-1 ${onChip ? "" : "bg-hv-chip"}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-8 rounded-full px-3.5 text-sm font-medium transition-colors ${focusRing} ${
            value === o.value ? "bg-hv-card text-hv-ink shadow-sm" : "text-hv-sub hover:text-hv-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
