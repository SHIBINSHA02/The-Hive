// app/(protected)/dashboard/mycontracts/draft/[contractname]/edit/_components/EditDraftPage.tsx
// Draft editor: the contract text (write / preview) on the left, the details, dates and payment schedule
// in a sidebar. The preview uses the same document layout as the Document page (parseContract +
// ContractPaper), so CAPS headings, numbered clauses, signatures and [MISSING: …] blanks look the same. Same look as the other contract pages (components/contract/ui.tsx).
"use client";

import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertTriangle, ArrowDown, Check, Loader2, Plus, Trash2 } from "lucide-react";
import { ContractPaper } from "@/components/contract/ContractPaper";
import { parseContract } from "@/components/contract/parseContract";
import { getContractTemplate, isValidContractType } from "@/lib/contract-templates/registry";
import { BackLink, PageShell, btnInk, btnLine, focusRing, tile, useToast } from "@/components/contract/ui";
import { inputClass } from "@/components/contract/FormField";
import { SUPPORTED_CURRENCIES, getCurrencySymbol } from "@/lib/currency";
import type { Contract } from "@/types/contract";
import DocumentEditor from "@/components/contract/DocumentEditor";

type Milestone = { title: string; amount: string; dueDate: string; isPaid: boolean };
type Details = {
  contractTitle: string;
  companyName: string;
  partyB_Email: string;
  summary: string;
  contractContent: string;
  startDate: string;
  deadline: string;
};
type Money = { totalAmount: string; currency: string; milestones: Milestone[] };

const toDateInput = (v?: string | Date | null) => (v ? new Date(v).toISOString().split("T")[0] : "");
const num = (v: string) => (v.trim() === "" || isNaN(Number(v)) ? 0 : Number(v));

/** Blanks left by the template ([MISSING: KEY]) and CAPS section headings, as the document parser reads them. */
const BLANK = /\[MISSING:[^\]]*\]/g;
const TOKENS = /(\[MISSING:[^\]]*\])|^([A-Z][A-Z0-9 ()&,'’\-/]{2,80})$/gm;

/**
 * Shared by the textarea and the highlight layer behind it: both must lay text out identically
 * (font, size, line height, padding, wrapping), or the highlights drift away from the text.
 */
const editorText =
  "font-sans text-[15px] leading-[1.75] px-4 py-4 sm:px-8 sm:py-7 whitespace-pre-wrap break-words [overflow-wrap:anywhere] [tab-size:4]";

/** Coloured copy of the text drawn behind the (transparent) textarea. */
function Highlights({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKENS)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    out.push(
      m[1] ? (
        <mark key={at} data-at={at} className="rounded-[3px] bg-hv-blue-soft text-hv-blue shadow-[0_0_0_2px_var(--hv-blue-soft)]">
          {m[1]}
        </mark>
      ) : (
        <span key={at} data-at={at} className="text-hv-brand">
          {m[2]}
        </span>
      )
    );
    last = at + m[0].length;
  }
  out.push(text.slice(last));
  // A trailing newline needs a character after it, or the layer ends one line short of the textarea.
  return <>{out.map((n, i) => <Fragment key={i}>{n}</Fragment>)}{"\u200b"}</>;
}

export default function EditDraftPage() {
  const { contractname } = useParams();
  const contractId = decodeURIComponent(contractname as string);
  const router = useRouter();
  const { toast, showToast } = useToast();
  const backHref = `/dashboard/mycontracts/draft/${encodeURIComponent(contractId)}`;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [triedSave, setTriedSave] = useState(false);
  // Template contracts open as the laid-out document ("document"); "write" is the plain text box.
  const [viewChoice, setView] = useState<"document" | "write" | "preview">("document");

  // Fields this page doesn't edit are sent back unchanged.
  const [rest, setRest] = useState<Pick<Contract, "keypoints" | "clauses">>({ keypoints: [], clauses: [] });
  const [meta, setMeta] = useState<{ contractType?: string; logo?: string }>({});
  const [details, setDetails] = useState<Details>({
    contractTitle: "",
    companyName: "",
    partyB_Email: "",
    summary: "",
    contractContent: "",
    startDate: "",
    deadline: "",
  });
  const [money, setMoney] = useState<Money>({ totalAmount: "", currency: "USD", milestones: [] });
  const [initial, setInitial] = useState("");

  useEffect(() => {
    if (!contractId) return;
    (async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/contracts/${contractId}`, { cache: "no-store" });
        if (!res.ok) throw new Error("We couldn't load this draft.");
        const json = await res.json();
        const c = json.contract;
        const d: Details = {
          contractTitle: c.contractTitle || "",
          companyName: c.companyName || "",
          partyB_Email: c.partyB_Email || "",
          summary: c.summary || "",
          // Same line endings the textarea uses, so the highlight layer lines up with it.
          contractContent: (c.contractContent || "").replace(/\r\n?/g, "\n"),
          startDate: toDateInput(c.startDate),
          deadline: toDateInput(c.deadline),
        };
        const f = json.finance;
        const m: Money = {
          totalAmount: f?.totalAmount ? String(f.totalAmount) : "",
          currency: f?.currency || "USD",
          milestones: (f?.milestones ?? []).map((x: { title?: string; amount?: number; dueDate?: string; isPaid?: boolean }) => ({
            title: x.title || "",
            amount: x.amount ? String(x.amount) : "",
            dueDate: toDateInput(x.dueDate),
            isPaid: !!x.isPaid,
          })),
        };
        setDetails(d);
        setMoney(m);
        setRest({ keypoints: c.keypoints || [], clauses: c.clauses || [] });
        setMeta({ contractType: c.contractType || undefined, logo: c.companyLogoUrl || undefined });
        setInitial(JSON.stringify({ d, m }));
      } catch (err: unknown) {
        setLoadError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoading(false);
      }
    })();
  }, [contractId]);

  const dirty = !loading && !loadError && JSON.stringify({ d: details, m: money }) !== initial;

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const errors = useMemo(() => {
    const e: Partial<Record<keyof Details, string>> = {};
    if (!details.contractTitle.trim()) e.contractTitle = "Give the contract a title.";
    if (details.partyB_Email && !/^\S+@\S+\.\S+$/.test(details.partyB_Email)) e.partyB_Email = "This doesn't look like an email address.";
    if (details.startDate && details.deadline && details.deadline < details.startDate) e.deadline = "The deadline is before the start date.";
    return e;
  }, [details]);

  const set = <K extends keyof Details>(key: K, value: Details[K]) => setDetails((d) => ({ ...d, [key]: value }));
  const setMilestone = (i: number, patch: Partial<Milestone>) =>
    setMoney((m) => ({ ...m, milestones: m.milestones.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));

  const doc = useMemo(() => parseContract(details.contractContent), [details.contractContent]);
  // Template-made contracts have CAPS section headings; anything else is previewed as markdown.
  const structured = doc.sections.filter((x) => x.heading).length >= 2;
  // Free-form text (e.g. uploads) has no sections to lay out: it uses Write / Preview.
  const view = viewChoice === "document" && !structured ? "write" : viewChoice;
  const viewTabs = structured
    ? ([
        ["document", "Document"],
        ["write", "Plain text"],
      ] as const)
    : ([
        ["write", "Write"],
        ["preview", "Preview"],
      ] as const);
  const blanks = (details.contractContent.match(/\[MISSING:[^\]]*\]/g) ?? []).length;
  const placeholders = (
    meta.contractType && isValidContractType(meta.contractType) ? getContractTemplate(meta.contractType).contractPlaceholders : {}
  ) as Record<string, { label?: string }>;
  const fieldLabel = (key: string) =>
    (placeholders[key]?.label ?? key.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())).replace(/\s*\(optional\)\s*$/i, "");

  const sectionLines = useMemo(
    () => [...details.contractContent.matchAll(TOKENS)].filter((m) => m[2]).map((m) => ({ at: m.index ?? 0, text: m[2] })),
    [details.contractContent]
  );
  const words = details.contractContent.trim() ? details.contractContent.trim().split(/\s+/).length : 0;

  // The textarea grows with its text, so the page scrolls instead of a small box inside it.
  const taRef = useRef<HTMLTextAreaElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  }, [details.contractContent, view, loading]);

  /** Select text in the editor (switching to Write if needed) and scroll it to the middle of the screen. */
  const selectInEditor = (start: number, end: number) => {
    setView("write");
    requestAnimationFrame(() => {
      const ta = taRef.current;
      if (!ta) return;
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(start, end);
      const el = layerRef.current?.querySelector(`[data-at="${start}"]`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  };

  const nextBlank = () => {
    const text = details.contractContent;
    const from = taRef.current && view === "write" ? taRef.current.selectionEnd : 0;
    const all = [...text.matchAll(BLANK)];
    const hit = all.find((m) => (m.index ?? 0) >= from) ?? all[0];
    if (hit) selectInEditor(hit.index ?? 0, (hit.index ?? 0) + hit[0].length);
  };

  const symbol = getCurrencySymbol(money.currency);
  const scheduled = money.milestones.reduce((n, x) => n + num(x.amount), 0);
  const total = num(money.totalAmount);
  const fmt = (n: number) => `${symbol}${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

  const handleSave = async () => {
    setTriedSave(true);
    if (Object.keys(errors).length > 0) {
      showToast("error", "Fix the highlighted fields first.");
      return;
    }
    try {
      setSaving(true);
      const res = await fetch(`/api/contracts/${contractId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...details,
          ...rest,
          finance: {
            totalAmount: total,
            currency: money.currency,
            milestones: money.milestones.map((x) => ({ ...x, amount: num(x.amount) })),
          },
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "We couldn't save your changes.");
      }
      // Keep the AI search index in step with the new text; nothing waits on it.
      fetch(`/api/contracts/${contractId}/reembed`, { method: "POST" }).catch(() => {});
      setInitial(JSON.stringify({ d: details, m: money }));
      router.push(backHref);
      router.refresh();
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "We couldn't save your changes.");
      setSaving(false);
    }
  };

  const backLink = <BackLink href={backHref} label="Back to draft" />;

  /* -------------------------------- Loading -------------------------------- */
  if (loading)
    return (
      <PageShell>
        {backLink}
        <div className="animate-pulse space-y-8" aria-busy="true" aria-label="Loading draft">
          <div className="space-y-4">
            <div className="h-7 w-24 rounded-full bg-hv-card" />
            <div className="h-12 w-1/2 rounded-xl bg-hv-card" />
          </div>
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="h-[32rem] rounded-[1.75rem] bg-hv-card" />
            <div className="space-y-3">
              <div className="h-72 rounded-[1.75rem] bg-hv-card" />
              <div className="h-56 rounded-[1.75rem] bg-hv-card" />
            </div>
          </div>
        </div>
      </PageShell>
    );

  if (loadError)
    return (
      <PageShell>
        {backLink}
        <section className={`${tile} flex flex-col items-center py-10 sm:py-14 text-center`}>
          <div className="grid size-14 place-items-center rounded-full bg-hv-red-soft">
            <AlertTriangle className="size-6 text-hv-red" />
          </div>
          <h1 className="mt-5 text-2xl font-normal tracking-[-0.04em] text-hv-ink">Couldn&apos;t open the editor.</h1>
          <p className="mt-1 text-[15px] text-hv-sub">{loadError}</p>
          <Link href={backHref} className={`${btnLine} mt-6`}>
            Back to draft
          </Link>
        </section>
      </PageShell>
    );

  const showErr = (k: keyof Details) => (triedSave ? errors[k] : undefined);
  const saveLabel = saving ? "Saving…" : "Save changes";

  // Like the Document page's info card: what this is, its state, and the actions.
  const statusCard = (
    <section className="rounded-[1.75rem] bg-hv-card p-4 sm:p-5">
      <p className="flex items-center gap-1.5 text-sm text-hv-sub">
        <span className={`size-1.5 rounded-full ${dirty ? "bg-hv-brand" : "bg-hv-muted"}`} />
        {dirty ? "Unsaved changes" : "Editing draft"}
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">{words.toLocaleString()} words</span>
      </p>
      <h1 className="mt-2 break-words text-xl font-medium leading-snug tracking-[-0.02em] text-hv-ink">
        {details.contractTitle.trim() || "Untitled contract"}
      </h1>
      <p className="mt-1 text-sm text-hv-sub">
        Only you can see this draft until you send it for review.
        {blanks > 0 && <span className="text-hv-blue"> {blanks} {blanks === 1 ? "blank" : "blanks"} left.</span>}
      </p>
      <div className="mt-4 hidden gap-2 md:flex">
        <Link href={backHref} className={`${btnLine} flex-1`}>
          Cancel
        </Link>
        <button type="button" onClick={handleSave} disabled={saving || !dirty} className={`${btnInk} flex-[1.6]`}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          {saveLabel}
        </button>
      </div>
    </section>
  );

  /* --------------------------------- Page ---------------------------------- */
  return (
    <PageShell>
      {backLink}

      {/* Same frame as the Document page: below xl the status card sits on top, from xl it heads the
          sticky side panel. */}
      <div className="xl:hidden">{statusCard}</div>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {/* ------------------------------ Document ------------------------------ */}
        <section className="flex min-w-0 flex-col rounded-[1.75rem] bg-hv-card p-2 sm:p-4" aria-labelledby="doc-title">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2 px-2 pb-3 pt-2 sm:px-3">
            <h2 id="doc-title" className="mr-auto text-xl font-medium tracking-[-0.03em] text-hv-ink">
              Contract text
            </h2>
            <div className="flex gap-1 rounded-full bg-hv-chip p-1" role="tablist" aria-label="Editor view">
              {viewTabs.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={`h-9 rounded-full px-4 text-sm font-medium transition-colors ${focusRing} ${
                    view === v ? "bg-hv-card text-hv-ink shadow-sm" : "text-hv-sub hover:text-hv-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {view === "write" && (sectionLines.length > 0 || blanks > 0) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-hv-line px-2 py-3 sm:px-3">
              {sectionLines.length > 0 && (
                <select
                  aria-label="Jump to section"
                  value=""
                  onChange={(e) => {
                    const sec = sectionLines[Number(e.target.value)];
                    if (sec) selectInEditor(sec.at, sec.at);
                  }}
                  className={`h-9 max-w-[14rem] cursor-pointer rounded-full bg-hv-chip px-4 text-sm font-medium text-hv-ink outline-none transition-colors hover:bg-hv-line ${focusRing}`}
                >
                  <option value="" disabled>
                    Jump to section…
                  </option>
                  {sectionLines.map((sec, i) => (
                    <option key={sec.at} value={i}>
                      {sec.text.charAt(0) + sec.text.slice(1).toLowerCase()}
                    </option>
                  ))}
                </select>
              )}
              {blanks > 0 && (
                <button
                  type="button"
                  onClick={nextBlank}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full bg-hv-blue-soft px-4 text-sm font-medium text-hv-blue transition-colors hover:bg-hv-blue/15 ${focusRing}`}
                >
                  <ArrowDown className="size-4" />
                  Next blank
                  <span className="tabular-nums opacity-70">{blanks}</span>
                </button>
              )}
              <p className="ml-auto hidden text-sm text-hv-muted sm:block">
                {blanks > 0 ? "Select a blank and type over it." : "CAPS lines become section headings."}
              </p>
            </div>
          )}

          {view === "document" ? (
            <DocumentEditor
              value={details.contractContent}
              onChange={(v) => set("contractContent", v)}
              fieldLabel={fieldLabel}
              kicker={details.companyName || undefined}
              logo={meta.logo}
              fallbackTitle={details.contractTitle || "Agreement"}
            />
          ) : view === "write" ? (
            <div className="relative rounded-2xl bg-hv-paper ring-1 ring-hv-line transition-shadow focus-within:bg-white focus-within:ring-2 focus-within:ring-hv-brand">
              <div ref={layerRef} aria-hidden="true" className={`${editorText} pointer-events-none absolute inset-0 text-hv-body`}>
                <Highlights text={details.contractContent} />
              </div>
              <textarea
                ref={taRef}
                value={details.contractContent}
                onChange={(e) => set("contractContent", e.target.value)}
                aria-label="Contract text"
                placeholder={"SCOPE OF SERVICES\n\n1. Describe what will be delivered…"}
                spellCheck={false}
                className={`${editorText} relative block min-h-[28rem] w-full resize-none overflow-hidden bg-transparent text-transparent caret-hv-ink outline-none placeholder:text-hv-muted selection:bg-hv-brand/20 selection:text-transparent`}
              />
            </div>
          ) : (
            <div className="rounded-2xl bg-hv-chip p-1.5 sm:p-6">
              <div className="mx-auto min-h-[28rem] max-w-[52rem] rounded-[1.25rem] bg-white px-4 py-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_40px_rgba(0,0,0,0.06)] sm:px-12 sm:py-14">
                {!details.contractContent.trim() ? (
                  <p className="py-20 text-center text-[15px] text-hv-muted">Nothing to preview yet. Write something first.</p>
                ) : structured ? (
                  <ContractPaper
                    doc={doc}
                    kicker={details.companyName || undefined}
                    logo={meta.logo}
                    fieldLabel={fieldLabel}
                    onBlank={(key) => {
                      const at = details.contractContent.search(new RegExp(`\\[MISSING:\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\]`));
                      if (at >= 0) selectInEditor(at, details.contractContent.indexOf("]", at) + 1);
                    }}
                  />
                ) : (
                  <div className="prose prose-zinc max-w-none text-hv-body prose-headings:font-medium prose-headings:tracking-[-0.02em] prose-headings:text-hv-ink">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{details.contractContent}</ReactMarkdown>
                  </div>
                )}
              </div>
              {structured && blanks > 0 && (
                <p className="mt-3 text-center text-sm text-hv-sub">Click a blue blank to fill it in.</p>
              )}
            </div>
          )}

          {/* Status line */}
          <p className="flex flex-wrap gap-x-3 gap-y-1 px-2 pb-1 pt-3 text-sm tabular-nums text-hv-muted sm:px-3">
            <span>{words.toLocaleString()} words</span>
            {structured && <span>· {sectionLines.length} sections</span>}
            {blanks > 0 ? (
              <span className="text-hv-blue">
                · {blanks} {blanks === 1 ? "blank" : "blanks"} left
              </span>
            ) : (
              details.contractContent.trim() && <span className="text-hv-green">· No blanks left</span>
            )}
          </p>
        </section>

        {/* ------------------------------ Sidebar ------------------------------- */}
        <aside className="hv-scroll-thin flex flex-col gap-3 xl:sticky xl:top-3 xl:max-h-[calc(100dvh-1.5rem)] xl:overflow-y-auto xl:pr-1">
          <div className="hidden xl:block">{statusCard}</div>
          <section className={tile} aria-labelledby="details-title">
            <h2 id="details-title" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
              Details
            </h2>
            <div className="mt-5 space-y-4">
              <Field label="Title" error={showErr("contractTitle")}>
                {(id) => (
                  <input
                    id={id}
                    value={details.contractTitle}
                    onChange={(e) => set("contractTitle", e.target.value)}
                    placeholder="Website redesign agreement"
                    className={inputClass}
                  />
                )}
              </Field>
              <Field label="Company">
                {(id) => (
                  <input id={id} value={details.companyName} onChange={(e) => set("companyName", e.target.value)} placeholder="Acme Ltd" className={inputClass} />
                )}
              </Field>
              <Field label="Other party's email" hint="They get the invite when you send it for review." error={showErr("partyB_Email")}>
                {(id) => (
                  <input
                    id={id}
                    type="email"
                    value={details.partyB_Email}
                    onChange={(e) => set("partyB_Email", e.target.value)}
                    placeholder="name@company.com"
                    className={inputClass}
                  />
                )}
              </Field>
              <Field label="Summary">
                {(id) => (
                  <textarea
                    id={id}
                    rows={4}
                    value={details.summary}
                    onChange={(e) => set("summary", e.target.value)}
                    placeholder="A sentence or two on what this contract covers."
                    className={`${inputClass} resize-y`}
                  />
                )}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Starts">
                  {(id) => <input id={id} type="date" value={details.startDate} onChange={(e) => set("startDate", e.target.value)} className={inputClass} />}
                </Field>
                <Field label="Deadline" error={showErr("deadline")}>
                  {(id) => (
                    <input
                      id={id}
                      type="date"
                      min={details.startDate || undefined}
                      value={details.deadline}
                      onChange={(e) => set("deadline", e.target.value)}
                      className={inputClass}
                    />
                  )}
                </Field>
              </div>
            </div>
          </section>

          <section className={tile} aria-labelledby="money-title">
            <h2 id="money-title" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
              Payment
            </h2>
            <div className="mt-5 grid grid-cols-[minmax(0,1fr)_7.5rem] gap-3">
              <Field label="Total">
                {(id) => (
                  <input
                    id={id}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={money.totalAmount}
                    onChange={(e) => setMoney((m) => ({ ...m, totalAmount: e.target.value }))}
                    placeholder="0"
                    className={`${inputClass} tabular-nums`}
                  />
                )}
              </Field>
              <Field label="Currency">
                {(id) => (
                  <select id={id} value={money.currency} onChange={(e) => setMoney((m) => ({ ...m, currency: e.target.value }))} className={inputClass}>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>

            <div className="mt-6 flex items-center justify-between">
              <h3 className="text-[15px] font-medium text-hv-ink">Schedule</h3>
              <button
                type="button"
                onClick={() => setMoney((m) => ({ ...m, milestones: [...m.milestones, { title: "", amount: "", dueDate: "", isPaid: false }] }))}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-hv-brand transition-colors hover:bg-hv-brand-soft ${focusRing}`}
              >
                <Plus className="size-4" /> Add payment
              </button>
            </div>

            {money.milestones.length === 0 ? (
              <p className="mt-3 rounded-2xl bg-hv-chip px-4 py-5 text-center text-sm text-hv-sub">
                No payments yet. Split the total into milestones with due dates.
              </p>
            ) : (
              <ol className="mt-3 space-y-2">
                {money.milestones.map((m, i) => (
                  <li key={i} className="rounded-2xl bg-hv-chip p-3">
                    <div className="flex items-center gap-2">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-hv-card text-xs font-medium tabular-nums text-hv-sub">
                        {i + 1}
                      </span>
                      <input
                        value={m.title}
                        onChange={(e) => setMilestone(i, { title: e.target.value })}
                        placeholder={`Payment ${i + 1}`}
                        aria-label={`Payment ${i + 1} name`}
                        className="min-w-0 flex-1 rounded-lg bg-transparent px-1 py-1 text-[15px] font-medium text-hv-ink outline-none placeholder:text-hv-muted focus:bg-hv-card focus:ring-2 focus:ring-hv-brand"
                      />
                      {m.isPaid && <span className="rounded-full bg-hv-green-soft px-2 py-0.5 text-xs font-medium text-hv-green">Paid</span>}
                      <button
                        type="button"
                        onClick={() => setMoney((x) => ({ ...x, milestones: x.milestones.filter((_, j) => j !== i) }))}
                        aria-label={`Remove payment ${i + 1}`}
                        className={`grid size-8 shrink-0 place-items-center rounded-full text-hv-muted transition-colors hover:bg-hv-red-soft hover:text-hv-red ${focusRing}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <label className="flex items-center gap-1.5 rounded-xl bg-hv-card px-3 ring-1 ring-transparent focus-within:ring-2 focus-within:ring-hv-brand">
                        <span className="text-sm text-hv-muted">{symbol}</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          value={m.amount}
                          onChange={(e) => setMilestone(i, { amount: e.target.value })}
                          placeholder="0"
                          aria-label={`Payment ${i + 1} amount`}
                          className="h-10 w-full min-w-0 bg-transparent text-sm tabular-nums text-hv-ink outline-none"
                        />
                      </label>
                      <input
                        type="date"
                        value={m.dueDate}
                        onChange={(e) => setMilestone(i, { dueDate: e.target.value })}
                        aria-label={`Payment ${i + 1} due date`}
                        className="h-10 min-w-0 rounded-xl bg-hv-card px-3 text-sm text-hv-ink outline-none focus:ring-2 focus:ring-hv-brand"
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}

            {money.milestones.length > 0 && (
              <p className={`mt-3 text-sm ${total > 0 && Math.abs(scheduled - total) > 0.005 ? "text-hv-red" : "text-hv-sub"}`}>
                Scheduled <span className="font-medium tabular-nums text-hv-ink">{fmt(scheduled)}</span>
                {total > 0 && (
                  <>
                    {" "}of <span className="tabular-nums">{fmt(total)}</span>
                    {Math.abs(scheduled - total) > 0.005 && ` · ${fmt(Math.abs(total - scheduled))} ${scheduled < total ? "left to schedule" : "over"}`}
                  </>
                )}
              </p>
            )}
          </section>
        </aside>
      </div>

      {/* Room so the last content isn't hidden behind the phone action bar. */}
      <div className="h-[calc(4.5rem+env(safe-area-inset-bottom))] md:hidden" aria-hidden="true" />

      {/* Phone action bar (the app's bottom tabs are hidden on contract pages). */}
      <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden">
        <div className="flex items-center gap-1.5 rounded-full bg-hv-card/95 p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] ring-1 ring-hv-line backdrop-blur">
          <Link href={backHref} className={`${btnLine} h-11 px-5 shadow-none`}>
            Cancel
          </Link>
          <button type="button" onClick={handleSave} disabled={saving || !dirty} className={`${btnInk} h-11 flex-1`}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
            {saveLabel}
          </button>
        </div>
      </div>

      {toast}
    </PageShell>
  );
}

/** Label, input and an optional hint or error underneath. */
function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className={error ? "[&_input]:!bg-hv-red-soft/50 [&_input]:!ring-hv-red/60" : undefined}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-hv-body">
        {label}
      </label>
      {children(id)}
      {error ? <p className="mt-1.5 text-sm text-hv-red">{error}</p> : hint && <p className="mt-1.5 text-sm text-hv-muted">{hint}</p>}
    </div>
  );
}
