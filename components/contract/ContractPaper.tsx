"use client";

// components/contract/ContractPaper.tsx
// Lays out a parsed contract as a readable document: section headings, hanging-number clauses,
// lettered items, real tables and signature cards. Blank fields show as labelled chips that can
// be clicked to go and fill them in. Used by the builder's live preview and its review page.

import { createContext, useContext, type ReactNode } from "react";
import type { ClausePart, ParsedContract, Signatory } from "./parseContract";

/** Wrap a value in these to highlight it in the document (the field being edited). */
export const MARK_START = "\u0001";
export const MARK_END = "\u0002";

type PaperContext = {
  fieldLabel: (key: string) => string;
  activeKey?: string | null;
  onBlank?: (key: string) => void;
};
const Ctx = createContext<PaperContext>({ fieldLabel: (k) => k });

const TOKEN = /(\[MISSING:\s*[^\]]+?\s*\]|\u0001[^\u0002]*\u0002)/g;

function Inline({ text }: { text: string }) {
  const parts = text.split(TOKEN);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        if (part.startsWith(MARK_START)) {
          return (
            <mark key={i} className="active-highlight rounded bg-hv-brand px-0.5 text-white ring-1 ring-hv-brand">
              {part.slice(1, -1)}
            </mark>
          );
        }
        return <Blank key={i} fieldKey={part.replace(/^\[MISSING:\s*|\s*\]$/g, "")} />;
      })}
    </>
  );
}

function Blank({ fieldKey }: { fieldKey: string }) {
  const { fieldLabel, activeKey, onBlank } = useContext(Ctx);
  const active = fieldKey === activeKey;
  const cls = `missing-token mx-0.5 inline-flex items-center gap-1 rounded-md px-1.5 align-[0.05em] font-sans text-[0.78em] font-medium leading-5 ring-1 ring-inset transition-colors ${
    active ? "active-highlight bg-hv-brand text-white ring-hv-brand" : "bg-hv-blue-soft text-hv-blue ring-hv-blue/25"
  }`;
  const label = fieldLabel(fieldKey);
  if (!onBlank) return <span className={cls}>{label}</span>;
  return (
    <button type="button" onClick={() => onBlank(fieldKey)} title={`Fill in ${label.toLowerCase()}`} className={`${cls} cursor-pointer hover:bg-hv-blue/15`}>
      {label}
    </button>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="my-2 overflow-x-auto">
      <table className="w-full max-w-md overflow-hidden rounded-lg font-sans text-[0.9em] ring-1 ring-hv-line">
        <thead className="bg-hv-chip text-left text-hv-sub">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="px-3 py-1.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-hv-line tabular-nums text-hv-ink">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="px-3 py-1.5">
                  <Inline text={c} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Part({ part }: { part: ClausePart }) {
  if (part.kind === "table") return <Table head={part.head} rows={part.rows} />;
  if (part.kind === "sub") {
    return (
      <p className="flex gap-2 pl-1">
        <span className="shrink-0 text-hv-muted">{part.label}</span>
        <span>
          <Inline text={part.text} />
        </span>
      </p>
    );
  }
  // Short "Label:" lines read as a lead-in.
  const lead = part.text.length < 48 && part.text.endsWith(":") && !part.text.includes("[MISSING");
  return <p className={lead ? "font-semibold text-hv-ink" : ""}>{<Inline text={part.text} />}</p>;
}

function SignatureCard({ s }: { s: Signatory }) {
  return (
    <div className="rounded-xl p-5 font-sans ring-1 ring-hv-line">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-hv-muted">{s.party}</p>
      <p className="mt-1 text-[1.05em] font-medium text-hv-ink">
        <Inline text={s.name} />
      </p>
      <dl className="mt-4 space-y-1.5 text-[0.88em]">
        {s.lines
          .filter((l) => !/^_+$/.test(l.value))
          .map((l, i) => (
            <div key={i} className="flex gap-3">
              <dt className="w-24 shrink-0 text-hv-muted">{l.label.replace(/^Authorized\s+/i, "")}</dt>
              <dd className="min-w-0 break-words text-hv-ink">
                <Inline text={l.value} />
              </dd>
            </div>
          ))}
      </dl>
      <div className="mt-8 border-b border-dashed border-hv-line-strong" />
      <p className="mt-1.5 text-[11px] text-hv-muted">Signature</p>
    </div>
  );
}

export function ContractPaper({
  doc,
  kicker,
  logo,
  meta,
  compact = false,
  ...ctx
}: PaperContext & {
  doc: ParsedContract;
  /** Small line above the title, e.g. the template name. */
  kicker?: string;
  logo?: string;
  /** Right-aligned text in the document's top strip, e.g. a reference number. */
  meta?: ReactNode;
  compact?: boolean;
}) {
  return (
    <Ctx.Provider value={ctx}>
      <article className={`font-serif text-hv-body ${compact ? "text-[13.5px] leading-[1.75]" : "text-[15px] leading-[1.8]"}`}>
        {(logo || meta) && (
          <div className="mb-10 flex items-center justify-between gap-4 font-sans">
            {logo ? <img src={logo} alt="" className="max-h-12 max-w-40 object-contain" /> : <span />}
            {meta && <span className="text-xs text-hv-muted">{meta}</span>}
          </div>
        )}

        <header className={`text-center ${compact ? "mb-8" : "mb-12"}`}>
          {kicker && <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.2em] text-hv-brand">{kicker}</p>}
          <h1 className={`mt-3 font-semibold leading-tight tracking-[-0.01em] text-hv-ink ${compact ? "text-xl" : "text-[1.85rem]"}`}>
            {doc.title ? <Inline text={doc.title} /> : "Agreement"}
          </h1>
          <div className="mx-auto mt-6 h-px w-16 bg-hv-ink" />
        </header>

        {doc.sections.map((s) => (
          <section key={s.id} id={s.id} className={`scroll-mt-28 ${compact ? "mb-7" : "mb-10"}`}>
            {s.heading && (
              <h2 className="mb-3 font-sans text-[0.72em] font-semibold uppercase tracking-[0.16em] text-hv-ink">{s.heading}</h2>
            )}
            <div className="space-y-3">
              {s.blocks.map((b, i) =>
                b.kind === "para" ? (
                  <p key={i} className={`whitespace-pre-line ${b.text.trim() === "and" ? "text-center italic text-hv-sub" : ""}`}>
                    <Inline text={b.text} />
                  </p>
                ) : b.kind === "table" ? (
                  <Table key={i} head={b.head} rows={b.rows} />
                ) : (
                  <div key={i} className="flex gap-3">
                    <span className="w-5 shrink-0 text-right tabular-nums text-hv-muted">{b.num}.</span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {b.parts.map((p, j) => (
                        <Part key={j} part={p} />
                      ))}
                    </div>
                  </div>
                )
              )}
            </div>
            {s.signatories && s.signatories.length > 0 && (
              <div className={`mt-6 grid gap-4 ${compact ? "" : "sm:grid-cols-2"}`}>
                {s.signatories.map((sig, i) => (
                  <SignatureCard key={i} s={sig} />
                ))}
              </div>
            )}
          </section>
        ))}
      </article>
    </Ctx.Provider>
  );
}
