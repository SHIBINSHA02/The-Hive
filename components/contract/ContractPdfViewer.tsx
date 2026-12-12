"use client";

// components/contract/ContractPdfViewer.tsx
// The contract as real A4 pages in a PDF-style viewer: dark canvas, page thumbnails, page navigation,
// zoom (fit / − / +) and a download that captures exactly these pages into a PDF.
//
// Pagination: every piece of the document (title, heading, clause, table, signatures) is rendered once
// off-screen at page width and measured, then pieces are dealt onto pages in order. A heading never ends
// a page on its own; it moves to the next page with the clause that follows it.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Loader2, Maximize2, Minus, PanelLeft, Plus } from "lucide-react";
import { HighlightWrap, PaperPiece, PaperProvider, flattenContract, type CoverInfo, type PaperItem } from "./ContractPaper";
import type { ParsedContract, Signatory } from "./parseContract";
import { focusRing } from "./ui";

// A4 at 96 dpi.
const PAGE_W = 794;
const PAGE_H = 1123;
const PAD_X = 76;
const PAD_TOP = 104; // running header lives in the top 104px
const PAD_BOTTOM = 92; // footer in the bottom 92px
const CONTENT_W = PAGE_W - PAD_X * 2;
const CONTENT_H = PAGE_H - PAD_TOP - PAD_BOTTOM;
const GAP = 24; // between pages on the canvas
const THUMB = 0.17;
const STRIP_H = 52; // per-page initials strip, taken from the bottom of the content area
const SIGN_H = 250; // final-page sign-off block

/** What the downloaded PDF adds (chosen in the download dialog). The on-screen pages are never changed. */
export type PdfExportOptions = {
  /** Initials boxes for both parties at the foot of every page. */
  signEveryPage: boolean;
  /** A sign-off block for both parties at the bottom of the final page (replaces the document's own signature section). */
  signFinalPage: boolean;
  /** Small "Created using The Hive" line in every page footer. */
  brandLabel: boolean;
};
export const DEFAULT_EXPORT_OPTIONS: PdfExportOptions = { signEveryPage: false, signFinalPage: true, brandLabel: true };

// Page typography (fixed, so the pages look the same on every screen and in the PDF).
const pageText = "@container [overflow-wrap:anywhere] text-[12.5px] leading-[1.7] text-hv-body";

type Props = {
  doc: ParsedContract;
  fieldLabel: (key: string) => string;
  title: string;
  kicker?: string;
  logo?: string;
  refId?: string;
  /** Left side of every page footer, e.g. "Acme Ltd · Jo Dev". */
  footer?: string;
  fileName: string;
  /** Set to true to make the PDF; the viewer calls onExportEnd when it's done (or failed). */
  exporting?: boolean;
  onExportEnd?: (ok: boolean) => void;
  /** Total pages, once laid out. */
  onPageCount?: (n: number) => void;
  /** Section id to open at and tint (e.g. from the Clauses tab). A new value jumps again. */
  focusSection?: string | null;
  /** Extras for the downloaded PDF. */
  exportOptions?: PdfExportOptions;
  className?: string;
};

/**
 * Deals pieces onto pages of `room` px. `skip` leaves pieces out (e.g. the signature section when the PDF
 * gets its own sign-off block). Returns the pages and how full the last one is.
 */
function paginate(items: PaperItem[], heights: number[], room = CONTENT_H, skip?: (item: PaperItem) => boolean) {
  const pages: number[][] = [[]];
  let used = 0;
  const kept = items.map((item, i) => ({ item, i })).filter(({ item }) => !skip?.(item));
  kept.forEach(({ item, i }, k) => {
    const h = heights[i] ?? 0;
    // Keep a heading together with what follows it.
    const next = kept[k + 1];
    const need = item.kind === "heading" ? h + Math.min(next ? heights[next.i] ?? 0 : 0, room / 3) : h;
    if (used > 0 && used + need > room) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1].push(i);
    used += h;
  });
  return { pages, lastUsed: used };
}

/** Copies every colour html2canvas can't read (oklch, oklab, color-mix, ...) as plain rgb, on the clone. */
function flattenColours(root: HTMLElement) {
  const win = root.ownerDocument.defaultView!;
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const cache = new Map<string, string>();
  const toRgb = (v: string) => {
    if (!cache.has(v)) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      cache.set(v, `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`);
    }
    return cache.get(v)!;
  };
  const modern = /okl|color\(|color-mix|lab\(|lch\(/;
  const props = ["color", "backgroundColor", "borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor", "outlineColor", "textDecorationColor"] as const;
  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]) {
    const cs = win.getComputedStyle(el);
    for (const p of props) {
      const v = cs[p];
      if (v && modern.test(v)) el.style[p] = toRgb(v);
    }
    // Rings and hairlines are box-shadows: convert their colours instead of dropping them.
    if (modern.test(cs.boxShadow)) {
      const fixed = cs.boxShadow.replace(/(?:oklch|oklab|lab|lch|color)\([^()]*\)/g, (c) => toRgb(c));
      el.style.boxShadow = modern.test(fixed) ? "none" : fixed;
    }
    if (modern.test(cs.backgroundImage)) el.style.backgroundImage = "none";
    // html2canvas draws text a few pixels lower than the browser, so one-line text in a clipped box
    // (truncate) loses its descenders: let it overflow instead.
    if (cs.whiteSpace === "nowrap" && cs.overflow !== "visible") {
      el.style.overflow = "visible";
      el.style.textOverflow = "clip";
    }
    // It also mis-spaces tabular digits ("1 0", "2026-12 -10").
    if (cs.fontVariantNumeric !== "normal") el.style.fontVariantNumeric = "normal";
  }
}

export function ContractPdfViewer({
  doc,
  fieldLabel,
  title,
  kicker,
  logo,
  refId,
  footer,
  fileName,
  exporting = false,
  onExportEnd,
  onPageCount,
  focusSection,
  exportOptions = DEFAULT_EXPORT_OPTIONS,
  className = "",
}: Props) {
  const items = useMemo(() => flattenContract(doc), [doc]);
  const signatories: Signatory[] = useMemo(() => doc.sections.flatMap((sec) => sec.signatories ?? []), [doc]);
  // Page one opens with who the agreement is between and its key facts, not straight into clause text.
  const cover: CoverInfo = useMemo(() => {
    const roles: Record<string, string> = { "Party A": "Client", "Party B": "Contractor" };
    const effective = signatories.map((s) => lineValue(s, /^date$/i)).find(Boolean);
    return {
      parties: signatories.map((s) => ({ label: s.party, role: roles[s.party], name: clean(s.name) })),
      facts: [
        ...(effective ? [{ label: "Effective date", value: fmtDate(effective) }] : []),
        ...(refId ? [{ label: "Reference", value: refId }] : []),
      ],
    };
  }, [signatories, refId]);
  const masthead = useMemo(() => ({ title: doc.title, kicker, logo, meta: undefined, cover }), [doc.title, kicker, logo, cover]);

  const measureRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  const [heights, setHeights] = useState<number[] | null>(null);
  const pages = useMemo(() => (heights ? paginate(items, heights).pages : []), [items, heights]);
  const [fit, setFit] = useState(0.8);
  const [zoom, setZoom] = useState<number | null>(null); // null = fit to width
  const [current, setCurrent] = useState(0);
  const [thumbs, setThumbs] = useState(true);

  const callbacks = useRef({ onExportEnd, onPageCount });
  useEffect(() => {
    callbacks.current = { onExportEnd, onPageCount };
  }, [onExportEnd, onPageCount]);
  useEffect(() => {
    if (pages.length) callbacks.current.onPageCount?.(pages.length);
  }, [pages.length]);

  const scale = zoom ?? fit;
  const stride = PAGE_H * scale + GAP;

  // Measure every piece at page width, then lay out pages. Runs again when the text or fonts change.
  useLayoutEffect(() => {
    const run = () => {
      const el = measureRef.current;
      if (!el) return;
      setHeights(Array.from(el.children).map((c) => (c as HTMLElement).getBoundingClientRect().height));
    };
    run();
    let alive = true;
    document.fonts?.ready.then(() => alive && run());
    return () => {
      alive = false;
    };
  }, [items]);

  // Fit-to-width follows the canvas size.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const cs = getComputedStyle(el);
      const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      setFit(Math.min(1.2, Math.max(0.3, room / PAGE_W)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onScroll = () => {
    const el = canvasRef.current;
    if (!el) return;
    setCurrent(Math.min(pages.length - 1, Math.max(0, Math.floor((el.scrollTop + el.clientHeight / 3) / stride))));
  };

  const goTo = useCallback(
    (i: number) => {
      const n = Math.min(pages.length - 1, Math.max(0, i));
      canvasRef.current?.scrollTo({ top: n * stride, behavior: "smooth" });
      setCurrent(n);
    },
    [pages.length, stride]
  );

  const setZoomKeepPage = (z: number | null) => {
    const page = current;
    setZoom(z);
    requestAnimationFrame(() => canvasRef.current?.scrollTo({ top: page * (PAGE_H * (z ?? fit) + GAP) }));
  };
  const steps = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
  // Jump to the page where the focused section starts, once the pages are laid out, and tint it a while.
  const [tinted, setTinted] = useState<string | null>(null);
  useEffect(() => {
    if (!focusSection || !pages.length) return;
    const first = items.findIndex((it) => it.section === focusSection);
    if (first < 0) return;
    const page = pages.findIndex((p) => p.includes(first));
    if (page < 0) return;
    // Wait a frame so fit-to-width has settled before scrolling.
    const raf = requestAnimationFrame(() => {
      const el = canvasRef.current;
      if (!el) return;
      // Inside the page, scroll so the section's first piece sits near the top.
      const piece = el.querySelector<HTMLElement>(`[data-piece="${first}"]`);
      const top = piece ? piece.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 24 : page * stride;
      el.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      setCurrent(page);
      setTinted(focusSection);
    });
    const t = setTimeout(() => setTinted(null), 3000);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSection, pages]);

  const zoomIn = () => setZoomKeepPage(steps.find((s) => s > scale + 0.01) ?? 2);
  const zoomOut = () => setZoomKeepPage([...steps].reverse().find((s) => s < scale - 0.01) ?? 0.5);

  // ---------- download: capture the off-screen copy of the pages, one image per PDF page ----------
  useEffect(() => {
    if (!exporting) return;
    let cancelled = false;
    (async () => {
      try {
        await document.fonts?.ready;
        const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
        const nodes = Array.from(exportRef.current?.children ?? []) as HTMLElement[];
        const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
        const w = pdf.internal.pageSize.getWidth();
        const h = pdf.internal.pageSize.getHeight();
        for (let i = 0; i < nodes.length; i++) {
          const canvas = await html2canvas(nodes[i], {
            scale: 2,
            backgroundColor: "#ffffff",
            useCORS: true,
            logging: false,
            onclone: (_doc, el) => flattenColours(el),
          });
          if (i > 0) pdf.addPage();
          pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, w, h);
        }
        if (!cancelled) {
          pdf.save(fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`);
          callbacks.current.onExportEnd?.(true);
        }
      } catch (err) {
        console.error("PDF export failed", err);
        if (!cancelled) callbacks.current.onExportEnd?.(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [exporting, fileName]);

  const total = pages.length;

  // ---------- the downloaded PDF's own layout (initials strip and sign-off block need room) ----------
  const exportLayout = useMemo(() => {
    if (!heights) return { pages: [] as number[][], signTop: 0 };
    const { signEveryPage, signFinalPage } = exportOptions;
    const room = CONTENT_H - (signEveryPage ? STRIP_H : 0);
    const skip = signFinalPage ? (item: PaperItem) => item.kind === "signatures" : undefined;
    const { pages: out, lastUsed } = paginate(items, heights, room, skip);
    // The sign-off block follows straight after the last text on the final page (which gets no initials
    // strip, since it's signed in full); if it doesn't fit there it starts the next page.
    let signTop = lastUsed + 20;
    if (signFinalPage && signTop + SIGN_H > CONTENT_H) {
      out.push([]);
      signTop = 0;
    }
    return { pages: out, signTop };
  }, [items, heights, exportOptions]);
  const exportPages = exportLayout.pages;

  const renderExportPage = (indices: number[], n: number) => {
    const last = n === exportPages.length - 1;
    return (
      <Page
        n={n}
        total={exportPages.length}
        title={title}
        refId={refId}
        footer={footer}
        brand={exportOptions.brandLabel}
        strip={exportOptions.signEveryPage && !(last && exportOptions.signFinalPage) ? signatories : undefined}
        signOff={last && exportOptions.signFinalPage ? signatories : undefined}
        signOffTop={exportLayout.signTop}
      >
        {indices.map((i) => (
          <PaperPiece key={i} item={items[i]} masthead={masthead} anchors={false} />
        ))}
      </Page>
    );
  };

  const renderPage = (indices: number[], n: number) => (
    <Page n={n} total={total} title={title} refId={refId} footer={footer}>
      {indices.map((i) => (
        <PaperPiece key={i} item={items[i]} masthead={masthead} anchors={false} />
      ))}
    </Page>
  );
  // Canvas pages (not the export copy): pieces carry a marker for jumping and can be tinted.
  const renderCanvasPage = (indices: number[], n: number) => (
    <Page n={n} total={total} title={title} refId={refId} footer={footer}>
      {indices.map((i) => (
        <div key={i} data-piece={i}>
          <HighlightWrap on={!!tinted && items[i].section === tinted}>
            <PaperPiece item={items[i]} masthead={masthead} anchors={false} />
          </HighlightWrap>
        </div>
      ))}
    </Page>
  );

  const tool = `grid size-9 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent ${focusRing}`;

  return (
    <PaperProvider fieldLabel={fieldLabel}>
      <div className={`flex min-h-0 flex-col overflow-hidden rounded-[1.75rem] bg-[#2a2a2e] text-white ${className}`}>
        {/* ---------- toolbar ---------- */}
        <div className="flex items-center gap-1 border-b border-white/10 px-2 py-2 sm:gap-2 sm:px-3 sm:py-2.5">
          <button
            type="button"
            onClick={() => setThumbs((t) => !t)}
            aria-pressed={thumbs}
            aria-label="Page thumbnails"
            className={`${tool} hidden lg:grid ${thumbs ? "bg-white/10 text-white" : ""}`}
          >
            <PanelLeft className="size-4" />
          </button>

          <div className="flex items-center gap-0.5 sm:ml-auto sm:gap-1">
            <button type="button" onClick={() => goTo(current - 1)} disabled={current <= 0} aria-label="Previous page" className={tool}>
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-[3.5rem] text-center text-sm tabular-nums text-white/90" aria-live="polite">
              {total ? current + 1 : 0} / {total}
            </span>
            <button type="button" onClick={() => goTo(current + 1)} disabled={current >= total - 1} aria-label="Next page" className={tool}>
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="ml-auto flex items-center gap-0.5 border-l border-white/10 pl-1.5 sm:gap-1 sm:pl-2">
            <button type="button" onClick={zoomOut} aria-label="Zoom out" className={tool}>
              <Minus className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoomKeepPage(zoom === null ? 1 : null)}
              className={`h-9 min-w-[3.25rem] rounded-full px-1.5 text-sm tabular-nums text-white/90 hover:bg-white/10 ${focusRing}`}
              title={zoom === null ? "Actual size" : "Fit to width"}
            >
              {Math.round(scale * 100)}%
            </button>
            <button type="button" onClick={zoomIn} aria-label="Zoom in" className={tool}>
              <Plus className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoomKeepPage(null)}
              aria-label="Fit to width"
              aria-pressed={zoom === null}
              className={`${tool} hidden sm:grid ${zoom === null ? "bg-white/10 text-white" : ""}`}
            >
              <Maximize2 className="size-4" />
            </button>
          </div>

        </div>

        <div className="flex min-h-0 flex-1">
          {/* ---------- thumbnails ---------- */}
          {thumbs && (
            <nav aria-label="Pages" className="hidden w-44 shrink-0 overflow-y-auto border-r border-white/10 p-4 [scrollbar-width:thin] lg:block">
              <ol className="space-y-4">
                {pages.map((indices, n) => (
                  <li key={n}>
                    <button type="button" onClick={() => goTo(n)} className={`group block w-full rounded-md ${focusRing}`} aria-label={`Page ${n + 1}`}>
                      <span
                        className={`relative mx-auto block overflow-hidden rounded-[3px] bg-white ring-offset-2 ring-offset-[#2a2a2e] transition ${
                          n === current ? "ring-2 ring-hv-sky" : "opacity-80 group-hover:opacity-100"
                        }`}
                        style={{ width: PAGE_W * THUMB, height: PAGE_H * THUMB }}
                      >
                        <span className="pointer-events-none absolute left-0 top-0 block origin-top-left" style={{ transform: `scale(${THUMB})` }} aria-hidden="true" inert>
                          {renderPage(indices, n)}
                        </span>
                      </span>
                      <span className={`mt-1.5 block text-center text-xs tabular-nums ${n === current ? "text-white" : "text-white/50"}`}>{n + 1}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {/* ---------- pages ---------- */}
          <div ref={canvasRef} onScroll={onScroll} className="min-h-0 min-w-0 flex-1 overflow-auto px-2 py-3 sm:px-6 sm:py-6 [scrollbar-color:rgba(255,255,255,0.25)_transparent]">
            {total === 0 ? (
              <div className="grid h-full place-items-center text-sm text-white/60">
                <Loader2 className="size-5 animate-spin" />
              </div>
            ) : (
              <div className="mx-auto flex w-max flex-col items-center" style={{ gap: GAP }}>
                {pages.map((indices, n) => (
                  <div
                    key={n}
                    className="relative shrink-0 shadow-[0_2px_6px_rgba(0,0,0,0.35),0_12px_32px_rgba(0,0,0,0.3)]"
                    style={{ width: PAGE_W * scale, height: PAGE_H * scale }}
                  >
                    <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${scale})` }}>
                      {renderCanvasPage(indices, n)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Off-screen: every piece at page width, for measuring. */}
        <div aria-hidden="true" className="pointer-events-none fixed top-0" style={{ left: -10000 }} inert>
          <div ref={measureRef} className={pageText} style={{ width: CONTENT_W }}>
            {items.map((item, i) => (
              <div key={i} className="flow-root">
                <PaperPiece item={item} masthead={masthead} anchors={false} />
              </div>
            ))}
          </div>
        </div>

        {/* Off-screen: pages at full size while a PDF is being made. */}
        {exporting && (
          <div aria-hidden="true" className="pointer-events-none fixed top-0" style={{ left: -10000 }} inert>
            <div ref={exportRef}>
              {exportPages.map((indices, n) => (
                <div key={n}>{renderExportPage(indices, n)}</div>
              ))}
            </div>
          </div>
        )}
      </div>
    </PaperProvider>
  );
}

/** The two parties for signing: the document's signatories, or plain Party A / Party B. */
function signers(list?: Signatory[]): Signatory[] {
  return list && list.length ? list : [{ party: "Party A", name: "", lines: [] }, { party: "Party B", name: "", lines: [] }];
}
/** "2026-12-10" -> "10 Dec 2026"; anything else as written. */
function fmtDate(s: string) {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s;
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
const clean = (s: string) => (/\[MISSING:/.test(s) ? "" : s.replace(/[\u0001\u0002]/g, ""));
const lineValue = (s: Signatory, re: RegExp) => clean(s.lines.find((l) => re.test(l.label))?.value ?? "");

/** Initials boxes for each party, at the foot of a page's content area. */
function InitialsStrip({ signatories }: { signatories: Signatory[] }) {
  return (
    <div className="absolute flex items-end gap-6 text-[9.5px] text-hv-muted" style={{ bottom: 78, left: PAD_X, right: PAD_X, height: STRIP_H - 10 }}>
      <span className="pb-1 font-medium uppercase tracking-[0.14em]">Initials</span>
      {signers(signatories).map((s, i) => (
        <span key={i} className="flex min-w-0 flex-1 items-end gap-2">
          <span className="shrink-0 pb-1">
            {s.party}
            {clean(s.name) && <span className="text-hv-sub"> · {clean(s.name)}</span>}
          </span>
          <span className="h-7 min-w-16 flex-1 rounded-[3px] border border-dashed border-hv-line-strong" />
        </span>
      ))}
    </div>
  );
}

/** Signature, name, title and date lines for each party, at the bottom of the final page. */
function SignOffBlock({ signatories, top }: { signatories: Signatory[]; top: number }) {
  return (
    <div className="absolute" style={{ top: PAD_TOP + top, left: PAD_X, right: PAD_X }}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-hv-muted">Signed by the parties</p>
      <div className="mt-3 grid grid-cols-2 gap-5">
        {signers(signatories).map((s, i) => {
          const signed = lineValue(s, /^signature$/i).match(/^DIGITALLY SIGNED\b.*?\bon\s+(.+)$/i)?.[1];
          const row = (label: string, value: string) => (
            <div className="flex items-end gap-2">
              <span className="w-14 shrink-0 text-hv-muted">{label}</span>
              <span className="min-h-[1.6em] min-w-0 flex-1 break-words border-b border-hv-line-strong pb-1 leading-[1.5] text-hv-ink">{value}</span>
            </div>
          );
          return (
            <div key={i} className="rounded-md p-3.5 text-[10.5px] ring-1 ring-hv-line">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-hv-muted">{s.party}</p>
              <p className="mt-0.5 break-words text-[12px] font-medium leading-[1.5] text-hv-ink">{clean(s.name) || "\u00a0"}</p>
              <div className="mt-2 space-y-2.5">
                {signed ? (
                  <div className="rounded bg-hv-green-soft px-2 py-1.5 font-medium text-hv-green">Signed digitally · {signed}</div>
                ) : (
                  <div className="flex items-end gap-2">
                    <span className="w-14 shrink-0 text-hv-muted">Signature</span>
                    <span className="h-9 flex-1 border-b border-hv-ink/60" />
                  </div>
                )}
                {row("Name", lineValue(s, /signatory/i))}
                {row("Title", lineValue(s, /^title$/i))}
                {row("Date", "")}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** One A4 sheet: running header, the pieces, footer with page number. Export-only extras: brand label,
 *  initials strip and the final sign-off block. */
function Page({
  n,
  total,
  title,
  refId,
  footer,
  brand,
  strip,
  signOff,
  signOffTop = 0,
  children,
}: {
  n: number;
  total: number;
  title: string;
  refId?: string;
  footer?: string;
  brand?: boolean;
  strip?: Signatory[];
  signOff?: Signatory[];
  signOffTop?: number;
  children: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden bg-white" style={{ width: PAGE_W, height: PAGE_H }}>
      <div className="absolute inset-x-0 top-0 flex items-end justify-between gap-6 text-[10px] text-hv-muted" style={{ height: 56, padding: `0 ${PAD_X}px` }}>
        <span className="truncate">{n === 0 ? "" : title}</span>
        {refId && <span className="shrink-0 tabular-nums">Ref {refId}</span>}
      </div>
      {n > 0 && <div className="absolute h-px bg-hv-line" style={{ top: 68, left: PAD_X, right: PAD_X }} />}

      <div className={`absolute flow-root ${pageText}`} style={{ top: PAD_TOP, left: PAD_X, width: CONTENT_W, height: CONTENT_H }}>
        {children}
      </div>

      {strip && <InitialsStrip signatories={strip} />}
      {signOff && <SignOffBlock signatories={signOff} top={signOffTop} />}

      <div className="absolute h-px bg-hv-line" style={{ bottom: 64, left: PAD_X, right: PAD_X }} />
      <div className="absolute inset-x-0 flex items-center justify-between gap-6 text-[10px] text-hv-muted" style={{ bottom: 34, padding: `0 ${PAD_X}px` }}>
        <span className="truncate">{footer}</span>
        <span className="shrink-0 tabular-nums">
          Page {n + 1} of {total}
        </span>
      </div>
      {brand && (
        <p className="absolute inset-x-0 text-center text-[8.5px] tracking-[0.04em] text-hv-muted/80" style={{ bottom: 14 }}>
          Created using <span className="font-semibold text-hv-sub">The Hive</span>
        </p>
      )}
    </div>
  );
}
