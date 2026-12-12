"use client";

// components/contract/ContractPaper.tsx
// Lays out a parsed contract as a readable document: section headings, hanging-number clauses,
// lettered items, real tables and signature cards. Blank fields show as labelled chips that can
// be clicked to go and fill them in. Set in the app font (no serif) so it reads like the rest of Hive.

import { createContext, useContext, type ReactNode } from "react";
import type { Block, ClausePart, ParsedContract, Signatory } from "./parseContract";

/** Wrap a value in these to highlight it in the document (the field being edited). */
export const MARK_START = "\u0001";
export const MARK_END = "\u0002";

/** The document's details and how its blanks behave. Set once with <PaperProvider>. */
type PaperContext = {
  fieldLabel: (key: string) => string;
  /** The field being edited: its blank is highlighted. */
  activeKey?: string | null;
  /** Makes blanks clickable. */
  onBlank?: (key: string) => void;
  /** Small line above the title, e.g. the template name. */
  kicker?: string;
  logo?: string;
  /** The contract's name, for page headers and documents without a title of their own. */
  title?: string;
  /** Reference number, shown at the top of the document. */
  refId?: string;
};
const Ctx = createContext<PaperContext>({ fieldLabel: (k) => k });

export const usePaper = () => useContext(Ctx);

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
  const { fieldLabel, activeKey, onBlank } = usePaper();
  const active = fieldKey === activeKey;
  const cls = `missing-token mx-0.5 inline-flex items-center gap-1 rounded-md px-1.5 align-[0.05em] text-[0.78em] font-medium leading-5 ring-1 ring-inset transition-colors ${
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
      <table className="w-full max-w-md overflow-hidden rounded-lg text-[0.9em] ring-1 ring-hv-line">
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
      <p className="flex gap-2.5 pl-0.5">
        <span className="w-5 shrink-0 text-hv-sub">{part.label}</span>
        <span>
          <Inline text={part.text} />
        </span>
      </p>
    );
  }
  // Short "Label:" lines read as a lead-in.
  const lead = part.text.length < 48 && part.text.endsWith(":") && !part.text.includes("[MISSING");
  return <p className={lead ? "font-medium text-hv-ink" : ""}>{<Inline text={part.text} />}</p>;
}

function SignatureCard({ s }: { s: Signatory }) {
  const sigLine = s.lines.find((l) => /^signature$/i.test(l.label));
  // Signing replaces the "____" line with "DIGITALLY SIGNED by <id> (<role>) on <date>".
  const signedOn = sigLine?.value.match(/^DIGITALLY SIGNED\b.*?\bon\s+(.+)$/i)?.[1];
  return (
    <div className="rounded-xl p-4 ring-1 sm:p-5 ring-hv-line">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-hv-muted">{s.party}</p>
      <p className="mt-1 text-[1.05em] font-medium text-hv-ink">
        <Inline text={s.name} />
      </p>
      <dl className="mt-4 space-y-1.5 text-[0.88em]">
        {s.lines
          .filter((l) => l !== sigLine)
          .map((l, i) => (
            <div key={i} className="flex gap-3">
              <dt className="w-24 shrink-0 text-hv-muted">{l.label.replace(/^Authorized\s+/i, "")}</dt>
              <dd className="min-w-0 break-words text-hv-ink">
                <Inline text={l.value} />
              </dd>
            </div>
          ))}
      </dl>
      {signedOn ? (
        <div className="mt-6 flex items-center gap-2.5 rounded-lg bg-hv-green-soft px-3 py-2.5 text-hv-green">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" className="size-4 shrink-0" aria-hidden="true">
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <span className="text-[0.85em] font-medium">Signed digitally · {signedOn}</span>
        </div>
      ) : (
        <>
          <div className="mt-8 border-b border-dashed border-hv-line-strong" />
          <p className="mt-1.5 text-[11px] text-hv-muted">Signature</p>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * The document as a flat list of pieces. ContractPaper renders them one after another; the PDF viewer
 * measures them and deals them out onto A4 pages. Spacing is padding (not margin) on each piece, so a
 * piece's measured height is exactly the room it takes.
 * ---------------------------------------------------------------------------------------------- */

const KEEP_UPPER = new Set(["IP", "NDA", "GDPR", "USA", "UK", "EU", "VAT", "GST", "SOW", "SLA", "LLC", "LTD", "INC"]);
/** "SCOPE OF SERVICES" -> "Scope of services"; text that isn't all caps is left alone. */
export function sentenceCase(t: string) {
  if (t !== t.toUpperCase() || !/[A-Z]/.test(t)) return t;
  const words = t.toLowerCase().split(/(\s+)/);
  return words
    .map((w, i) => {
      const bare = w.replace(/[^a-z]/g, "").toUpperCase();
      if (KEEP_UPPER.has(bare)) return w.toUpperCase();
      return i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w;
    })
    .join("");
}

/** `section` is the id of the section a piece belongs to (none for the masthead). */
export type PaperItem =
  | { kind: "masthead"; anchor?: string; section?: undefined }
  | { kind: "heading"; text: string; n: number; anchor?: string; section: string }
  | { kind: "block"; block: Block; sec?: number; anchor?: string; last?: boolean; section: string }
  | { kind: "signatures"; signatories: Signatory[]; anchor?: string; section: string };

/** Wraps a piece; tints it while its section is highlighted (a jump from the Clauses tab or the builder). */
export function HighlightWrap({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <div
      data-highlighted={on || undefined}
      className={`rounded-sm transition-[background-color,box-shadow] duration-700 ${
        on ? "bg-hv-brand-soft shadow-[0_0_0_10px_var(--color-hv-brand-soft)]" : "bg-transparent shadow-[0_0_0_10px_transparent]"
      }`}
    >
      {children}
    </div>
  );
}

export function flattenContract(doc: ParsedContract): PaperItem[] {
  const items: PaperItem[] = [{ kind: "masthead" }];
  let n = 0;
  for (const s of doc.sections) {
    const sec = s.heading ? ++n : undefined;
    let anchor: string | undefined = s.id;
    const take = () => {
      const a = anchor;
      anchor = undefined;
      return a;
    };
    const section = s.id;
    if (s.heading) items.push({ kind: "heading", text: s.heading, n: sec!, anchor: take(), section });
    s.blocks.forEach((block, i) =>
      items.push({ kind: "block", block, sec, anchor: take(), last: i === s.blocks.length - 1 && !s.signatories?.length, section })
    );
    if (s.signatories?.length) items.push({ kind: "signatures", signatories: s.signatories, anchor: take(), section });
  }
  return items;
}

/** Front matter for the first page: who the agreement is between and its key facts. */
export type CoverInfo = {
  parties: { label: string; role?: string; name: string }[];
  facts: { label: string; value: string }[];
};
type MastheadProps = { title: string | null; kicker?: string; logo?: string; meta?: ReactNode; cover?: CoverInfo };

/** Sets up blank labels / active field / blank clicks for the pieces rendered inside. */
export function PaperProvider({ children, ...ctx }: PaperContext & { children: ReactNode }) {
  return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>;
}

export function PaperPiece({
  item,
  masthead,
  wideSignatures = true,
  anchors = true,
}: {
  item: PaperItem;
  masthead: MastheadProps;
  wideSignatures?: boolean;
  /** Off for copies of the document (page viewer, thumbnails) so section ids stay unique. */
  anchors?: boolean;
}) {
  const id = anchors ? item.anchor : undefined;
  if (item.kind === "masthead") {
    return (
      <div className="pb-[1.6em]">
        {(masthead.logo || masthead.meta) && (
          <div className="mb-[2.2em] flex items-center justify-between gap-4">
            {masthead.logo ? <img src={masthead.logo} alt="" className="max-h-11 max-w-40 object-contain" /> : <span />}
            {masthead.meta && <span className="text-[0.82em] tabular-nums text-hv-muted">{masthead.meta}</span>}
          </div>
        )}
        <header className="border-b border-hv-line pb-[1.6em]">
          {masthead.cover && <div className="mb-[1.1em] h-[3px] w-[2.6em] rounded-full bg-hv-brand" />}
          {masthead.kicker && <p className="text-[0.85em] font-medium text-hv-brand">{masthead.kicker}</p>}
          <h1
            className={`mt-[0.35em] font-medium leading-[1.15] tracking-[-0.03em] text-hv-ink ${masthead.cover ? "text-[2.15em]" : "text-[1.9em]"}`}
          >
            {masthead.title ? <Inline text={sentenceCase(masthead.title)} /> : "Agreement"}
          </h1>
          {masthead.cover && masthead.cover.parties.length > 0 && (
            <div className="mt-[1.4em]">
              <p className="text-[0.72em] font-semibold uppercase tracking-[0.16em] text-hv-muted">Between</p>
              <div className="mt-[0.6em] grid grid-cols-2 gap-[0.8em]">
                {masthead.cover.parties.map((p, i) => (
                  <div key={i} className="rounded-lg bg-hv-chip px-[1em] py-[0.8em]">
                    <p className="text-[0.72em] font-semibold uppercase tracking-[0.14em] text-hv-muted">
                      {p.label}
                      {p.role && <span className="font-medium normal-case tracking-normal"> · {p.role}</span>}
                    </p>
                    <p className="mt-[0.2em] text-[1.05em] font-medium leading-snug text-hv-ink">{p.name || "—"}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          {masthead.cover && masthead.cover.facts.length > 0 && (
            <dl className="mt-[1.1em] flex flex-wrap gap-x-[2.4em] gap-y-[0.6em]">
              {masthead.cover.facts.map((f) => (
                <div key={f.label}>
                  <dt className="text-[0.72em] font-semibold uppercase tracking-[0.14em] text-hv-muted">{f.label}</dt>
                  <dd className="mt-[0.15em] font-medium text-hv-ink">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </header>
      </div>
    );
  }
  if (item.kind === "heading") {
    return (
      <h2 id={id} className="flex scroll-mt-28 items-baseline gap-2 pb-[0.6em] pt-[1.1em] @md:gap-3 @md:pb-[0.7em] text-[1.08em] font-semibold tracking-[-0.01em] text-hv-ink">
        <span className="shrink-0 text-[0.8em] font-medium tabular-nums text-hv-brand @md:w-[2.43em]">{String(item.n).padStart(2, "0")}</span>
        <span className="min-w-0">{sentenceCase(item.text)}</span>
      </h2>
    );
  }
  if (item.kind === "signatures") {
    return (
      <div id={id} className={`scroll-mt-28 grid gap-4 pb-[0.8em] pt-[1.2em] ${wideSignatures ? "sm:grid-cols-2" : ""}`}>
        {item.signatories.map((sig, i) => (
          <SignatureCard key={i} s={sig} />
        ))}
      </div>
    );
  }
  const b = item.block;
  const pad = item.last ? "pb-[1.4em]" : "pb-[0.75em]";
  // From a 28rem-wide column up (container query, so PDF pages always get it): the number column is 2.1em of
  // body text (= 2.43em of the smaller heading number) plus a 0.75rem gap, and clause text, paragraphs and
  // tables line up with the heading text. Narrower (phones) the text uses the full width.
  const indent = item.sec ? "@md:pl-[calc(2.1em_+_0.75rem)]" : "";
  if (b.kind === "para") {
    return (
      <p id={id} className={`scroll-mt-28 whitespace-pre-line ${pad} ${indent} ${b.text.trim() === "and" ? "text-[0.9em] text-hv-muted" : ""}`}>
        <Inline text={b.text} />
      </p>
    );
  }
  if (b.kind === "table") {
    return (
      <div id={id} className={`scroll-mt-28 ${pad} ${indent}`}>
        <Table head={b.head} rows={b.rows} />
      </div>
    );
  }
  return (
    <div id={id} className={`flex scroll-mt-28 gap-2 @md:gap-3 ${pad}`}>
      <span className="w-[1.9em] shrink-0 tabular-nums text-hv-muted @md:w-[2.1em]">
        <span className="text-[0.86em]">{item.sec ? `${item.sec}.${b.num}` : `${b.num}.`}</span>
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        {b.parts.map((p, j) => (
          <Part key={j} part={p} />
        ))}
      </div>
    </div>
  );
}

/** The whole contract as one continuous document (live preview, review page, reader mode). */
export function ContractPaper({
  doc,
  compact = false,
  highlightSection,
}: {
  doc: ParsedContract;
  compact?: boolean;
  /** Id of a section to tint (fades when cleared). */
  highlightSection?: string | null;
}) {
  const { kicker, logo, refId } = usePaper();
  const items = flattenContract(doc);
  const masthead = { title: doc.title, kicker, logo, meta: refId ? `Ref ${refId}` : undefined };
  return (
    <article className={`@container [overflow-wrap:anywhere] text-hv-body ${compact ? "text-[13.5px] leading-[1.7]" : "text-[15px] leading-[1.75]"}`}>
      {items.map((item, i) => (
        <HighlightWrap key={i} on={!!highlightSection && item.section === highlightSection}>
          <PaperPiece item={item} masthead={masthead} wideSignatures={!compact} />
        </HighlightWrap>
      ))}
    </article>
  );
}
