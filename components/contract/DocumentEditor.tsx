// components/contract/DocumentEditor.tsx
// The draft's text edited as the document it is: every section is laid out exactly like the Document page
// (numbered headings, clauses, tables, signature cards). Click a section to edit that section's text in
// place; click a blue blank to jump straight to it. Sections can be added and deleted.
//
// The text is the plain format the templates write: sections separated by three empty lines (the same
// split parseContract uses), so editing here and in "Plain text" always round-trips.
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { PaperPiece, PaperProvider, flattenContract, sentenceCase, type PaperItem } from "@/components/contract/ContractPaper";
import { parseContract } from "@/components/contract/parseContract";
import { focusRing } from "@/components/contract/ui";

const SEP = "\n\n\n\n";
const NEW_SECTION = "NEW SECTION\n\n1. ";
const MISSING = /\[MISSING:[^\]]*\]/;

/** Sections of the text, as parseContract splits them. */
export function splitSections(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n{4,}/)
    .map((c) => c.replace(/^\n+/, "").replace(/\s+$/, ""))
    .filter((c) => c.trim());
}
const joinSections = (chunks: string[]) => chunks.filter((c) => c.trim()).join(SEP);

/** A first chunk that is one short line is the document's title (same rule as parseContract). */
const isTitleChunk = (chunks: string[], i: number) => i === 0 && chunks.length > 1 && !chunks[0].includes("\n") && chunks[0].length < 140;

/** Heading of a chunk for labels ("Payment terms"), or a short preview of its text. */
function chunkLabel(chunk: string, title: boolean) {
  if (title) return "Title";
  const first = chunk.split("\n")[0].trim();
  if (/^IN WITNESS WHEREOF/i.test(first)) return "Signatures";
  if (/^[A-Z][A-Z0-9 ()&,'’\-/]{2,80}$/.test(first)) return sentenceCase(first.replace(/\s*\(.*\)$/, ""));
  return first.length > 40 ? `${first.slice(0, 38)}…` : first;
}

type Editing = { index: number; draft: string; before: string[]; after: string[]; title: boolean; select?: string | "heading" };

export default function DocumentEditor({
  value,
  onChange,
  fieldLabel,
  kicker,
  logo,
  fallbackTitle,
}: {
  value: string;
  onChange: (text: string) => void;
  fieldLabel: (key: string) => string;
  kicker?: string;
  logo?: string;
  fallbackTitle: string;
}) {
  const chunks = useMemo(() => splitSections(value), [value]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  // While a section is open, the text is rebuilt from the sections around it plus the draft, so typing
  // blank lines (which can split a section) or clearing it never scrambles the rest.
  const commit = (e: Editing, draft: string) => {
    setEditing({ ...e, draft });
    onChange(joinSections([...e.before, draft, ...e.after]));
  };

  const open = (index: number, select?: Editing["select"], source: string[] = display) => {
    setEditing({
      index,
      draft: source[index] ?? "",
      before: source.slice(0, index),
      after: source.slice(index + 1),
      title: isTitleChunk(source, index),
      select,
    });
  };
  const close = () => setEditing(null);

  // Focus the open section's box: select a blank, the heading of a new section, or put the caret at the end.
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta || !editing) return;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  }, [editing]);
  useEffect(() => {
    const ta = taRef.current;
    if (!ta || !editing) return;
    ta.focus({ preventScroll: true });
    const { draft, select } = editing;
    if (select === "heading") ta.setSelectionRange(0, draft.indexOf("\n") < 0 ? draft.length : draft.indexOf("\n"));
    else if (select) {
      const at = draft.search(new RegExp(`\\[MISSING:\\s*${select.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\]`));
      if (at >= 0) ta.setSelectionRange(at, draft.indexOf("]", at) + 1);
    }
    ta.closest("[data-chunk]")?.scrollIntoView({ block: "center", behavior: "smooth" });
    // Only when a section opens, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.index, editing?.select]);

  const addAfter = (i: number) => {
    const next = [...display.slice(0, i + 1), NEW_SECTION, ...display.slice(i + 1)];
    onChange(joinSections(next));
    open(i + 1, "heading", next);
  };
  const remove = (e: Editing) => {
    onChange(joinSections([...e.before, ...e.after]));
    close();
  };

  const nextBlank = () => {
    const from = editing ? editing.index + 1 : 0;
    const order = [...display.keys()].slice(from).concat([...display.keys()].slice(0, from));
    const i = order.find((j) => MISSING.test(display[j]));
    if (i === undefined) return;
    const key = display[i].match(/\[MISSING:\s*([^\]]+?)\s*\]/)?.[1];
    open(i, key);
  };
  const blanks = (value.match(/\[MISSING:[^\]]*\]/g) ?? []).length;

  // While a section is open the page is drawn from the snapshot taken when it opened (the open slot is
  // the editor), so text typed into it can never appear twice.
  const display = useMemo(() => (editing ? [...editing.before, editing.draft, ...editing.after] : chunks), [editing, chunks]);

  // Heading numbers run across the whole document, so each section is rendered with its offset.
  const rendered = useMemo(() => {
    let no = 0;
    return display.map((chunk, i) => {
      if (editing ? editing.title && i === editing.index : isTitleChunk(display, i)) return { title: true as const, items: [] as PaperItem[] };
      const items = flattenContract(parseContract(chunk))
        .filter((it) => it.kind !== "masthead")
        .map((it) => (it.kind === "heading" ? { ...it, n: it.n + no } : it.kind === "block" && it.sec ? { ...it, sec: it.sec + no } : it));
      no += items.filter((it) => it.kind === "heading").length;
      return { title: false as const, items };
    });
  }, [display, editing]);

  const hasTitle = rendered[0]?.title ?? false;
  const masthead = { title: hasTitle ? display[0] : fallbackTitle, kicker, logo };
  const sections = display.map((c, i) => ({ i, label: chunkLabel(c, rendered[i].title) })).filter((s) => !rendered[s.i].title);

  const editor = (e: Editing) => (
    <div className="-mx-3 rounded-2xl bg-hv-brand-soft/40 p-3 ring-2 ring-hv-brand sm:-mx-5 sm:p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium uppercase tracking-[0.12em] text-hv-brand">Editing · {chunkLabel(e.draft || "Section", e.title)}</span>
        <div className="ml-auto flex gap-1.5">
          {!e.title && (
            <button
              type="button"
              onClick={() => remove(e)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-hv-sub hover:bg-hv-red-soft hover:text-hv-red ${focusRing}`}
            >
              <Trash2 className="size-3.5" /> Delete
            </button>
          )}
          <button
            type="button"
            onClick={close}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full bg-hv-ink px-3.5 text-sm font-medium text-white hover:opacity-90 ${focusRing}`}
          >
            <Check className="size-3.5" /> Done
          </button>
        </div>
      </div>
      <textarea
        ref={taRef}
        value={e.draft}
        onChange={(ev) => {
          commit(e, ev.target.value);
          ev.target.style.height = "auto";
          ev.target.style.height = `${ev.target.scrollHeight}px`;
        }}
        onKeyDown={(ev) => {
          if (ev.key === "Escape" || (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey))) {
            ev.preventDefault();
            close();
          }
        }}
        aria-label="Section text"
        spellCheck
        className="block min-h-32 w-full resize-none overflow-hidden rounded-xl bg-white px-4 py-3 text-[15px] leading-[1.75] text-hv-ink outline-none ring-1 ring-hv-line focus:ring-hv-brand"
      />
      <p className="mt-2 text-xs leading-relaxed text-hv-sub">
        First line in CAPITALS is the heading · start lines with <b>1.</b>, <b>2.</b> for clauses and <b>(a)</b> for items · type over a{" "}
        <span className="rounded bg-hv-blue-soft px-1 text-hv-blue">[MISSING: …]</span> blank to fill it · <kbd>Esc</kbd> when done
      </p>
    </div>
  );

  return (
    <div>
      {/* Toolbar: jump to a section, next blank */}
      <div className="flex flex-wrap items-center gap-2 border-t border-hv-line px-2 py-3 sm:px-3">
        {sections.length > 0 && (
          <select
            aria-label="Jump to section"
            value=""
            onChange={(ev) => {
              close();
              document.querySelector(`[data-chunk="${ev.target.value}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
            }}
            className={`h-9 max-w-[15rem] cursor-pointer rounded-full bg-hv-chip px-4 text-sm font-medium text-hv-ink outline-none transition-colors hover:bg-hv-line ${focusRing}`}
          >
            <option value="" disabled>
              Jump to section…
            </option>
            {sections.map((s) => (
              <option key={s.i} value={s.i}>
                {s.label}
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
            <ArrowDown className="size-4" /> Next blank <span className="tabular-nums opacity-70">{blanks}</span>
          </button>
        )}
        <p className="ml-auto hidden text-sm text-hv-muted sm:block">Click any section to edit it.</p>
      </div>

      {/* The document */}
      <div className="rounded-2xl bg-hv-chip p-2 sm:p-6">
        <article className="@container mx-auto max-w-[52rem] rounded-[1.25rem] bg-white px-5 pb-10 pt-8 text-[15px] leading-[1.75] text-hv-body shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_40px_rgba(0,0,0,0.06)] [overflow-wrap:anywhere] sm:px-12 sm:py-14">
          {hasTitle ? null : <PaperPiece item={{ kind: "masthead" }} masthead={masthead} anchors={false} />}

          {display.length === 0 && (
            <button
              type="button"
              onClick={() => addAfter(-1)}
              className={`flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-hv-line py-16 text-hv-sub hover:border-hv-brand hover:text-hv-brand ${focusRing}`}
            >
              <Plus className="size-5" /> Write the first section
            </button>
          )}

          {display.map((chunk, i) => {
            const open_ = editing?.index === i;
            const r = rendered[i];
            return (
              <div key={i} data-chunk={i} className="group/sec relative scroll-mt-28">
                {open_ && editing ? (
                  <div className="py-3">{editor(editing)}</div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`Edit ${chunkLabel(chunk, r.title)}`}
                    onClick={(ev) => {
                      // Selecting text to copy shouldn't open the editor; blanks handle their own clicks.
                      if (window.getSelection()?.toString() || (ev.target as HTMLElement).closest("button")) return;
                      open(i);
                    }}
                    onKeyDown={(ev) => {
                      if (ev.target === ev.currentTarget && (ev.key === "Enter" || ev.key === " ")) {
                        ev.preventDefault();
                        open(i);
                      }
                    }}
                    className={`relative -mx-3 cursor-text rounded-xl px-3 transition-colors hover:bg-hv-chip/60 sm:-mx-5 sm:px-5 ${focusRing}`}
                  >
                    <span className="pointer-events-none absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-hv-card px-2.5 py-1 text-xs font-medium text-hv-sub opacity-0 shadow-sm ring-1 ring-hv-line transition-opacity group-hover/sec:opacity-100">
                      <Pencil className="size-3" /> Edit
                    </span>
                    <PaperProvider fieldLabel={fieldLabel} onBlank={(key) => open(i, key)}>
                      {r.title ? (
                        <PaperPiece item={{ kind: "masthead" }} masthead={masthead} anchors={false} />
                      ) : (
                        r.items.map((item, k) => <PaperPiece key={k} item={item} masthead={masthead} anchors={false} />)
                      )}
                    </PaperProvider>
                  </div>
                )}

                {/* Add a section after this one */}
                {!open_ && (
                  <div className="relative -my-2 flex h-4 items-center justify-center opacity-0 transition-opacity focus-within:opacity-100 group-hover/sec:opacity-100">
                    <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-hv-line-strong" />
                    <button
                      type="button"
                      onClick={() => addAfter(i)}
                      className={`relative inline-flex h-7 items-center gap-1 rounded-full bg-white px-3 text-xs font-medium text-hv-brand ring-1 ring-hv-line hover:bg-hv-brand-soft ${focusRing}`}
                    >
                      <Plus className="size-3.5" /> Add section
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </article>
      </div>
    </div>
  );
}
