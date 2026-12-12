// app/(protected)/dashboard/other/page.tsx
// AI contract analyzer: upload a PDF/TXT, pick whose side you're on, get a summary, risks,
// important clauses and highlights. Text is extracted by a server action, then analysed by
// /api/ai/analyze-stream, which streams model output per section between CHUNK_START/CHUNK_END lines.
// Same soft-tile look as the other dashboard pages (.hive-site colours, landing fonts).
"use client";

import { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertTriangle, FileText, Loader2, RotateCcw, ScrollText, Sparkles, Upload, X } from "lucide-react";
import { processContractFile } from "@/lib/contractExtraction";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";

type Role = "Client" | "Contractor";
type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type Analysis = {
  executive_summary?: Json;
  important_clauses?: Json;
  key_highlights?: Json;
  uncertainties_and_risks?: Json;
};
type Phase = "idle" | "running" | "done" | "error";

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ["application/pdf", "text/plain"];

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-brand";
const btnBrand = `inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-brand px-6 text-[0.9375rem] font-medium tracking-[-0.01em] text-white transition-colors hover:bg-hv-brand-deep disabled:cursor-not-allowed disabled:bg-hv-line disabled:text-hv-muted ${focusRing}`;
const btnLine = `inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-card px-6 text-[0.9375rem] font-medium tracking-[-0.01em] text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--hv-ink)] ${focusRing}`;
const markdown =
  "[&_a]:text-hv-brand [&_a]:underline [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p:not(:first-child)]:mt-2 [&_strong]:font-medium [&_strong]:text-hv-ink [&_ul]:list-disc [&_ul]:pl-5";

const ROLES: { key: Role; title: string; text: string }[] = [
  { key: "Client", title: "I'm the client", text: "You pay for the work. Focus on cost, flexibility, exit terms and IP." },
  { key: "Contractor", title: "I'm the contractor", text: "You do the work. Focus on liability, payment certainty and obligations." },
];

/* ------------------------- Model output → JSON helpers ------------------------ */

/** Pull the JSON object out of a model reply, closing it if the stream was cut short. */
function extractJson(text: string): Analysis | null {
  const start = text.indexOf("{");
  if (start === -1) return null;
  const end = text.lastIndexOf("}");
  let body = end > start ? text.slice(start, end + 1) : text.slice(start);
  const missing = (body.match(/\{/g) || []).length - (body.match(/\}/g) || []).length;
  if (missing > 0) body = body.trim().replace(/,$/, "") + "}".repeat(missing);
  const clean = (s: string) => s.replace(/,\s*([\]}])/g, "$1").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]+/g, "");
  try {
    return JSON.parse(clean(body));
  } catch {
    return null;
  }
}

/** Combine the analysis of several sections: arrays are concatenated, text is appended. */
function merge(into: Analysis, next: Analysis): Analysis {
  const out: Record<string, Json> = { ...(into as Record<string, Json>) };
  for (const [key, value] of Object.entries(next as Record<string, Json>)) {
    const prev = out[key];
    if (prev === undefined || prev === null || prev === "") out[key] = value;
    else if (Array.isArray(prev) && Array.isArray(value)) out[key] = [...prev, ...value];
    else if (typeof prev === "string" && typeof value === "string" && !prev.includes(value)) out[key] = `${prev}\n\n${value}`;
  }
  return out as Analysis;
}

const humanize = (key: string) => key.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Plain text for any JSON value (no "[object Object]"). */
function asText(v: Json): string {
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.map(asText).filter(Boolean).join(", ");
  if (typeof v === "object") return Object.entries(v).map(([k, x]) => `${humanize(k)}: ${asText(x)}`).join(" · ");
  return String(v);
}

const TITLE_KEYS = ["clause", "clause_name", "title", "name", "heading", "risk", "highlight", "item", "point", "section"];

/** Turn a list entry (string or object) into a title + body pairs. */
function toEntry(item: Json): { title?: string; parts: { label?: string; text: string }[] } {
  if (item === null || typeof item !== "object" || Array.isArray(item)) return { parts: [{ text: asText(item) }] };
  const entries = Object.entries(item);
  const titleKey = entries.find(([k, v]) => TITLE_KEYS.includes(k.toLowerCase()) && typeof v === "string")?.[0];
  const rest = entries.filter(([k]) => k !== titleKey);
  return {
    title: titleKey ? String(item[titleKey]) : undefined,
    parts: rest.map(([k, v]) => ({ label: rest.length > 1 || !titleKey ? humanize(k) : undefined, text: asText(v) })).filter((p) => p.text),
  };
}

const asList = (v: Json | undefined): Json[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/* ---------------------------------- Page ----------------------------------- */

export default function AnalyzerPage() {
  const [role, setRole] = useState<Role>("Client");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [dragging, setDragging] = useState(false);

  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState<Analysis | null>(null);
  const [failedSections, setFailedSections] = useState(0);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const pickFile = (f: File | undefined | null) => {
    setFileError("");
    if (!f) return;
    const isTxt = f.name.toLowerCase().endsWith(".txt");
    if (!ACCEPTED.includes(f.type) && !isTxt) return setFileError("Use a PDF or a .txt file.");
    if (f.size > MAX_BYTES) return setFileError("That file is over 10 MB.");
    setFile(f);
  };

  const clearFile = () => {
    setFile(null);
    setFileError("");
    if (inputRef.current) inputRef.current.value = ""; // lets the same file be picked again
  };

  const reset = () => {
    clearFile();
    setPhase("idle");
    setResult(null);
    setError("");
    setPreview("");
    setProgress(0);
    setFailedSections(0);
  };

  const analyze = async () => {
    if (!file || phase === "running") return;
    setPhase("running");
    setResult(null);
    setError("");
    setPreview("");
    setProgress(0);
    setFailedSections(0);
    setStatus("Reading the document…");

    try {
      const form = new FormData();
      form.append("file", file);
      const text = await processContractFile(form);
      if (!text || !text.trim()) throw new Error("We couldn't read any text from this file. Scanned PDFs without a text layer aren't supported yet.");

      setStatus("Starting the review…");
      const res = await fetch("/api/ai/analyze-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, role }),
      });
      if (!res.ok || !res.body) throw new Error("The analysis service didn't respond. Please try again.");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = ""; // network chunks can split a line: keep the unfinished tail here
      let section = "";
      let combined: Analysis = {};
      let failed = 0;

      const handleLine = (line: string) => {
        if (line.startsWith("CHUNK_START:")) {
          const [, cur, total] = line.split(":");
          const c = Number(cur);
          const t = Number(total) || 1;
          setProgress(((c - 1) / t) * 100);
          setStatus(t > 1 ? `Reviewing part ${c} of ${t}…` : "Reviewing the contract…");
          section = "";
          setPreview("");
        } else if (line.startsWith("CHUNK_END")) {
          const parsed = extractJson(section);
          if (parsed) {
            combined = merge(combined, parsed);
            setResult({ ...combined });
          } else {
            failed++;
          }
        } else if (line.startsWith("ERROR:")) {
          failed++;
        } else {
          section += line + "\n";
          setPreview(section.replace(/\s+/g, " ").slice(-180));
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        lines.forEach(handleLine);
      }
      buffer += decoder.decode();
      if (buffer) handleLine(buffer);

      setFailedSections(failed);
      setProgress(100);
      if (Object.keys(combined).length === 0) {
        throw new Error("The review finished, but we couldn't read its answer. Please try again.");
      }
      setPhase("done");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong during the analysis.");
      setPhase("error");
    }
  };

  const running = phase === "running";
  const risks = asList(result?.uncertainties_and_risks);
  const clauses = asList(result?.important_clauses);
  const highlights = asList(result?.key_highlights);
  const summary = result?.executive_summary;

  return (
    <div
      className={`hive-site ${hiveFontVars} -mx-6 -mb-6 min-h-[calc(100%+1.5rem)] px-3 py-4 sm:px-6 sm:py-6 md:-mx-8 md:-mb-8 md:-mt-8 md:min-h-[calc(100%+4rem)] lg:px-10 lg:py-10`}
      style={{ backgroundColor: "var(--hv-chip)" }}
    >
      <div className="mx-auto w-full max-w-[100rem] space-y-5 sm:space-y-8">
        {/* ---------- HEADER ---------- */}
        <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="text-[clamp(2rem,4.4vw,3.5rem)] font-normal leading-[1.05] tracking-[-0.05em] text-hv-ink">
            Analyze a contract <span className="text-hv-muted">before you sign it.</span>
          </h1>
          {(phase === "done" || phase === "error") && (
            <button type="button" onClick={reset} className={`${btnLine} self-start sm:self-auto`}>
              <RotateCcw className="size-4" />
              Analyze another
            </button>
          )}
        </header>

        {/* ---------- SET UP: file + side ---------- */}
        <section className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
            <h2 className="text-xl font-medium tracking-[-0.03em] text-hv-ink">1. Contract</h2>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
            {file ? (
              <div className="mt-5 flex items-center gap-4 rounded-2xl bg-hv-chip px-5 py-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-hv-brand">
                  <FileText className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium text-hv-ink [overflow-wrap:anywhere]">{file.name}</span>
                  <span className="block text-sm text-hv-sub">
                    {file.size >= 1024 * 1024 ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`}
                  </span>
                </span>
                {!running && (
                  <button
                    type="button"
                    onClick={clearFile}
                    aria-label="Remove file"
                    className={`grid size-9 place-items-center rounded-full text-hv-sub hover:bg-white hover:text-hv-ink ${focusRing}`}
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  pickFile(e.dataTransfer.files?.[0]);
                }}
                className={`mt-5 flex w-full flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed px-4 py-10 text-center sm:px-6 sm:py-12 transition-colors ${focusRing} ${
                  dragging ? "border-hv-brand bg-hv-brand-soft" : "border-hv-line-strong bg-hv-chip hover:border-hv-ink"
                }`}
              >
                <span className="grid size-12 place-items-center rounded-full bg-white text-hv-ink">
                  <Upload className="size-5" />
                </span>
                <span className="mt-4 text-[15px] font-medium text-hv-ink">
                  {dragging ? "Drop it here" : "Drop a file here, or click to choose"}
                </span>
                <span className="mt-1 text-sm text-hv-sub">PDF or TXT, up to 10 MB</span>
              </button>
            )}
            {fileError && (
              <p role="alert" className="mt-3 text-sm text-hv-red">
                {fileError}
              </p>
            )}
          </div>

          <div className="flex flex-col rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
            <h2 className="text-xl font-medium tracking-[-0.03em] text-hv-ink">2. Your side</h2>
            <div role="radiogroup" aria-label="Your side of the contract" className="mt-5 space-y-2">
              {ROLES.map((r) => {
                const selected = role === r.key;
                return (
                  <button
                    key={r.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={running}
                    onClick={() => setRole(r.key)}
                    className={`flex w-full items-start gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors disabled:cursor-not-allowed ${focusRing} ${
                      selected ? "bg-hv-brand-soft" : "bg-hv-chip hover:bg-hv-line"
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] ${
                        selected ? "border-hv-brand" : "border-hv-line-strong bg-white"
                      }`}
                    >
                      {selected && <span className="size-2.5 rounded-full bg-hv-brand" />}
                    </span>
                    <span>
                      <span className="block text-[15px] font-medium text-hv-ink">{r.title}</span>
                      <span className="mt-0.5 block text-sm text-hv-sub">{r.text}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={analyze} disabled={!file || running} className={`${btnBrand} mt-6 w-full lg:mt-auto`}>
              {running ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {running ? "Analyzing…" : "Analyze contract"}
            </button>
          </div>
        </section>

        {/* ---------- PROGRESS ---------- */}
        {running && (
          <section aria-live="polite" className="rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
            <div className="flex items-baseline justify-between gap-4">
              <p className="text-[15px] font-medium text-hv-ink">{status}</p>
              <p className="text-sm tabular-nums text-hv-sub">{Math.round(progress)}%</p>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-hv-chip">
              <div className="h-full rounded-full bg-hv-brand transition-[width] duration-500" style={{ width: `${Math.max(progress, 4)}%` }} />
            </div>
            {preview && <p className="mt-4 line-clamp-3 font-hvmono text-sm text-hv-muted [overflow-wrap:anywhere]">{preview}</p>}
          </section>
        )}

        {/* ---------- ERROR ---------- */}
        {phase === "error" && (
          <section className="flex flex-col items-start gap-4 rounded-[1.75rem] bg-hv-card p-4 sm:flex-row sm:items-center sm:p-8">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-hv-red-soft">
              <AlertTriangle className="size-5 text-hv-red" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-hv-ink">The analysis didn&apos;t finish.</p>
              <p className="mt-0.5 text-sm text-hv-sub">{error}</p>
            </div>
            {file && (
              <button type="button" onClick={analyze} className={btnLine}>
                <RotateCcw className="size-4" /> Try again
              </button>
            )}
          </section>
        )}

        {/* ---------- WHAT YOU GET (before the first run) ---------- */}
        {phase === "idle" && (
          <section className="grid gap-3 md:grid-cols-3">
            {[
              { title: "A plain summary", text: "What the contract says, in a few paragraphs." },
              { title: "Risks for your side", text: "Terms that could cost you, lock you in or leave you exposed." },
              { title: "Clauses worth reading", text: "The parts to check closely before you sign." },
            ].map((x) => (
              <div key={x.title} className="rounded-[1.75rem] bg-hv-card/60 p-4 sm:p-6">
                <p className="text-[15px] font-medium text-hv-ink">{x.title}</p>
                <p className="mt-1 text-sm text-hv-sub">{x.text}</p>
              </div>
            ))}
          </section>
        )}

        {/* ---------- RESULTS ---------- */}
        {result && (
          <div className="space-y-3">
            {failedSections > 0 && phase === "done" && (
              <p className="rounded-2xl bg-amber-100 px-5 py-3 text-sm text-amber-900">
                {failedSections === 1 ? "One part" : `${failedSections} parts`} of the document couldn&apos;t be reviewed, so this result may be incomplete.
              </p>
            )}

            {summary !== undefined && summary !== null && summary !== "" && (
              <section aria-labelledby="summary" className="rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
                <h2 id="summary" className="flex items-center gap-3 text-xl font-medium tracking-[-0.03em] text-hv-ink">
                  <ScrollText className="size-5 text-hv-brand" />
                  Summary
                </h2>
                <div className={`mt-4 max-w-4xl text-[1.0625rem] leading-relaxed text-hv-body ${markdown}`}>
                  {typeof summary === "string" ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{summary}</ReactMarkdown>
                  ) : (
                    <p>{asText(summary)}</p>
                  )}
                </div>
              </section>
            )}

            <div className="grid gap-3 xl:grid-cols-3">
              <ResultList title="Risks for your side" items={risks} tone="risk" />
              <ResultList title="Important clauses" items={clauses} />
              <ResultList title="Key points" items={highlights} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* --------------------------------- Pieces --------------------------------- */

function ResultList({ title, items, tone }: { title: string; items: Json[]; tone?: "risk" }) {
  if (items.length === 0) return null;
  return (
    <section className="rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
      <h2 className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
        {title} <span className="font-normal text-hv-muted">({items.length})</span>
      </h2>
      <ul className="mt-4">
        {items.map((item, i) => {
          const entry = toEntry(item);
          return (
            <li key={i} className="flex gap-3 border-t border-hv-line py-4 first:border-t-0 first:pt-1">
              <span
                aria-hidden
                className={`mt-2 size-1.5 shrink-0 rounded-full ${tone === "risk" ? "bg-hv-red" : "bg-hv-brand"}`}
              />
              <div className={`min-w-0 flex-1 text-[15px] leading-relaxed text-hv-body ${markdown}`}>
                {entry.title && <p className="font-medium text-hv-ink">{entry.title}</p>}
                {entry.parts.map((p, j) => (
                  <div key={j} className={entry.title || j > 0 ? "mt-1" : ""}>
                    {p.label && <span className="text-sm text-hv-muted">{p.label} · </span>}
                    <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ p: ({ children }) => <span>{children}</span> }}>
                      {p.text}
                    </ReactMarkdown>
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
