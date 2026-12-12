// components/contract/DiffView.tsx
// GitHub-style line diff of two versions of a contract's text:
//   - red rows were removed, green rows were added, the exact words that changed are highlighted darker
//   - two line-number columns (old / new) and a +/- marker, so a change is visible without relying on colour
//   - long unchanged stretches fold into "Show N unchanged lines" rows (named after the section they're in)
//   - Previous / Next change buttons jump between changes; Unified or Split view on wide screens
"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ChevronDown, ChevronUp, Columns2, Rows3, UnfoldVertical, Check } from "lucide-react";
import { diffText, type DiffLine, type Segment } from "@/lib/contractVersions";
import { focusRing } from "./ui";

const CONTEXT = 3; // unchanged lines kept around each change

type Row =
  | { type: "ctx"; line: DiffLine }
  // Unified: one of del/add. Split: a removed line and the line that replaced it, side by side.
  | { type: "chg"; del?: DiffLine; add?: DiffLine };

type Item = { kind: "row"; row: Row; index: number; block: number | null } | { kind: "fold"; start: number; end: number; section?: string };

function useWide() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(min-width: 1024px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false
  );
}

/** Small GitHub-style bar: five squares split between added and removed. */
export function DiffStat({ additions, deletions, className = "" }: { additions: number; deletions: number; className?: string }) {
  const total = additions + deletions;
  const green = total ? Math.round((additions / total) * 5) : 0;
  const red = total ? Math.min(5 - green, Math.max(deletions ? 1 : 0, Math.round((deletions / total) * 5))) : 0;
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-medium tabular-nums ${className}`}>
      <span className="text-hv-green">+{additions}</span>
      <span className="text-hv-red">−{deletions}</span>
      <span className="flex gap-0.5" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className={`size-2 rounded-[2px] ${i < green ? "bg-hv-green" : i < green + red ? "bg-hv-red" : "bg-hv-line-strong"}`} />
        ))}
      </span>
      <span className="sr-only">
        {additions} lines added, {deletions} lines removed
      </span>
    </span>
  );
}

const headingOf = (text: string) => {
  const t = text.trim();
  // Markdown headings, or the CAPS headings template contracts use ("3. PAYMENT TERMS").
  if (/^#{1,6}\s+/.test(t)) return t.replace(/^#{1,6}\s+/, "").replace(/\*\*/g, "");
  if (t.length > 3 && t.length < 80 && t === t.toUpperCase() && /[A-Z]{3}/.test(t)) return t;
  return null;
};

/** Plain text with markdown hints: "## " dimmed and the heading bold, "**" dimmed. */
function Md({ text }: { text: string }) {
  const parts = text.split(/(\*\*|^#{1,6}\s+)/);
  return (
    <>
      {parts.map((p, i) => (/^(\*\*|#{1,6}\s+)$/.test(p) ? <span key={i} className="text-hv-muted">{p}</span> : p ? <span key={i}>{p}</span> : null))}
    </>
  );
}

function Text({ line, side }: { line?: DiffLine; side: "del" | "add" | "ctx" }) {
  if (!line) return null;
  if (!line.text) return <span className="select-none text-transparent">.</span>; // keep blank rows full height
  const heading = /^#{1,6}\s+/.test(line.text);
  if (!line.segments) return heading ? <span className="font-semibold text-hv-ink"><Md text={line.text} /></span> : <Md text={line.text} />;
  const mark = side === "del" ? "bg-[#ffc1bd] text-[#82071e] line-through decoration-[#82071e]/40" : "bg-[#9be9a8] text-[#0a3622]";
  return (
    <>
      {line.segments.map((s: Segment, i) =>
        s.changed ? (
          <mark key={i} className={`rounded-[3px] px-[1px] ${mark}`}>
            {s.text}
          </mark>
        ) : (
          <span key={i}>{s.text}</span>
        )
      )}
    </>
  );
}

const rowBg = { del: "bg-[#fff0ef]", add: "bg-[#ecfdf0]", ctx: "" };
const gutterBg = { del: "bg-[#ffdcd9] text-[#a1301f]", add: "bg-[#ccf5d6] text-[#1a7f37]", ctx: "text-hv-muted" };
const markerOf = { del: "−", add: "+", ctx: "" };

export default function DiffView({
  oldText,
  newText,
  oldLabel,
  newLabel,
  emptyMessage = "No differences: the text is the same.",
  className = "",
}: {
  oldText: string;
  newText: string;
  oldLabel: string;
  newLabel: string;
  emptyMessage?: string;
  className?: string;
}) {
  const wide = useWide();
  const [splitPref, setSplitPref] = useState(false);
  const split = wide && splitPref;
  const diff = useMemo(() => diffText(oldText, newText), [oldText, newText]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [allOpen, setAllOpen] = useState(false);
  const [current, setCurrent] = useState(0);
  const blockRefs = useRef<(HTMLElement | null)[]>([]);

  // New texts: fold again and start at the first change (reset during render, React's pattern for this).
  const [shown, setShown] = useState({ oldText, newText });
  if (shown.oldText !== oldText || shown.newText !== newText) {
    setShown({ oldText, newText });
    setExpanded(new Set());
    setAllOpen(false);
    setCurrent(0);
  }

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const L = diff.lines;
    for (let i = 0; i < L.length; ) {
      if (L[i].kind === "context") {
        out.push({ type: "ctx", line: L[i++] });
        continue;
      }
      const dels: DiffLine[] = [];
      const adds: DiffLine[] = [];
      while (i < L.length && L[i].kind !== "context") (L[i].kind === "del" ? dels : adds).push(L[i++]);
      if (split) {
        for (let p = 0; p < Math.max(dels.length, adds.length); p++) out.push({ type: "chg", del: dels[p], add: adds[p] });
      } else {
        dels.forEach((d) => out.push({ type: "chg", del: d }));
        adds.forEach((a) => out.push({ type: "chg", add: a }));
      }
    }
    return out;
  }, [diff, split]);

  const { items, blockCount } = useMemo(() => {
    const isChg = rows.map((r) => r.type === "chg");
    const near = rows.map(() => false);
    isChg.forEach((c, i) => {
      if (!c) return;
      for (let j = Math.max(0, i - CONTEXT); j <= Math.min(rows.length - 1, i + CONTEXT); j++) near[j] = true;
    });
    const items: Item[] = [];
    let block = -1;
    let section: string | undefined;
    for (let i = 0; i < rows.length; ) {
      const r = rows[i];
      if (near[i] || allOpen || expanded.has(i)) {
        if (r.type === "chg" && (i === 0 || rows[i - 1].type !== "chg")) block++;
        const h = r.type === "ctx" ? headingOf(r.line.text) : null;
        if (h) section = h;
        items.push({ kind: "row", row: r, index: i, block: r.type === "chg" ? block : null });
        i++;
        continue;
      }
      // A run of unchanged lines far from any change: fold it.
      let j = i;
      let lastHeading = section;
      while (j < rows.length && !near[j]) {
        const h = rows[j].type === "ctx" ? headingOf((rows[j] as { line: DiffLine }).line.text) : null;
        if (h) lastHeading = h;
        j++;
      }
      if (j - i <= 1) {
        // Folding one line saves nothing; show it.
        items.push({ kind: "row", row: r, index: i, block: null });
        i++;
        continue;
      }
      items.push({ kind: "fold", start: i, end: j, section: lastHeading });
      section = lastHeading;
      i = j;
    }
    return { items, blockCount: block + 1 };
  }, [rows, expanded, allOpen]);

  const go = (to: number) => {
    const n = (to + blockCount) % blockCount;
    setCurrent(n);
    blockRefs.current[n]?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const expand = (start: number, end: number) =>
    setExpanded((s) => {
      const next = new Set(s);
      for (let k = start; k < end; k++) next.add(k);
      return next;
    });

  const segBtn = (on: boolean) =>
    `inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${focusRing} ${
      on ? "bg-hv-card text-hv-ink shadow-sm" : "text-hv-sub hover:text-hv-ink"
    }`;
  const iconBtn = `grid size-8 place-items-center rounded-full text-hv-sub transition-colors hover:bg-hv-chip hover:text-hv-ink disabled:opacity-40 ${focusRing}`;

  if (diff.same)
    return (
      <div className={`flex flex-col items-center rounded-2xl bg-hv-chip px-4 py-10 text-center sm:px-6 sm:py-12 ${className}`}>
        <Check className="size-6 text-hv-green" />
        <p className="mt-2 text-[15px] font-medium text-hv-ink">No text changes</p>
        <p className="mt-1 max-w-sm text-sm text-hv-sub">{emptyMessage}</p>
      </div>
    );

  const seen = new Set<number>();
  const num = "w-10 shrink-0 select-none px-1.5 text-right text-xs leading-[1.7rem] tabular-nums";
  const textCls = "min-w-0 flex-1 whitespace-pre-wrap break-words py-[3px] pr-3 text-[13.5px] leading-[1.35rem] text-hv-body";

  return (
    <div className={`overflow-hidden rounded-2xl ring-1 ring-hv-line ${className}`}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-hv-line bg-[#fafafa] px-3 py-2 sm:px-4">
        <DiffStat additions={diff.additions} deletions={diff.deletions} />
        <span className="text-xs text-hv-sub">
          {blockCount} {blockCount === 1 ? "change" : "changes"}
        </span>
        <div className="ml-auto flex items-center gap-1">
          {blockCount > 1 && (
            <>
              <span className="mr-1 text-xs tabular-nums text-hv-sub">
                {current + 1} / {blockCount}
              </span>
              <button type="button" className={iconBtn} onClick={() => go(current - 1)} aria-label="Previous change" title="Previous change">
                <ChevronUp className="size-4" />
              </button>
              <button type="button" className={iconBtn} onClick={() => go(current + 1)} aria-label="Next change" title="Next change">
                <ChevronDown className="size-4" />
              </button>
            </>
          )}
          <button
            type="button"
            className={iconBtn}
            onClick={() => setAllOpen((v) => !v)}
            aria-pressed={allOpen}
            aria-label={allOpen ? "Hide unchanged lines" : "Show the whole document"}
            title={allOpen ? "Hide unchanged lines" : "Show the whole document"}
          >
            <UnfoldVertical className="size-4" />
          </button>
          {wide && (
            <div role="group" aria-label="Layout" className="ml-1 flex rounded-full bg-hv-chip p-0.5">
              <button type="button" aria-pressed={!split} onClick={() => setSplitPref(false)} className={segBtn(!split)}>
                <Rows3 className="size-3.5" /> Unified
              </button>
              <button type="button" aria-pressed={split} onClick={() => setSplitPref(true)} className={segBtn(split)}>
                <Columns2 className="size-3.5" /> Split
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Column titles */}
      {split ? (
        <div className="grid grid-cols-2 border-b border-hv-line bg-white text-xs font-medium text-hv-sub">
          <div className="flex items-center gap-1.5 px-3 py-2">
            <span className="size-2 rounded-full bg-hv-red" /> {oldLabel}
          </div>
          <div className="flex items-center gap-1.5 border-l border-hv-line px-3 py-2">
            <span className="size-2 rounded-full bg-hv-green" /> {newLabel}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-hv-line bg-white px-3 py-2 text-xs text-hv-sub sm:px-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="grid size-4 place-items-center rounded bg-[#ffdcd9] font-semibold text-[#a1301f]">−</span> Removed from {oldLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="grid size-4 place-items-center rounded bg-[#ccf5d6] font-semibold text-[#1a7f37]">+</span> Added in {newLabel}
          </span>
        </div>
      )}

      {/* Lines */}
      <div className="bg-white font-[inherit]">
        {items.map((it, k) => {
          if (it.kind === "fold") {
            const n = it.end - it.start;
            return (
              <button
                key={`f${it.start}`}
                type="button"
                onClick={() => expand(it.start, it.end)}
                className={`flex w-full items-center gap-2 border-y border-hv-line bg-[#f3f6fb] px-3 py-1.5 text-left text-xs font-medium text-hv-brand transition-colors hover:bg-hv-brand-soft ${focusRing}`}
              >
                <UnfoldVertical className="size-3.5 shrink-0" />
                Show {n} unchanged {n === 1 ? "line" : "lines"}
                {it.section && <span className="min-w-0 break-words font-normal text-hv-sub">· {it.section}</span>}
              </button>
            );
          }

          const r = it.row;
          const firstOfBlock = it.block !== null && !seen.has(it.block);
          if (it.block !== null) seen.add(it.block);
          const ref = firstOfBlock ? (el: HTMLDivElement | null) => void (blockRefs.current[it.block!] = el) : undefined;
          const active = it.block !== null && it.block === current && blockCount > 1;

          if (split) {
            const left = r.type === "ctx" ? r.line : r.del;
            const right = r.type === "ctx" ? r.line : r.add;
            const ls = r.type === "ctx" ? "ctx" : left ? "del" : "ctx";
            const rs = r.type === "ctx" ? "ctx" : right ? "add" : "ctx";
            return (
              <div key={k} ref={ref} className={`grid scroll-mt-24 grid-cols-2 ${active ? "shadow-[inset_3px_0_0_var(--hv-brand)]" : ""}`}>
                <div className={`flex ${left ? rowBg[ls] : "bg-[#f6f8fa]"}`}>
                  <span className={`${num} ${left ? gutterBg[ls] : ""}`}>{left?.oldNo ?? ""}</span>
                  <span className={`w-5 shrink-0 select-none text-center text-xs leading-[1.7rem] ${ls === "del" ? "text-[#a1301f]" : ""}`}>{left && markerOf[ls]}</span>
                  <span className={textCls}>
                    <Text line={left} side={ls} />
                  </span>
                </div>
                <div className={`flex border-l border-hv-line ${right ? rowBg[rs] : "bg-[#f6f8fa]"}`}>
                  <span className={`${num} ${right ? gutterBg[rs] : ""}`}>{right?.newNo ?? ""}</span>
                  <span className={`w-5 shrink-0 select-none text-center text-xs leading-[1.7rem] ${rs === "add" ? "text-[#1a7f37]" : ""}`}>{right && markerOf[rs]}</span>
                  <span className={textCls}>
                    <Text line={right} side={rs} />
                  </span>
                </div>
              </div>
            );
          }

          const line = r.type === "ctx" ? r.line : (r.del ?? r.add)!;
          const side = r.type === "ctx" ? "ctx" : r.del ? "del" : "add";
          return (
            <div key={k} ref={ref} className={`flex scroll-mt-24 ${rowBg[side]} ${active ? "shadow-[inset_3px_0_0_var(--hv-brand)]" : ""}`}>
              <span className={`${num} ${gutterBg[side]}`}>{line.oldNo ?? ""}</span>
              <span className={`${num} ${gutterBg[side]}`}>{line.newNo ?? ""}</span>
              <span className={`w-6 shrink-0 select-none text-center text-sm font-semibold leading-[1.7rem] ${side === "del" ? "text-[#a1301f]" : "text-[#1a7f37]"}`}>
                {markerOf[side]}
              </span>
              <span className={textCls}>
                <Text line={line} side={side} />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
