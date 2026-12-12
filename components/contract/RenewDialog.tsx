// components/contract/RenewDialog.tsx
// Renew = start a NEW contract from this one (either party; whoever renews owns the new one). This contract stays as it is (closed ones
// stay closed, an active one keeps running); the renewal starts its own lifecycle, linked to this one.
// Asks for who to renew with, the new term, an optional note, and whether to send it now or keep it
// as a draft to edit first. Calls POST /api/contracts/[id]/renew.
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useMutation } from "@tanstack/react-query";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";
import { ArrowUpRight, CalendarRange, FilePen, Loader2, RefreshCw, Send, X } from "lucide-react";
import { getContractHref } from "@/components/dashboard/contractStatus";
import { useContractActions } from "@/contexts/ContractActionsContext";
import { useContractRecord, useLoadedContract } from "@/contexts/ContractRecordContext";
import { ApiError, api, contractUrl, messageOf } from "@/lib/api";
import { useInvalidateContractLists } from "@/lib/queries";
import { useToast } from "@/contexts/ToastContext";
import { btnInk, btnLine, focusRing } from "./ui";

const DAY = 24 * 60 * 60 * 1000;
export type RenewNext = "send" | "draft";
const toInput = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

export default function RenewDialog() {
  const router = useRouter();
  const { showToast } = useToast();
  const { contractId } = useContractRecord();
  const contract = useLoadedContract();
  const { closeRenew: onClose } = useContractActions();
  const prevLength = Math.max(new Date(contract.deadline).getTime() - new Date(contract.startDate).getTime(), DAY) || 30 * DAY;
  const today = new Date();

  const [email, setEmail] = useState(contract.renewPartyEmail ?? "");
  const [start, setStart] = useState(toInput(today));
  const [end, setEnd] = useState(toInput(new Date(today.getTime() + prevLength)));
  const [note, setNote] = useState("");
  const [next, setNext] = useState<RenewNext>("send");
  const [error, setError] = useState("");
  const [existing, setExisting] = useState<{ id: string; status: string } | null>(null);

  const invalidateContractLists = useInvalidateContractLists();
  const { mutate: renew, isPending: busy } = useMutation({
    mutationFn: () =>
      api<{ id: string; contractStatus: string; message?: string }>(contractUrl(contractId, "/renew"), {
        method: "POST",
        body: {
          startDate: new Date(`${start}T00:00:00`).toISOString(),
          deadline: new Date(`${end}T00:00:00`).toISOString(),
          message: note,
          partyB_Email: email.trim(),
          sendNow: next === "send",
        },
        fallback: "Couldn't renew the contract.",
      }),
    onSuccess: (created) => {
      void invalidateContractLists();
      showToast("success", created.message || "Renewal created.");
      onClose();
      router.push(getContractHref(created.id, created.contractStatus));
    },
    onError: (err) => {
      // 409: it was already renewed; the dialog links to that contract.
      if (err instanceof ApiError && err.status === 409 && err.data.existing) setExisting(err.data.existing as { id: string; status: string });
      setError(messageOf(err));
    },
  });

  const other = email || "the other party";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  // Keep the same term length when the start date moves.
  const changeStart = (v: string) => {
    setStart(v);
    const s = new Date(v);
    if (!isNaN(s.getTime())) setEnd(toInput(new Date(s.getTime() + prevLength)));
  };

  const days = Math.round((new Date(end).getTime() - new Date(start).getTime()) / DAY);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setExisting(null);
    if (next === "send" && !email.trim()) return setError("Add the email of the person to renew with, or save it as a draft.");
    if (!(days > 0)) return setError("The end date must be after the start date.");
    renew();
  };

  const input = `h-11 w-full rounded-xl bg-hv-chip px-3.5 text-[15px] text-hv-ink outline-none transition focus:bg-white focus:outline-2 focus:outline-hv-brand`;
  const option = (on: boolean) =>
    `flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 ring-1 transition-colors ${on ? "bg-hv-brand-soft/60 ring-hv-brand" : "ring-hv-line hover:bg-hv-chip"}`;

  if (typeof document === "undefined") return null; // server render: the dialog only opens on the client
  // Rendered into <body>, outside the page's .hive-site wrapper, so it brings its own theme scope
  // (colours and fonts are CSS variables defined on .hive-site).
  return createPortal(
    <div
      className={`hive-site ${hiveFontVars} fixed inset-0 z-[80] flex items-end justify-center motion-safe:animate-[hv-in_0.2s_ease-out] sm:items-center sm:p-6`}
      // Inline: .hive-site paints an opaque page background that would override a bg-* class.
      style={{ backgroundColor: "rgba(9, 9, 11, 0.45)" }}
      onClick={() => !busy && onClose()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="renew-title"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-[1.75rem] bg-hv-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl motion-safe:animate-[hv-up_0.25s_ease-out] sm:max-w-lg sm:rounded-[1.75rem] sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-hv-brand-soft text-hv-brand">
            <RefreshCw className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="renew-title" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
              Renew this contract
            </h2>
            <p className="mt-1 text-[15px] leading-relaxed text-hv-sub">
              This creates a new contract with the same text and payment plan (nothing paid yet) for a new term. This one stays as it is, as a record, and the two are linked.
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className={`grid size-9 shrink-0 place-items-center rounded-full text-hv-sub hover:bg-hv-chip ${focusRing}`}>
            <X className="size-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-hv-ink">Renew with</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" className={input} required={next === "send"} />
            <span className="mt-1 block text-xs text-hv-sub">
              {next === "draft"
                ? "Optional for a draft: you can add or change it before sending."
                : contract.renewPartyEmail
                  ? "The person you worked with before. Change it to renew with someone else."
                  : "Who should review the new contract?"}
            </span>
          </label>

          <fieldset>
            <legend className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-hv-ink">
              <CalendarRange className="size-4 text-hv-sub" /> New term
            </legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-xs text-hv-sub">Starts</span>
                <input type="date" value={start} onChange={(e) => changeStart(e.target.value)} className={input} required />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-hv-sub">Ends</span>
                <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className={input} required />
              </label>
            </div>
            {days > 0 && <p className="mt-1 text-xs text-hv-sub">{days} days</p>}
          </fieldset>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-hv-ink">
              Note <span className="font-normal text-hv-sub">(optional)</span>
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={400}
              placeholder="e.g. Same scope as before, starting next month"
              className="w-full resize-y rounded-xl bg-hv-chip px-3.5 py-2.5 text-[15px] text-hv-ink outline-none transition focus:bg-white focus:outline-2 focus:outline-hv-brand"
            />
          </label>

          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-sm font-medium text-hv-ink">Next step</legend>
            {(
              [
                { key: "send", title: "Send it for review now", body: `The new contract goes to ${other}, who can approve, edit or reject it.` },
                { key: "draft", title: "Save as a draft to edit first", body: "It goes to Drafts. Change the text or payments, then send it when you're ready." },
              ] as { key: RenewNext; title: string; body: string }[]
            ).map((o) => (
              <label key={o.key} className={option(next === o.key)}>
                <input type="radio" name="next" checked={next === o.key} onChange={() => setNext(o.key)} className="mt-1 accent-[var(--hv-brand)]" />
                <span>
                  <span className="block text-[15px] font-medium text-hv-ink">{o.title}</span>
                  <span className="block text-sm text-hv-sub">{o.body}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {error && (
            <div role="alert" className="rounded-xl bg-hv-red-soft px-3.5 py-2.5 text-sm text-hv-red">
              {error}
              {existing && (
                <Link href={getContractHref(existing.id, existing.status)} className={`mt-1 flex items-center gap-1 font-medium underline ${focusRing}`}>
                  Open the renewal in progress <ArrowUpRight className="size-3.5" />
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className={btnLine}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={btnInk}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : next === "draft" ? <FilePen className="size-4" /> : <Send className="size-4" />}
            {next === "draft" ? "Create draft" : "Create and send"}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
