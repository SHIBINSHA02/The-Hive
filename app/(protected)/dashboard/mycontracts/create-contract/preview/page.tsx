"use client";

// Review: the last step of the builder. The whole contract as one readable document with a
// contents list, and a side panel with the deal at a glance, what's still missing, the logo,
// and Save / Download PDF. Every blank in the document links to the field that fills it.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, CheckCircle2, Download, Loader2, Pencil, Save, X } from "lucide-react";
import { ContractPaper } from "@/components/contract/ContractPaper";
import { parseContract } from "@/components/contract/parseContract";
import { LogoUpload, focusRing } from "@/components/contract/ui";
import { initials } from "@/components/dashboard/contractStatus";
import { formatCurrency } from "@/lib/currency";
import { useContract } from "../_context/ContractContext";
import { builderHref, clauseTitle, fieldHref, useStepStatus } from "../_components/useStepStatus";

type Toast = { kind: "success" | "error"; message: string } | null;

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function parseDay(s?: string) {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
const fmtDay = (s?: string) =>
  parseDay(s)?.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) ?? (s || "Not set");

const btn = `inline-flex h-10 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

export default function ReviewPage() {
  const router = useRouter();
  const { contractType: type, template, formData, selectedClauses, resetForm, updateField } = useContract();
  const { missing, steps } = useStepStatus();

  const [busy, setBusy] = useState<null | "save" | "pdf">(null);
  const [toast, setToast] = useState<Toast>(null);
  const [refId, setRefId] = useState("");
  const [activeSection, setActiveSection] = useState<string | null>(null);

  useEffect(() => setRefId(Math.random().toString(36).slice(2, 8).toUpperCase()), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const text = useMemo(
    () => template.generateContract({ placeholderValues: formData, selectedOptionalClauses: selectedClauses, isDraft: true }),
    [template, formData, selectedClauses]
  );
  const doc = useMemo(() => parseContract(text), [text]);

  const fieldLabel = (key: string) => String(template.contractPlaceholders[key]?.label ?? key).replace(/\s*\(optional\)\s*$/i, "");
  const required = missing.flatMap((keys) => keys);
  const optionalBlanks = new Set(Array.from(text.matchAll(/\[MISSING:\s*([^\]]+?)\s*\]/g), (m) => m[1]).filter((k) => !required.includes(k)));
  const ready = required.length === 0;
  const blanksIn = (id: string) => {
    const s = doc.sections.find((x) => x.id === id);
    return s ? (JSON.stringify(s).match(/\[MISSING:/g) || []).length : 0;
  };

  // Highlight the section being read in the contents list.
  useEffect(() => {
    const root = document.getElementById("app-main");
    const els = doc.sections.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActiveSection(hit.target.id);
      },
      { root, rootMargin: "-15% 0px -70% 0px" }
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [doc]);

  const goToBlank = (key: string) => {
    const href = fieldHref(type, steps, key);
    if (href) router.push(href);
  };

  const handleDownloadPDF = async () => {
    setBusy("pdf");
    try {
      const response = await fetch("/api/contract/generate-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contractType: type, formData, selectedClauses }),
      });
      if (!response.ok) throw new Error("Failed to assemble PDF content.");
      const { fullText, title } = await response.json();

      const element = document.createElement("div");
      element.innerHTML = `
        <div style="font-family: 'Times New Roman', serif; padding: 60px; line-height: 1.6; color: black; background: white;">
          <h1 style="text-align: center; text-transform: uppercase; margin-bottom: 40px; font-size: 24px;">${escapeHtml(title)}</h1>
          <div style="white-space: pre-wrap; font-size: 14px;">${escapeHtml(fullText)}</div>
        </div>
      `;
      const html2pdf = (await import("html2pdf.js")).default;
      await html2pdf()
        .set({
          margin: 0,
          filename: `${title.replace(/\s+/g, "_")}_Final.pdf`,
          image: { type: "jpeg" as const, quality: 0.98 },
          html2canvas: { scale: 2, letterRendering: true },
          jsPDF: { unit: "in", format: "letter", orientation: "portrait" as const },
        })
        .from(element)
        .save();
      setToast({ kind: "success", message: "PDF downloaded." });
    } catch (error) {
      console.error("PDF Error:", error);
      setToast({ kind: "error", message: "Couldn't make the PDF. Please try again." });
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    setBusy("save");
    try {
      const response = await fetch("/api/contract/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contractType: type, formData, selectedClauses }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Couldn't save the contract.");
      }
      resetForm();
      router.push("/dashboard/mycontracts?status=created");
    } catch (error) {
      console.error(error);
      setToast({ kind: "error", message: error instanceof Error ? error.message : "Couldn't save the contract." });
      setBusy(null);
    }
  };

  // ---------- at-a-glance data ----------
  const amount = parseFloat((formData.PAYMENT_AMOUNT || "").replace(/[^0-9.]/g, ""));
  const currency = formData.PAYMENT_CURRENCY || "USD";
  const value = Number.isFinite(amount) ? formatCurrency(amount, currency) : null;
  const schedule = formData.PAYMENT_SCHEDULE || "";
  const payments = schedule.includes("| Date | Amount |")
    ? schedule
        .split("\n")
        .filter((l) => /^\|\s*\d{4}-/.test(l))
        .map((l) => l.split("|").map((c) => c.trim()).filter(Boolean))
    : [];
  const start = parseDay(formData.START_DATE);
  const end = parseDay(formData.END_DATE);
  const days = start && end ? Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1 : null;
  const pages = Math.max(1, Math.round(doc.words / 450));
  const title = formData.AGREEMENT_TITLE?.trim() || template.templateConfig.name;

  return (
    <>
      {/* ---------- TOOLBAR ---------- */}
      <div className="sticky top-3 z-20 flex flex-wrap items-center gap-3 rounded-[1.75rem] bg-hv-card/90 p-3 pl-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] backdrop-blur-md sm:flex-nowrap">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium text-hv-ink">{title}</p>
          <p className="truncate text-sm text-hv-sub">
            {template.templateConfig.name} · about {pages} {pages === 1 ? "page" : "pages"}
            {refId && <> · Ref {refId}</>}
          </p>
        </div>
        {ready ? (
          <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-hv-green-soft px-3 py-1.5 text-sm font-medium text-hv-green md:inline-flex">
            <CheckCircle2 className="size-4" /> Ready to save
          </span>
        ) : (
          <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-hv-blue-soft px-3 py-1.5 text-sm font-medium text-hv-blue md:inline-flex">
            <AlertTriangle className="size-4" /> {required.length} required left
          </span>
        )}
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={busy !== null}
            className={`${btn} flex-1 bg-hv-chip text-hv-ink hover:bg-hv-line sm:flex-none`}
          >
            {busy === "pdf" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            PDF
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!ready || busy !== null}
            title={ready ? undefined : "Fill in the required fields first"}
            className={`${btn} flex-[2] bg-hv-brand px-5 text-white hover:bg-hv-brand-deep sm:flex-none`}
          >
            {busy === "save" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {busy === "save" ? "Saving…" : "Save contract"}
          </button>
        </div>
      </div>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_21rem] 2xl:grid-cols-[13rem_minmax(0,1fr)_21rem]">
        {/* ---------- CONTENTS ---------- */}
        <nav aria-label="Contents" className="sticky top-24 hidden max-h-[calc(100dvh-7.5rem)] overflow-y-auto py-2 2xl:block">
          <p className="px-3 pb-2 text-xs font-medium uppercase tracking-[0.12em] text-hv-muted">Contents</p>
          <ol className="space-y-0.5">
            {doc.sections.map((s) => {
              const n = blanksIn(s.id);
              const active = s.id === activeSection;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    className={`flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm transition-colors ${focusRing} ${
                      active ? "bg-hv-card font-medium text-hv-ink" : "text-hv-sub hover:text-hv-ink"
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate">{s.label}</span>
                    {n > 0 && <span className="size-1.5 shrink-0 rounded-full bg-hv-blue" aria-label={`${n} blanks`} />}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* ---------- DOCUMENT ---------- */}
        <div className="order-2 min-w-0 xl:order-none">
          <div className="mx-auto max-w-[52rem] rounded-[1.75rem] bg-white px-6 py-12 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_40px_rgba(0,0,0,0.06)] sm:px-14 sm:py-16 lg:px-20">
            <ContractPaper
              doc={doc}
              kicker={template.templateConfig.name}
              logo={formData.COMPANY_LOGO || undefined}
              meta={refId ? `Ref ${refId}` : undefined}
              fieldLabel={fieldLabel}
              onBlank={goToBlank}
            />
          </div>
        </div>

        {/* ---------- SIDE PANEL ---------- */}
        <aside className="order-1 flex flex-col gap-3 xl:sticky xl:top-24 xl:order-none xl:max-h-[calc(100dvh-7.5rem)] xl:overflow-y-auto">
          {/* What's missing */}
          <section className={`rounded-[1.75rem] p-5 ${ready ? "bg-hv-green-soft" : "bg-hv-card"}`}>
            {ready ? (
              <div className="flex gap-3">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-hv-green" />
                <div>
                  <h2 className="text-[15px] font-medium text-hv-ink">Everything required is filled in</h2>
                  <p className="mt-0.5 text-sm text-hv-sub">
                    Saving adds it to My contracts, where you can invite the other side.
                    {optionalBlanks.size > 0 && ` ${optionalBlanks.size} optional ${optionalBlanks.size === 1 ? "field is" : "fields are"} still blank.`}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <h2 className="text-[15px] font-medium text-hv-ink">
                  {required.length} required {required.length === 1 ? "field" : "fields"} to go
                </h2>
                <ul className="mt-2 -mx-2">
                  {required.slice(0, 5).map((key) => (
                    <li key={key}>
                      <Link
                        href={fieldHref(type, steps, key) ?? "#"}
                        className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-hv-chip ${focusRing}`}
                      >
                        <span className="size-1.5 shrink-0 rounded-full bg-hv-blue" />
                        <span className="min-w-0 flex-1 truncate text-hv-ink">{fieldLabel(key)}</span>
                        <ArrowRight className="size-3.5 text-hv-muted transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    </li>
                  ))}
                </ul>
                {required.length > 5 && <p className="mt-1 text-sm text-hv-muted">and {required.length - 5} more</p>}
              </>
            )}
          </section>

          {/* At a glance */}
          <section className="rounded-[1.75rem] bg-hv-card p-5">
            <h2 className="text-[15px] font-medium text-hv-ink">At a glance</h2>

            <Glance label="Parties" href={builderHref(type, 0)}>
              <div className="space-y-2.5">
                <Party name={formData.PARTY_A_NAME} role="Client" />
                <Party name={formData.PARTY_B_NAME} role="Contractor" />
              </div>
            </Glance>

            <Glance label="Value" href={builderHref(type, 2)}>
              <p className="text-2xl font-medium tracking-[-0.03em] tabular-nums text-hv-ink">{value ?? "Not set"}</p>
              {payments.length > 0 ? (
                <ul className="mt-2 space-y-1 text-sm tabular-nums">
                  {payments.slice(0, 3).map(([d, a], i) => (
                    <li key={i} className="flex justify-between gap-3 text-hv-sub">
                      <span>{fmtDay(d)}</span>
                      <span className="text-hv-ink">{a}</span>
                    </li>
                  ))}
                  {payments.length > 3 && <li className="text-hv-muted">+ {payments.length - 3} more payments</li>}
                </ul>
              ) : (
                schedule && <p className="mt-1 text-sm text-hv-sub">{schedule}</p>
              )}
            </Glance>

            <Glance label="Term" href={builderHref(type, 1)}>
              <p className="text-[15px] text-hv-ink">
                {fmtDay(formData.START_DATE)} <span className="text-hv-muted">→</span> {fmtDay(formData.END_DATE)}
              </p>
              {days !== null && days > 0 && <p className="text-sm text-hv-sub">{days} days</p>}
            </Glance>

            <Glance label="Governing law" href={builderHref(type, 3)}>
              <p className="text-[15px] text-hv-ink">
                {[formData.GOVERNING_LAW_STATE, formData.GOVERNING_LAW_COUNTRY].filter(Boolean).join(", ") || "Not set"}
              </p>
            </Glance>

            <Glance label="Extra clauses" href={builderHref(type, 4)}>
              {selectedClauses.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedClauses.map((c) => (
                    <span key={c} className="rounded-full bg-hv-chip px-2.5 py-1 text-xs font-medium text-hv-body">
                      {clauseTitle(c)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[15px] text-hv-sub">None added</p>
              )}
            </Glance>
          </section>

          {/* Logo */}
          <section className="flex items-center gap-4 rounded-[1.75rem] bg-hv-card p-5">
            <div className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-hv-chip">
              {formData.COMPANY_LOGO ? (
                <img src={formData.COMPANY_LOGO} alt="Your logo" className="size-full object-contain p-1.5" />
              ) : (
                <span className="text-xs font-medium text-hv-muted">Logo</span>
              )}
              <LogoUpload onFile={(dataUrl) => updateField("COMPANY_LOGO", dataUrl)} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-medium text-hv-ink">Letterhead logo</h2>
              <p className="text-sm text-hv-sub">{formData.COMPANY_LOGO ? "Shown at the top of the contract." : "Click the square to add one."}</p>
            </div>
            {formData.COMPANY_LOGO && (
              <button
                type="button"
                onClick={() => updateField("COMPANY_LOGO", "")}
                aria-label="Remove logo"
                className={`grid size-9 shrink-0 place-items-center rounded-full text-hv-muted hover:bg-hv-chip hover:text-hv-ink ${focusRing}`}
              >
                <X className="size-4" />
              </button>
            )}
          </section>
        </aside>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-[70] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full px-5 py-3 text-[0.9375rem] font-medium text-white motion-safe:animate-[hv-up_0.3s_ease-out_both] md:bottom-6 ${
            toast.kind === "success" ? "bg-hv-ink" : "bg-hv-red"
          }`}
        >
          {toast.kind === "success" ? <CheckCircle2 className="size-5 shrink-0 text-hv-sky" /> : <AlertTriangle className="size-5 shrink-0" />}
          {toast.message}
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="ml-1 opacity-70 hover:opacity-100">
            <X className="size-4" />
          </button>
        </div>
      )}
    </>
  );
}

function Glance({ label, href, children }: { label: string; href: string; children: ReactNode }) {
  return (
    <div className="group mt-4 border-t border-hv-line pt-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-hv-muted">{label}</h3>
        <Link
          href={href}
          aria-label={`Edit ${label.toLowerCase()}`}
          className={`grid size-7 place-items-center rounded-full text-hv-muted opacity-60 transition hover:bg-hv-chip hover:text-hv-ink group-hover:opacity-100 ${focusRing}`}
        >
          <Pencil className="size-3.5" />
        </Link>
      </div>
      {children}
    </div>
  );
}

function Party({ name, role }: { name?: string; role: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-hv-brand-soft text-xs font-semibold text-hv-brand">
        {name ? initials(name) : "?"}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[15px] text-hv-ink">{name || "Not set"}</p>
        <p className="text-xs text-hv-muted">{role}</p>
      </div>
    </div>
  );
}
