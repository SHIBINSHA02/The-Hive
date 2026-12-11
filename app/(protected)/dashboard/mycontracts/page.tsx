// app/(protected)/dashboard/mycontracts/page.tsx
// My contracts: soft white tiles on a light grey page (hv-* colours from .hive-site, landing fonts),
// pill filters by stage, a section per stage, and the Hive AI drawer.
"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUrlChoice, useUrlSearch } from "@/lib/useUrlState";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Plus,
  LayoutGrid,
  List,
  Search,
  Send,
  X,
  Trash2,
  AlertTriangle,
  RefreshCw,
  SearchX,
  Loader2,
  ArrowUpRight,
  CheckCircle2,
  FileText,
} from "lucide-react";
import ContractCard from "@/components/dashboard/ContractCard";
import { STAGES, StageKey, getStage } from "@/components/dashboard/contractStatus";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";
import { Contract } from "@/types/contract";

type ViewMode = "grid" | "row";
type ChatMessage = { role: "user" | "bot"; text: string; error?: boolean };
type Toast = { kind: "success" | "error"; message: string } | null;

const VIEW_STORAGE_KEY = "hive.mycontracts.view";
const GREETING: ChatMessage = {
  role: "bot",
  text: "Hi! I'm Hive AI. Ask me about terms, totals or deadlines across all of your contracts.",
};
const SUGGESTIONS = [
  "Which contracts are due this month?",
  "Summarise my active contracts",
  "What's the total value of my contracts?",
];

const mono = "font-hvmono text-[0.75rem] font-medium uppercase tracking-[0.06em]";
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-brand";
const btnInk = `inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-brand px-6 text-[0.9375rem] font-medium tracking-[-0.01em] text-white transition-colors hover:bg-hv-brand-deep ${focusRing}`;
const btnLine = `inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-card px-6 text-[0.9375rem] font-medium tracking-[-0.01em] text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--hv-ink)] ${focusRing}`;

// useSearchParams (tab/search in the URL) needs a Suspense boundary in the App Router.
export default function ContractPage() {
  return (
    <Suspense fallback={null}>
      <MyContracts />
    </Suspense>
  );
}

function MyContracts() {
  const router = useRouter();

  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Stage filter and search live in the URL (?stage=active&q=tesla).
  const [activeTab, setActiveTab] = useUrlChoice<"all" | StageKey>("stage", "all", ["all", ...STAGES.map((s) => s.key)]);
  const [searchQuery, setSearchQuery] = useUrlSearch("q");
  const [view, setView] = useState<ViewMode>("grid");

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([GREETING]);
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);

  /* ------------------------------ Data loading ----------------------------- */
  const fetchContracts = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("/api/contracts");
      if (!res.ok) throw new Error("We couldn't load your contracts.");
      const data = await res.json();
      setContracts(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchContracts();
  }, [fetchContracts]);

  // Restore the saved view after mount (avoids a hydration mismatch).
  useEffect(() => {
    const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === "grid" || saved === "row") setView(saved);
  }, []);

  const changeView = (next: ViewMode) => {
    setView(next);
    window.localStorage.setItem(VIEW_STORAGE_KEY, next);
  };

  /* ------------------------------ Toast / keys ----------------------------- */
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmOpen && !deleting) setConfirmOpen(false);
      else if (isChatOpen) setIsChatOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmOpen, deleting, isChatOpen]);

  /* --------------------------------- Chat ---------------------------------- */
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isTyping]);

  useEffect(() => {
    if (isChatOpen) chatInputRef.current?.focus();
  }, [isChatOpen]);

  const sendMessage = async (raw: string) => {
    const userMsg = raw.trim();
    if (!userMsg || isTyping) return;

    setChatInput("");
    setChatMessages((prev) => [...prev, { role: "user", text: userMsg }]);
    setIsTyping(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: userMsg }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || typeof result.text !== "string" || !result.text.trim()) {
        throw new Error(result.error || "No answer");
      }
      setChatMessages((prev) => [...prev, { role: "bot", text: result.text }]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { role: "bot", text: "Sorry, I couldn't reach the assistant. Please try again.", error: true },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  /* ---------------------------- Delete terminated --------------------------- */
  const handleDeleteTerminated = async () => {
    setDeleting(true);
    try {
      const res = await fetch("/api/contracts/terminated", { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete terminated contracts.");
      setContracts((prev) => prev.filter((c) => c.contractStatus !== "terminated"));
      if (activeTab === "terminated") setActiveTab("all");
      setToast({ kind: "success", message: "Terminated contracts deleted." });
    } catch (err: unknown) {
      setToast({ kind: "error", message: err instanceof Error ? err.message : "Error deleting contracts." });
    } finally {
      setDeleting(false);
      setConfirmOpen(false);
    }
  };

  /* ------------------------------ Derived data ----------------------------- */
  const searched = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contracts;
    return contracts.filter((c) =>
      [c.companyName, c.contractTitle, c.counterpartyName].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [contracts, searchQuery]);

  const grouped = useMemo(() => {
    const map = Object.fromEntries(STAGES.map((s) => [s.key, [] as Contract[]])) as Record<StageKey, Contract[]>;
    for (const c of searched) map[getStage(c.contractStatus).key].push(c);
    return map;
  }, [searched]);

  const totals = useMemo(() => {
    const t: Record<StageKey, number> = { draft: 0, negotiation: 0, active: 0, completed: 0, terminated: 0, other: 0 };
    for (const c of contracts) t[getStage(c.contractStatus).key]++;
    return t;
  }, [contracts]);

  const visibleStages = STAGES.filter(
    (s) => (activeTab === "all" || activeTab === s.key) && grouped[s.key].length > 0,
  );
  const visibleCount = visibleStages.reduce((n, s) => n + grouped[s.key].length, 0);
  // "Other" only appears on the rail when something is in it.
  const railStages = STAGES.filter((s) => s.key !== "other" || totals.other > 0);

  const goCreate = () => router.push("/dashboard/mycontracts/create-contract");

  /* --------------------------------- Render -------------------------------- */
  return (
    <div
      className={`hive-site ${hiveFontVars} -mx-6 -mb-6 min-h-[calc(100%+1.5rem)] md:min-h-[calc(100%+4rem)] px-4 py-6 sm:px-6 md:-mx-8 md:-mb-8 md:-mt-8 lg:px-10 lg:py-10`}
      style={{ backgroundColor: "var(--hv-chip)" }}
    >
      <div className="mx-auto w-full max-w-[100rem] space-y-8">
        {/* ---------- HEADER ---------- */}
        <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center rounded-full bg-hv-card px-3.5 py-[0.3125rem] text-sm font-medium text-hv-body">
              {loading ? "Contracts" : `${contracts.length} contract${contracts.length === 1 ? "" : "s"}`}
            </p>
            <h1
              id="page-title"
              className="mt-4 text-[clamp(2rem,4.4vw,3.5rem)] font-normal leading-[1.05] tracking-[-0.05em] text-hv-ink"
            >
              My contracts <span className="text-hv-muted">in one place.</span>
            </h1>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => setIsChatOpen(true)} className={btnLine}>
              Ask Hive AI
            </button>
            <button type="button" onClick={goCreate} className={btnInk}>
              <Plus className="size-4" />
              New contract
            </button>
          </div>
        </header>

        {/* ---------- FILTERS ---------- */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter by stage"
            className="flex gap-1 overflow-x-auto rounded-full bg-hv-card p-1.5 [scrollbar-width:none]"
          >
            {[{ key: "all" as const, label: "All", count: contracts.length }, ...railStages.map((s) => ({ key: s.key, label: s.label, count: totals[s.key] }))].map(
              (t) => {
                const selected = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setActiveTab(t.key)}
                    aria-pressed={selected}
                    className={`inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[15px] font-medium transition-colors ${focusRing} ${
                      selected ? "bg-hv-ink text-white" : "text-hv-sub hover:bg-hv-chip hover:text-hv-ink"
                    }`}
                  >
                    {t.label}
                    <span className={`tabular-nums ${selected ? "text-white/60" : "text-hv-muted"}`}>{t.count}</span>
                  </button>
                );
              },
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 lg:w-80 lg:flex-none">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-hv-muted" />
              <input
                type="search"
                aria-label="Search contracts"
                placeholder="Search title, company or party"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-[3.25rem] w-full rounded-full bg-hv-card pl-11 pr-11 text-[15px] text-hv-ink placeholder:text-hv-muted focus:outline-2 focus:outline-offset-0 focus:outline-hv-brand [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-hv-muted hover:bg-hv-chip hover:text-hv-ink"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <div className="flex shrink-0 gap-1 rounded-full bg-hv-card p-1.5" role="group" aria-label="View">
              {(
                [
                  { mode: "grid", icon: LayoutGrid, label: "Grid view" },
                  { mode: "row", icon: List, label: "List view" },
                ] as const
              ).map(({ mode, icon: Icon, label }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => changeView(mode)}
                  aria-label={label}
                  aria-pressed={view === mode}
                  title={label}
                  className={`grid size-10 place-items-center rounded-full transition-colors ${focusRing} ${
                    view === mode ? "bg-hv-ink text-white" : "text-hv-sub hover:bg-hv-chip hover:text-hv-ink"
                  }`}
                >
                  <Icon className="size-4" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ---------- CONTENT ---------- */}
        {loading ? (
          <SkeletonGrid view={view} />
        ) : error ? (
          <StateMessage
            icon={<AlertTriangle className="size-7 text-hv-red" />}
            tint="bg-hv-red-soft"
            label="Error"
            title="Couldn't load contracts."
            body={error}
            action={
              <button type="button" onClick={fetchContracts} className={btnLine}>
                <RefreshCw className="size-4" /> Try again
              </button>
            }
          />
        ) : contracts.length === 0 ? (
          <StateMessage
            icon={<FileText className="size-7 text-hv-brand" />}
            tint="bg-hv-brand-soft"
            label="Get started"
            title="No contracts yet."
            body="Draft your first agreement from a template, then invite the other party to review and sign."
            action={
              <button type="button" onClick={goCreate} className={btnInk}>
                <Plus className="size-4" /> New contract
              </button>
            }
          />
        ) : visibleCount === 0 ? (
          <StateMessage
            icon={<SearchX className="size-7 text-hv-sub" />}
            tint="bg-hv-chip"
            label="No results"
            title="Nothing matches."
            body={searchQuery ? `No contract matches “${searchQuery}” in this view.` : "There are no contracts in this stage yet."}
            action={
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setActiveTab("all");
                }}
                className={btnLine}
              >
                Clear filters
              </button>
            }
          />
        ) : (
          <div className="space-y-12">
            {visibleStages.map((stage) => {
              const items = grouped[stage.key];
              return (
                <section key={stage.key} aria-labelledby={`stage-${stage.key}`}>
                  <header className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                    <div className="min-w-0">
                      <h2 id={`stage-${stage.key}`} className="flex items-center gap-3 text-2xl font-medium tracking-[-0.03em] text-hv-ink">
                        {stage.label}
                        <span className="rounded-full bg-hv-card px-3 py-0.5 text-sm font-medium tracking-normal text-hv-sub">
                          {items.length}
                        </span>
                      </h2>
                      <p className="mt-1 text-[15px] text-hv-sub">{stage.description}</p>
                    </div>
                    {stage.key === "terminated" && (
                      <button
                        type="button"
                        onClick={() => setConfirmOpen(true)}
                        className="inline-flex h-10 items-center gap-2 rounded-full bg-hv-card px-4 text-sm font-medium text-hv-red transition-colors hover:bg-hv-red hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-red"
                      >
                        <Trash2 className="size-4" />
                        Delete all
                      </button>
                    )}
                  </header>

                  {view === "grid" ? (
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                      {items.map((contract, i) => (
                        <div
                          key={contract._id}
                          className="motion-safe:animate-[hv-up_0.5s_cubic-bezier(0.22,0.61,0.36,1)_both] h-full"
                          style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
                        >
                          <ContractCard
                            contract={contract}
                            onDownloadError={(message) => setToast({ kind: "error", message })}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {items.map((contract) => (
                        <ContractCard
                          key={contract._id}
                          contract={contract}
                          variant="row"
                          onDownloadError={(message) => setToast({ kind: "error", message })}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* ---------- CONFIRM DELETE DIALOG ---------- */}
      {confirmOpen && (
        <div className="fixed inset-0 z-[60] grid place-items-center p-4">
          <div className="absolute inset-0 bg-hv-ink/50" onClick={() => !deleting && setConfirmOpen(false)} />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby="confirm-body"
            className="relative w-full max-w-md rounded-[1.75rem] bg-hv-card p-7"
          >
            <h3 id="confirm-title" className=" text-2xl font-semibold tracking-[-0.03em] text-hv-ink">
              Delete {totals.terminated} terminated contract{totals.terminated === 1 ? "" : "s"}?
            </h3>
            <p id="confirm-body" className="mt-2 text-[0.9375rem] leading-relaxed text-hv-sub">
              They will be removed for good, including their history. This can&apos;t be undone.
            </p>
            <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                autoFocus
                disabled={deleting}
                onClick={() => setConfirmOpen(false)}
                className={`${btnLine} disabled:opacity-50`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteTerminated}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-red px-6 text-[0.9375rem] font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-70"
              >
                {deleting && <Loader2 className="size-4 animate-spin" />}
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- TOAST ---------- */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 md:bottom-6 z-[70] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full px-5 py-3 text-[0.9375rem] font-medium text-white motion-safe:animate-[hv-up_0.3s_ease-out_both] ${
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

      {/* ---------- HIVE AI DRAWER ---------- */}
      {isChatOpen && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-hv-ink/40 motion-safe:animate-[hv-in_0.2s_ease-out_both]"
            onClick={() => setIsChatOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Hive AI assistant"
            className="absolute inset-y-0 right-0 flex w-full flex-col bg-hv-paper sm:w-[440px]"
          >
            <div className="bg-hv-ink px-6 pb-5 pt-5 text-white">
              <div className="flex items-center justify-between">
                <p className="text-lg font-semibold">Hive AI</p>
                <div className="flex items-center gap-1">
                  {chatMessages.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setChatMessages([GREETING])}
                      disabled={isTyping}
                      className={`rounded-full border border-white/25 px-3 py-1 ${mono} text-white/75 hover:border-white hover:text-white disabled:opacity-50`}
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsChatOpen(false)}
                    aria-label="Close assistant"
                    className="grid size-9 place-items-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                  >
                    <X className="size-5" />
                  </button>
                </div>
              </div>
              <p className="mt-3 text-[0.9375rem] text-white/70">Answers come from the contracts you&apos;re part of.</p>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-5">
              {chatMessages.map((m, i) => (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[88%] break-words rounded-2xl px-4 py-3 text-[0.9375rem] leading-relaxed ${
                      m.role === "user"
                        ? "rounded-br-md bg-hv-ink text-white"
                        : m.error
                          ? "rounded-bl-md bg-hv-red-soft text-hv-red"
                          : "rounded-bl-md border border-hv-line bg-hv-card text-hv-body"
                    } [&_a]:text-hv-brand [&_a]:underline [&_code]:rounded [&_code]:bg-hv-chip [&_code]:px-1 [&_code]:font-hvmono [&_code]:text-[0.8125rem] [&_h1]:font-semibold [&_h1]:text-hv-ink [&_h2]:font-semibold [&_h2]:text-hv-ink [&_h3]:font-semibold [&_h3]:text-hv-ink [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p:not(:first-child)]:mt-2 [&_strong]:font-semibold [&_strong]:text-hv-ink [&_table]:my-2 [&_table]:w-full [&_table]:text-sm [&_td]:border [&_td]:border-hv-line [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-hv-line [&_th]:bg-hv-chip [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_ul]:list-disc [&_ul]:pl-5`}
                  >
                    {m.role === "user" ? m.text : <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown>}
                  </div>
                </div>
              ))}

              {chatMessages.length === 1 && !isTyping && (
                <div className="pt-3">
                  <p className={`${mono} text-hv-muted`}>Try asking</p>
                  <div className="mt-3 flex flex-col items-start gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => sendMessage(s)}
                        className="group inline-flex items-center gap-2 rounded-full border border-hv-line bg-hv-card px-4 py-2 text-sm text-hv-ink transition-colors hover:border-hv-ink"
                      >
                        {s}
                        <ArrowUpRight className="size-4 text-hv-muted transition-colors group-hover:text-hv-brand" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isTyping && (
                <div className="flex justify-start" aria-live="polite" aria-label="Hive AI is typing">
                  <div className="flex gap-1.5 rounded-2xl rounded-bl-md border border-hv-line bg-hv-card px-4 py-3.5">
                    {[0, 150, 300].map((d) => (
                      <span
                        key={d}
                        className="size-1.5 animate-bounce rounded-full bg-hv-brand"
                        style={{ animationDelay: `${d}ms` }}
                      />
                    ))}
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              className="border-t border-hv-line bg-hv-card p-4"
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(chatInput);
              }}
            >
              <div className="flex items-center gap-2 rounded-xl border border-hv-line bg-hv-card p-1.5 pl-4 transition-colors focus-within:border-hv-ink">
                <input
                  ref={chatInputRef}
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask about your contracts"
                  aria-label="Message"
                  className="min-w-0 flex-1 bg-transparent text-[0.9375rem] text-hv-ink placeholder:text-hv-muted focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isTyping || !chatInput.trim()}
                  aria-label="Send message"
                  className="grid size-10 shrink-0 place-items-center rounded-lg bg-hv-brand text-white transition-colors hover:bg-hv-brand-deep disabled:bg-hv-chip disabled:text-hv-muted"
                >
                  <Send className="size-4" />
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}

/* --------------------------------- Helpers --------------------------------- */

function StateMessage({
  icon,
  tint,
  label,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  tint: string;
  label: string;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-[1.75rem] bg-hv-card px-6 py-16 text-center sm:py-20">
      <div className={`grid size-16 place-items-center rounded-full ${tint}`}>{icon}</div>
      <p className="mt-6 inline-flex rounded-full bg-hv-chip px-3.5 py-[0.3125rem] text-sm font-medium text-hv-body">{label}</p>
      <h3 className="mt-4 text-[clamp(1.75rem,3vw,2.25rem)] font-normal tracking-[-0.04em] text-hv-ink">{title}</h3>
      <p className="mt-2 max-w-md text-[1.0625rem] leading-relaxed text-hv-sub">{body}</p>
      {action && <div className="mt-7">{action}</div>}
    </div>
  );
}

function SkeletonGrid({ view }: { view: ViewMode }) {
  if (view === "row") {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading contracts">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex animate-pulse items-center gap-4 rounded-3xl bg-hv-card p-4">
            <div className="size-10 rounded-full bg-hv-chip" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/3 rounded-full bg-hv-chip" />
              <div className="h-3 w-1/2 rounded-full bg-hv-chip" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-busy="true" aria-label="Loading contracts">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex animate-pulse flex-col gap-5 rounded-[1.75rem] bg-hv-card p-6">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-full bg-hv-chip" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 w-1/2 rounded-full bg-hv-chip" />
              <div className="h-3 w-1/3 rounded-full bg-hv-chip" />
            </div>
          </div>
          <div className="h-6 w-3/4 rounded-full bg-hv-chip" />
          <div className="h-3.5 w-full rounded-full bg-hv-chip" />
          <div className="h-7 w-24 rounded-full bg-hv-chip" />
          <div className="h-[5.5rem] rounded-2xl bg-hv-chip" />
        </div>
      ))}
    </div>
  );
}
