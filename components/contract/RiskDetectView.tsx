// components/contract/RiskDetectView.tsx
// Risk check for one contract: pick a side, run the streamed AI analysis (/api/ai/analyze-stream),
// and read the results in four collapsible sections. Used by the .../[contractname]/riskdetect pages.
"use client";

import { useEffect, useState } from "react";
import { useParams, usePathname } from "next/navigation";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertTriangle, ArrowLeft, Check, ChevronDown, Copy, FileSearch, Loader2, Play } from "lucide-react";
import { PageShell, btnInk, chip, fillMin, focusRing, pageTitle, tile } from "./ui";
import type { Contract } from "@/types/contract";

type Side = "Client" | "Contractor";
type Analysis = Record<string, unknown>;

const SECTIONS = [
  { key: "executive_summary", title: "Summary" },
  { key: "uncertainties_and_risks", title: "Risks and open questions" },
  { key: "important_clauses", title: "Important clauses" },
  { key: "key_highlights", title: "Highlights" },
] as const;


/* ------------------------- Parsing the streamed JSON ------------------------ */

// Each streamed chunk should hold one JSON object; repair the common truncation problems.
function extractJson(text: string): Analysis | null {
  const start = text.indexOf("{");
  if (start === -1) return null;
  const end = text.lastIndexOf("}");
  let json = end > start ? text.substring(start, end + 1) : text.substring(start);

  if (end <= start) {
    const open = (json.match(/\{/g) || []).length;
    const close = (json.match(/\}/g) || []).length;
    if (open > close) {
      if (json.trim().endsWith(",")) json = json.trim().slice(0, -1);
      json += "}".repeat(open - close);
    }
  }

  json = json.replace(/,\s*([\]}])/g, "$1").replace(/[\u0000-\u001F]+/g, "");
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function mergeResults(current: Analysis, next: Analysis): Analysis {
  const merged: Analysis = { ...current };
  for (const key in next) {
    const a = merged[key];
    const b = next[key];
    if (a === undefined || a === null || a === "") merged[key] = b;
    else if (Array.isArray(b)) merged[key] = Array.isArray(a) ? [...new Set([...a, ...b])] : b;
    else if (typeof b === "string") merged[key] = typeof a === "string" && !a.includes(b) ? `${a}\n${b}` : b;
    else if (typeof b === "object" && b !== null) merged[key] = mergeResults(a as Analysis, b as Analysis);
  }
  return merged;
}

function toPlainText(data: Analysis): string {
  return SECTIONS.map(({ key, title }) => {
    const v = data[key];
    if (!v) return "";
    const body = Array.isArray(v)
      ? v.map((item) => `- ${typeof item === "object" ? Object.values(item ?? {}).join(" — ") : String(item)}`).join("\n")
      : String(v);
    return `${title}\n${body}`;
  })
    .filter(Boolean)
    .join("\n\n");
}

/* --------------------------------- Component -------------------------------- */

export default function RiskDetectView() {
  const { contractname } = useParams();
  const contractId = decodeURIComponent(contractname as string);
  const pathname = usePathname();
  const backHref = pathname.replace(/\/riskdetect\/?$/, "");

  const [contract, setContract] = useState<Contract | null>(null);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  const [side, setSide] = useState<Side>("Client");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<Analysis | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set(["executive_summary", "uncertainties_and_risks"]));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setFetchLoading(true);
        const res = await fetch(`/api/contracts/${contractId}`);
        if (!res.ok) throw new Error("We couldn't load this contract.");
        const data = await res.json();
        setContract(data.contract);
      } catch (err: unknown) {
        setFetchError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setFetchLoading(false);
      }
    })();
  }, [contractId]);

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const handleAnalyze = async () => {
    if (!contract?.contractContent) return;

    setIsAnalyzing(true);
    setFailed(false);
    setResult(null);
    setProgress(0);
    setStatus("Starting…");

    try {
      const response = await fetch("/api/ai/analyze-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: contract.contractContent, role: side }),
      });
      if (!response.ok || !response.body) throw new Error("API request failed");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let chunk = "";
      let merged: Analysis = {};

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        for (const line of decoder.decode(value, { stream: true }).split("\n")) {
          if (line.startsWith("CHUNK_START:")) {
            const [, current, total] = line.split(":");
            setProgress((parseInt(current) / parseInt(total)) * 100);
            setStatus(`Reading part ${current} of ${total}…`);
            chunk = "";
          } else if (line.startsWith("CHUNK_END")) {
            const json = extractJson(chunk);
            if (json) {
              merged = mergeResults(merged, json);
              setResult({ ...merged });
            }
          } else if (line.startsWith("ERROR:")) {
            console.error(line);
          } else if (line.trim()) {
            chunk += line;
          }
        }
      }

      setProgress(100);
      setStatus("");
    } catch (error) {
      console.error(error);
      setFailed(true);
      setStatus("");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const copyReport = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(toPlainText(result));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const hasContent = !!contract?.contractContent;

  const backLink = (
    <Link
      href={backHref}
      className={`inline-flex items-center gap-2 rounded-full text-sm font-medium text-hv-sub transition-colors hover:text-hv-ink ${focusRing}`}
    >
      <ArrowLeft className="size-4" />
      Back to contract
    </Link>
  );

  if (fetchLoading)
    return (
      <PageShell fill>
        {backLink}
        <div className="animate-pulse space-y-8 xl:flex xl:min-h-0 xl:flex-1 xl:flex-col" aria-busy="true">
          <div className="space-y-4">
            <div className="h-7 w-40 rounded-full bg-hv-card" />
            <div className="h-12 w-2/3 rounded-xl bg-hv-card" />
          </div>
          <div className={`grid gap-6 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_22rem] ${fillMin}`}>
            <div className="h-80 rounded-[1.75rem] bg-hv-card xl:h-auto" />
            <div className="h-64 rounded-[1.75rem] bg-hv-card xl:h-auto" />
          </div>
        </div>
      </PageShell>
    );

  if (fetchError)
    return (
      <PageShell>
        {backLink}
        <div className={`${tile} flex items-center gap-3 text-hv-red`}>
          <AlertTriangle className="size-5 shrink-0" />
          <p className="text-[15px]">{fetchError}</p>
        </div>
      </PageShell>
    );

  const visibleSections = result
    ? SECTIONS.filter(({ key }) => {
        const c = result[key];
        return !!c && !(Array.isArray(c) && c.length === 0);
      })
    : [];

  return (
    <PageShell fill>
      <header className="space-y-6">
        {backLink}
        <div>
          <p className={chip}>{contract?.contractTitle || "Contract"}</p>
          <h1 className={`mt-4 ${pageTitle}`}>
            Risk check <span className="text-hv-muted">before you sign.</span>
          </h1>
        </div>
      </header>

      <div className={`grid gap-6 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[minmax(0,1fr)] ${fillMin}`}>
        {/* Results: one panel, scrolls inside on xl */}
        <section className="flex flex-col rounded-[1.75rem] bg-hv-card xl:min-h-0 xl:overflow-y-auto">
          <div className="flex items-center justify-between gap-3 px-6 pt-6">
            <h2 className="text-lg font-medium tracking-[-0.02em] text-hv-ink">Results</h2>
            {result && (
              <button
                type="button"
                onClick={copyReport}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-hv-sub transition-colors hover:bg-hv-chip hover:text-hv-ink ${focusRing}`}
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? "Copied" : "Copy"}
              </button>
            )}
          </div>

          {visibleSections.length > 0 ? (
            <div className="mt-4 divide-y divide-hv-line border-t border-hv-line">
              {visibleSections.map(({ key, title }) => {
                const content = result![key];
                const isOpen = open.has(key);
                const count = Array.isArray(content) ? content.length : null;
                return (
                  <div key={key}>
                    <button
                      type="button"
                      onClick={() => toggle(key)}
                      aria-expanded={isOpen}
                      className={`flex w-full items-center justify-between gap-3 px-6 py-5 text-left transition-colors hover:bg-hv-paper ${focusRing}`}
                    >
                      <span className="text-[15px] font-medium text-hv-ink">
                        {title}
                        {count !== null && <span className="ml-2 tabular-nums text-hv-muted">{count}</span>}
                      </span>
                      <ChevronDown className={`size-4 text-hv-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-6">
                        <SectionBody content={content} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
              {isAnalyzing ? (
                <Loader2 className="size-7 animate-spin text-hv-muted" />
              ) : (
                <FileSearch className="size-7 text-hv-muted" />
              )}
              <p className="mt-3 text-[15px] font-medium text-hv-ink">{isAnalyzing ? "Checking the contract…" : "No check run yet"}</p>
              <p className="mt-1 max-w-sm text-sm text-hv-sub">
                {isAnalyzing
                  ? "Results appear here as each part is read."
                  : "Choose a side and run the check to see the summary, risks and important clauses."}
              </p>
            </div>
          )}
        </section>

        {/* Run controls: sidebar, same height as the results */}
        <aside className={`${tile} flex flex-col xl:max-h-full xl:self-start xl:overflow-y-auto`}>
          <h2 className="text-lg font-medium tracking-[-0.02em] text-hv-ink">Run a check</h2>
          <p className="mt-4 text-[15px] text-hv-sub">Check it from the side of the</p>
          <div className="mt-2 flex gap-1 rounded-full bg-hv-chip p-1.5" role="group" aria-label="Side">
            {(["Client", "Contractor"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={side === s}
                onClick={() => setSide(s)}
                disabled={isAnalyzing}
                className={`h-10 flex-1 rounded-full px-4 text-[15px] font-medium transition-colors ${focusRing} ${
                  side === s ? "bg-hv-ink text-white" : "text-hv-sub hover:text-hv-ink"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <button type="button" onClick={handleAnalyze} disabled={isAnalyzing || !hasContent} className={`${btnInk} mt-5 w-full`}>
            {isAnalyzing ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
            {isAnalyzing ? "Checking…" : result ? "Run again" : "Run check"}
          </button>

          {isAnalyzing && (
            <div className="mt-5 rounded-2xl bg-hv-chip px-4 py-3">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-hv-sub">{status}</span>
                <span className="font-medium tabular-nums text-hv-ink">{Math.round(progress)}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
                <div className="h-full rounded-full bg-hv-brand transition-[width] duration-500" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {!hasContent && <p className="mt-4 text-sm text-hv-red">This contract has no text to check yet.</p>}
          {failed && <p className="mt-4 text-sm text-hv-red">The check didn&apos;t finish. Please try again.</p>}

          <p className="mt-5 border-t border-hv-line pt-4 text-sm text-hv-muted">
            This is an AI review, not legal advice. Talk to a lawyer before important decisions.
          </p>
        </aside>
      </div>
    </PageShell>
  );
}

function SectionBody({ content }: { content: unknown }) {
  const md = (text: string) => (
    <div className="prose prose-sm prose-zinc max-w-none text-hv-body">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );

  if (!Array.isArray(content)) return md(String(content));

  return (
    <ul className="divide-y divide-hv-line">
      {content.map((item, i) => (
        <li key={i} className="py-3 first:pt-0 last:pb-0">
          {item && typeof item === "object" ? (
            <dl className="space-y-1.5">
              {Object.entries(item as Record<string, unknown>).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-sm text-hv-sub capitalize">{k.replace(/_/g, " ")}</dt>
                  <dd>{md(String(v))}</dd>
                </div>
              ))}
            </dl>
          ) : (
            md(String(item))
          )}
        </li>
      ))}
    </ul>
  );
}
