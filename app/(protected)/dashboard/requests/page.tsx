// app/(protected)/dashboard/requests/page.tsx
// Requests: contracts other people sent you (Received) and contracts you sent out (Sent),
// grouped by who has to act next. Same soft-tile look as My contracts (hv-* colours from
// .hive-site, landing fonts, white tiles on a light grey page).
"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useUrlChoice, useUrlSearch } from "@/lib/useUrlState";
import { AlertTriangle, CheckCircle2, Inbox, Loader2, Plus, RefreshCw, Search, Send, X } from "lucide-react";
import RequestCard, { RequestContract, isMyTurn } from "./_components/RequestCard";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";

type Tab = "inbox" | "outbox";
type Toast = { kind: "success" | "error"; message: string } | null;

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-brand";
const btnBrand = `inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-brand px-6 text-[0.9375rem] font-medium tracking-[-0.01em] text-white transition-colors hover:bg-hv-brand-deep ${focusRing}`;
const btnLine = `inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-card px-6 text-[0.9375rem] font-medium tracking-[-0.01em] text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--hv-ink)] ${focusRing}`;

interface Group {
  key: string;
  title: string;
  description: string;
  items: RequestContract[];
}

function groupRequests(list: RequestContract[], tab: Tab): Group[] {
  const yours: RequestContract[] = [];
  const sign: RequestContract[] = [];
  const theirs: RequestContract[] = [];
  const drafts: RequestContract[] = [];
  for (const c of list) {
    if (c.contractStatus === "draft") drafts.push(c);
    else if (c.contractStatus === "locked") sign.push(c);
    else if (isMyTurn(c)) yours.push(c);
    else theirs.push(c);
  }
  return [
    { key: "yours", title: "Waiting on you", description: "It's your turn to review or reply.", items: yours },
    { key: "sign", title: "Ready to sign", description: "Terms are locked. Signatures are next.", items: sign },
    {
      key: "theirs",
      title: tab === "inbox" ? "Waiting on the sender" : "Waiting on them",
      description: "Nothing for you to do until they respond.",
      items: theirs,
    },
    { key: "drafts", title: "Drafts", description: "Not sent yet. Finish and share them from My contracts.", items: drafts },
  ].filter((g) => g.items.length > 0);
}

// useSearchParams (tab/search in the URL) needs a Suspense boundary in the App Router.
export default function RequestsPage() {
  return (
    <Suspense fallback={null}>
      <Requests />
    </Suspense>
  );
}

function Requests() {
  const router = useRouter();

  const [received, setReceived] = useState<RequestContract[]>([]);
  const [sent, setSent] = useState<RequestContract[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Tab and search live in the URL (?tab=sent&q=...). The URL says "received"/"sent", like the tab labels.
  const [tabParam, setTabParam] = useUrlChoice("tab", "received", ["received", "sent"] as const);
  const tab: Tab = tabParam === "sent" ? "outbox" : "inbox";
  const setTab = (t: Tab) => setTabParam(t === "outbox" ? "sent" : "received");
  const [query, setQuery] = useUrlSearch("q");

  const [withdrawTarget, setWithdrawTarget] = useState<RequestContract | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  /* ------------------------------ Data loading ----------------------------- */
  const fetchRequests = useCallback(async (quiet = false) => {
    try {
      if (!quiet) setLoading(true);
      setError("");
      const res = await fetch("/api/contracts/requests");
      if (!res.ok) throw new Error("We couldn't load your requests.");
      const data = await res.json();
      setReceived((Array.isArray(data.received) ? data.received : []).filter(Boolean));
      setSent((Array.isArray(data.sent) ? data.sent : []).filter(Boolean));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  /* ------------------------------ Toast / keys ----------------------------- */
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!withdrawTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !withdrawing) setWithdrawTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [withdrawTarget, withdrawing]);

  /* -------------------------------- Withdraw -------------------------------- */
  const confirmWithdraw = async () => {
    if (!withdrawTarget) return;
    setWithdrawing(true);
    try {
      const id = withdrawTarget._id || withdrawTarget.contractId;
      const res = await fetch(`/api/contracts/${encodeURIComponent(id)}/cancel`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't withdraw the request.");
      setToast({ kind: "success", message: data.message || "Request withdrawn. It's back in your drafts." });
      await fetchRequests(true);
    } catch (err: unknown) {
      setToast({ kind: "error", message: err instanceof Error ? err.message : "Couldn't withdraw the request." });
    } finally {
      setWithdrawing(false);
      setWithdrawTarget(null);
    }
  };

  /* ------------------------------ Derived data ----------------------------- */
  const list = tab === "inbox" ? received : sent;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) =>
      [c.contractTitle, c.companyName, c.partyB_Email].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [list, query]);
  const groups = useMemo(() => groupRequests(filtered, tab), [filtered, tab]);

  const waitingOnYou = useMemo(
    () => [...received, ...sent].filter((c) => c.contractStatus !== "locked" && c.contractStatus !== "draft" && isMyTurn(c)).length,
    [received, sent],
  );
  const inboxYours = received.filter((c) => c.contractStatus !== "locked" && isMyTurn(c)).length;
  const outboxYours = sent.filter((c) => c.contractStatus !== "locked" && c.contractStatus !== "draft" && isMyTurn(c)).length;

  const tabs = [
    { key: "inbox" as const, label: "Received", icon: Inbox, count: received.length, alert: inboxYours },
    { key: "outbox" as const, label: "Sent", icon: Send, count: sent.length, alert: outboxYours },
  ];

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
            <p
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-[0.3125rem] text-sm font-medium ${
                !loading && waitingOnYou > 0 ? "bg-hv-brand text-white" : "bg-hv-card text-hv-body"
              }`}
            >
              {!loading && waitingOnYou > 0 && <span className="size-1.5 rounded-full bg-white" />}
              {loading ? "Requests" : waitingOnYou > 0 ? `${waitingOnYou} waiting on you` : "You're all caught up"}
            </p>
            <h1 className="mt-4 text-[clamp(2rem,4.4vw,3.5rem)] font-normal leading-[1.05] tracking-[-0.05em] text-hv-ink">
              Requests <span className="text-hv-muted">to review and track.</span>
            </h1>
          </div>
          <button type="button" onClick={() => router.push("/dashboard/mycontracts/create-contract")} className={btnBrand}>
            <Plus className="size-4" />
            New contract
          </button>
        </header>

        {/* ---------- TABS + SEARCH ---------- */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="tablist" aria-label="Requests" className="flex w-full gap-1 overflow-x-auto rounded-full bg-hv-card p-1.5 [scrollbar-width:none] sm:w-auto">
            {tabs.map((t) => {
              const selected = tab === t.key;
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(t.key)}
                  className={`inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[15px] font-medium transition-colors sm:flex-none sm:gap-2 sm:px-4 ${focusRing} ${
                    selected ? "bg-hv-ink text-white" : "text-hv-sub hover:bg-hv-chip hover:text-hv-ink"
                  }`}
                >
                  <Icon className="size-4" />
                  {t.label}
                  <span className={`tabular-nums ${selected ? "text-white/60" : "text-hv-muted"}`}>{loading ? "–" : t.count}</span>
                  {!loading && t.alert > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-hv-brand px-1.5 text-xs font-semibold text-white">
                      {t.alert}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-80">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-hv-muted" />
            <input
              type="search"
              aria-label="Search requests"
              placeholder={tab === "inbox" ? "Search title or sender" : "Search title, company or email"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-[3.25rem] w-full rounded-full bg-hv-card pl-11 pr-11 text-[15px] text-hv-ink placeholder:text-hv-muted focus:outline-2 focus:outline-offset-0 focus:outline-hv-brand [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-hv-muted hover:bg-hv-chip hover:text-hv-ink"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </div>

        {/* ---------- CONTENT ---------- */}
        {loading ? (
          <Skeleton />
        ) : error ? (
          <StateMessage
            icon={<AlertTriangle className="size-7 text-hv-red" />}
            tint="bg-hv-red-soft"
            label="Error"
            title="Couldn't load requests."
            body={error}
            action={
              <button type="button" onClick={() => fetchRequests()} className={btnLine}>
                <RefreshCw className="size-4" /> Try again
              </button>
            }
          />
        ) : list.length === 0 ? (
          tab === "inbox" ? (
            <StateMessage
              icon={<Inbox className="size-7 text-hv-brand" />}
              tint="bg-hv-brand-soft"
              label="Received"
              title="No requests yet."
              body="When someone invites you to review a contract, it shows up here."
            />
          ) : (
            <StateMessage
              icon={<Send className="size-7 text-hv-brand" />}
              tint="bg-hv-brand-soft"
              label="Sent"
              title="Nothing sent out."
              body="Draft a contract and invite the other party. You can follow every reply from here."
              action={
                <button type="button" onClick={() => router.push("/dashboard/mycontracts/create-contract")} className={btnBrand}>
                  <Plus className="size-4" /> New contract
                </button>
              }
            />
          )
        ) : groups.length === 0 ? (
          <StateMessage
            icon={<Search className="size-7 text-hv-sub" />}
            tint="bg-hv-card"
            label="No results"
            title="Nothing matches."
            body={`No request matches “${query}”.`}
            action={
              <button type="button" onClick={() => setQuery("")} className={btnLine}>
                Clear search
              </button>
            }
          />
        ) : (
          <div className="space-y-12">
            {groups.map((g) => (
              <section key={g.key} aria-labelledby={`group-${g.key}`}>
                <header className="mb-5">
                  <h2 id={`group-${g.key}`} className="flex items-center gap-3 text-2xl font-medium tracking-[-0.03em] text-hv-ink">
                    {g.title}
                    <span
                      className={`rounded-full px-3 py-0.5 text-sm font-medium tracking-normal ${
                        g.key === "yours" ? "bg-hv-brand text-white" : "bg-hv-card text-hv-sub"
                      }`}
                    >
                      {g.items.length}
                    </span>
                  </h2>
                  <p className="mt-1 text-[15px] text-hv-sub">{g.description}</p>
                </header>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {g.items.map((c, i) => (
                    <div
                      key={c._id || c.contractId}
                      className="h-full motion-safe:animate-[hv-up_0.5s_cubic-bezier(0.22,0.61,0.36,1)_both]"
                      style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
                    >
                      <RequestCard contract={c} isOutbox={tab === "outbox"} onWithdraw={setWithdrawTarget} />
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* ---------- WITHDRAW DIALOG ---------- */}
      {withdrawTarget && (
        <div className="fixed inset-0 z-[60] grid place-items-center p-4">
          <div className="absolute inset-0 bg-hv-ink/50" onClick={() => !withdrawing && setWithdrawTarget(null)} />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="withdraw-title"
            aria-describedby="withdraw-body"
            className="relative w-full max-w-md rounded-[1.75rem] bg-hv-card p-7"
          >
            <h3 id="withdraw-title" className="text-2xl font-medium tracking-[-0.03em] text-hv-ink">
              Withdraw this request?
            </h3>
            <p id="withdraw-body" className="mt-2 text-[15px] leading-relaxed text-hv-sub">
              <span className="font-medium text-hv-ink">{withdrawTarget.contractTitle || "This contract"}</span> goes
              back to your drafts, and any agreements and signatures on it are cleared. You can send it again later.
            </p>
            <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                autoFocus
                disabled={withdrawing}
                onClick={() => setWithdrawTarget(null)}
                className={`${btnLine} disabled:opacity-50`}
              >
                Keep it
              </button>
              <button
                type="button"
                disabled={withdrawing}
                onClick={confirmWithdraw}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-red px-6 text-[0.9375rem] font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-70"
              >
                {withdrawing && <Loader2 className="size-4 animate-spin" />}
                Withdraw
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
      <div className={`grid size-16 place-items-center rounded-full ${tint === "bg-hv-card" ? "bg-hv-chip" : tint}`}>{icon}</div>
      <p className="mt-6 inline-flex rounded-full bg-hv-chip px-3.5 py-[0.3125rem] text-sm font-medium text-hv-body">{label}</p>
      <h3 className="mt-4 text-[clamp(1.75rem,3vw,2.25rem)] font-normal tracking-[-0.04em] text-hv-ink">{title}</h3>
      <p className="mt-2 max-w-md text-[1.0625rem] leading-relaxed text-hv-sub">{body}</p>
      {action && <div className="mt-7">{action}</div>}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-busy="true" aria-label="Loading requests">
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
          <div className="h-7 w-40 rounded-full bg-hv-chip" />
          <div className="h-16 rounded-2xl bg-hv-chip" />
          <div className="h-11 rounded-full bg-hv-chip" />
        </div>
      ))}
    </div>
  );
}
