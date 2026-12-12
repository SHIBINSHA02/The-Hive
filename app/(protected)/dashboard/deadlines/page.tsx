// app/(protected)/dashboard/deadlines/page.tsx
// Deadlines & payments: what's overdue, what's due soon and what comes later, as one dated timeline.
// Top: four numbers. Main: filter (all / payments / deadlines) + search, then the items grouped by when
// they're due: each group has a one-line summary and shows its items as ticket cards (amount, a bar for
// how late / how close, a perforated tear line, date + Remind). Side: active contracts and how much is paid.
// "Remind" opens the user's own email app with a ready-made message to the other party.
"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useUrlChoice, useUrlSearch } from "@/lib/useUrlState";
import { AlertTriangle, ArrowUpRight, CalendarCheck2, CreditCard, Flag, Mail, RefreshCw, Search, X } from "lucide-react";
import { PageShell, StickySide, btnLine, chip, focusRing, pageTitle, tile } from "@/components/contract/ui";
import { formatDate, initials } from "@/components/dashboard/contractStatus";

interface Item {
  key: string;
  kind: "payment" | "deadline";
  date: string;
  days: number;
  label: string;
  contractTitle: string;
  company: string;
  href: string;
  amount: string | null;
  value: number;
  email: string | null;
}

interface SideContract {
  _id: string;
  title: string;
  company: string;
  href: string;
  paid: string;
  total: string;
  paidPercent: number;
  next: string | null;
}

interface Data {
  currency: string;
  locale?: string;
  items: Item[];
  contracts: SideContract[];
  totals: { overdue: string | null; overdueCount: number; dueSoon: string | null; dueSoonCount: number; deadlinesSoon: number };
}

type Filter = "all" | "payment" | "deadline";

const GROUPS = [
  { key: "late", title: "Overdue", test: (d: number) => d < 0 },
  { key: "week", title: "This week", test: (d: number) => d >= 0 && d <= 7 },
  { key: "month", title: "Next 30 days", test: (d: number) => d > 7 && d <= 30 },
  { key: "later", title: "Later", test: (d: number) => d > 30 },
] as const;

// Colours per state: neutral, with brand blue for what's due this week. No red on the cards.
function toneFor(days: number) {
  if (days < 0) return { when: "font-medium text-hv-ink", bar: "bg-hv-ink", date: "text-hv-ink" };
  if (days <= 7) return { when: "font-medium text-hv-brand", bar: "bg-hv-brand", date: "text-hv-brand" };
  return { when: "text-hv-sub", bar: "bg-hv-muted", date: "text-hv-ink" };
}

// How full the time bar is: late items fill up over 90 days; upcoming ones fill as the date gets closer.
function barFill(days: number): number {
  if (days < 0) return Math.min(100, Math.max(8, (-days / 90) * 100));
  return Math.min(100, Math.max(4, ((30 - Math.min(days, 30)) / 30) * 100));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// A span of days in the unit people use: "5 days", "3 weeks", "9 months", "1 year".
function span(days: number): string {
  if (days < 14) return plural(days, "day");
  if (days < 60) return plural(Math.round(days / 7), "week");
  if (days < 365) return plural(Math.round(days / 30), "month");
  return plural(Math.round(days / 365), "year");
}

function whenText(days: number): string {
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days < 0) return `${span(-days)} overdue`;
  return `In ${span(days)}`;
}

function reminderHref(item: Item): string {
  const what =
    item.kind === "payment"
      ? `the payment "${item.label}" (${item.amount}) for "${item.contractTitle}"`
      : `the deadline for "${item.contractTitle}"`;
  const when = formatDate(item.date) ?? "";
  const subject = `Reminder: ${item.kind === "payment" ? "payment" : "deadline"} for ${item.contractTitle}`;
  const body =
    item.days < 0
      ? `Hi,\n\nA quick reminder that ${what} was due on ${when}. Could you let me know when we can expect it?\n\nThanks`
      : `Hi,\n\nA quick reminder that ${what} is due on ${when}.\n\nThanks`;
  return `mailto:${encodeURIComponent(item.email ?? "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// useSearchParams needs a Suspense boundary in the App Router.
export default function DeadlinesPage() {
  return (
    <Suspense fallback={null}>
      <Deadlines />
    </Suspense>
  );
}

// The filter and search live in the URL (?show=payments&q=tesla): they survive reloads, work with Back
// and can be shared. "All" and an empty search keep a clean URL.
const SHOW_TO_FILTER = { all: "all", payments: "payment", deadlines: "deadline" } as const;
const FILTER_TO_SHOW = { all: "all", payment: "payments", deadline: "deadlines" } as const;

function Deadlines() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [show, setShow] = useUrlChoice("show", "all", ["all", "payments", "deadlines"] as const);
  const filter: Filter = SHOW_TO_FILTER[show];
  const setFilter = (f: Filter) => setShow(FILTER_TO_SHOW[f]);
  const [query, setQuery] = useUrlSearch("q");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("/api/deadlines", { cache: "no-store" });
      if (!res.ok) throw new Error("We couldn't load your deadlines and payments.");
      setData(await res.json());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.items ?? []).filter(
      (i) =>
        (filter === "all" || i.kind === filter) &&
        (!q || `${i.label} ${i.contractTitle} ${i.company}`.toLowerCase().includes(q)),
    );
  }, [data, filter, query]);

  const counts = useMemo(
    () => ({
      all: data?.items.length ?? 0,
      payment: data?.items.filter((i) => i.kind === "payment").length ?? 0,
      deadline: data?.items.filter((i) => i.kind === "deadline").length ?? 0,
    }),
    [data],
  );

  const t = data?.totals;
  const money = (n: number) => {
    try {
      return new Intl.NumberFormat(data?.locale, { style: "currency", currency: data?.currency || "INR", maximumFractionDigits: 0 }).format(n);
    } catch {
      return String(Math.round(n));
    }
  };
  const next = data?.items.find((i) => i.days >= 0);

  return (
    <PageShell>
      {/* ---------- HEADER ---------- */}
      <header>
        <p className={chip}>{loading ? "Deadlines & payments" : plural(counts.all, "item")}</p>
        <h1 className={`mt-4 ${pageTitle}`}>
          What&apos;s due, <span className="text-hv-muted">and when.</span>
        </h1>
      </header>

      {loading ? (
        <Skeleton />
      ) : error || !data || !t ? (
        <section className={`${tile} flex flex-col items-center py-10 sm:py-14 text-center`}>
          <div className="grid size-14 place-items-center rounded-full bg-hv-red-soft">
            <AlertTriangle className="size-6 text-hv-red" />
          </div>
          <h2 className="mt-5 text-2xl font-normal tracking-[-0.04em] text-hv-ink">Couldn&apos;t load this page.</h2>
          <p className="mt-1 text-[15px] text-hv-sub">{error || "Please try again."}</p>
          <button type="button" onClick={load} className={`${btnLine} mt-6`}>
            <RefreshCw className="size-4" /> Try again
          </button>
        </section>
      ) : (
        <>
          {/* ---------- NUMBERS ---------- */}
          <div className="-mx-1 flex gap-2 px-1 hv-scroll-x sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-3 sm:px-0 xl:grid-cols-4">
            <Stat
              label="Overdue"
              value={t.overdueCount > 0 ? t.overdue : "Nothing"}
              note={t.overdueCount > 0 ? `${plural(t.overdueCount, "payment")} overdue` : "All payments on time"}
              noteTone={t.overdueCount > 0 ? "text-hv-red" : "text-hv-green"}
            />
            <Stat
              label="Due in the next 30 days"
              value={t.dueSoonCount > 0 ? t.dueSoon : "Nothing"}
              note={t.dueSoonCount > 0 ? plural(t.dueSoonCount, "payment") : "No payments coming up"}
            />
            <Stat
              label="Deadlines in the next 30 days"
              value={String(t.deadlinesSoon)}
              note={t.deadlinesSoon === 1 ? "contract ends" : "contracts end"}
            />
            <Stat
              label="Next up"
              value={next ? (formatDate(next.date)?.replace(/,\s*\d{4}$/, "") ?? "—") : "—"}
              note={next ? `${next.label} · ${next.contractTitle}` : "Nothing scheduled"}
            />
          </div>

          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
            {/* ---------- TIMELINE ---------- */}
            <div className="min-w-0 space-y-6">
              {/* Filter and search stay pinned at the top while the list scrolls (wide screens). */}
              <div
                className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between xl:sticky xl:-top-8 xl:z-20 xl:-mt-3 xl:py-3"
                style={{ backgroundColor: "var(--hv-chip)" }}
              >
                <div role="group" aria-label="Show" className="flex w-full gap-1 rounded-full bg-hv-card p-1.5 hv-scroll-x lg:w-auto">
                  {(
                    [
                      { key: "all", label: "All" },
                      { key: "payment", label: "Payments" },
                      { key: "deadline", label: "Deadlines" },
                    ] as const
                  ).map((f) => {
                    const selected = filter === f.key;
                    return (
                      <button
                        key={f.key}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setFilter(f.key)}
                        className={`inline-flex h-10 flex-1 shrink-0 snap-start items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[15px] font-medium transition-colors sm:gap-2 sm:px-4 lg:flex-none ${focusRing} ${
                          selected ? "bg-hv-ink text-white" : "text-hv-sub hover:bg-hv-chip hover:text-hv-ink"
                        }`}
                      >
                        {f.label}
                        <span className={`tabular-nums ${selected ? "text-white/60" : "text-hv-muted"}`}>{counts[f.key]}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="relative lg:w-80">
                  <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-hv-muted" />
                  <input
                    type="search"
                    aria-label="Search deadlines and payments"
                    placeholder="Search contract or company"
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

              {items.length === 0 ? (
                <section className={`${tile} flex flex-col items-center py-10 sm:py-16 text-center`}>
                  <CalendarCheck2 className="size-8 text-hv-green" />
                  <h2 className="mt-4 text-xl font-medium tracking-[-0.03em] text-hv-ink">
                    {counts.all === 0 ? "Nothing due." : "No matches."}
                  </h2>
                  <p className="mt-1 max-w-sm text-[15px] text-hv-sub">
                    {counts.all === 0
                      ? "Payments and deadlines from your running contracts will show up here."
                      : "Try another search or filter."}
                  </p>
                </section>
              ) : (
                GROUPS.map((g) => {
                  const inGroup = items.filter((i) => g.test(i.days));
                  if (inGroup.length === 0) return null;
                  const late = g.key === "late";
                  const sum = inGroup.reduce((n, i) => n + (i.value || 0), 0);
                  const payments = inGroup.filter((i) => i.kind === "payment").length;
                  const contractsInGroup = new Set(inGroup.map((i) => i.href)).size;
                  const extreme = late ? Math.min(...inGroup.map((i) => i.days)) : null;
                  const summary = [
                    payments > 0 && sum > 0 ? `${money(sum)} across ${plural(contractsInGroup, "contract")}` : plural(contractsInGroup, "contract"),
                    extreme !== null ? `oldest ${span(-extreme)} overdue` : null,
                  ].filter(Boolean);
                  return (
                    <section key={g.key} aria-labelledby={`group-${g.key}`}>
                      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h2 id={`group-${g.key}`} className="text-2xl font-normal tracking-[-0.04em] text-hv-ink">
                          {g.title}
                        </h2>
                        <p className="text-[15px] text-hv-sub">{summary.join(" · ")}</p>
                      </div>
                      <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                        {inGroup.map((item) => (
                          <Ticket key={item.key} item={item} />
                        ))}
                      </ul>
                    </section>
                  );
                })
              )}
            </div>

            {/* ---------- ACTIVE CONTRACTS ---------- */}
            {/* Scrolls with the page, then stays put once its end is in view. */}
            <StickySide className={`${tile} xl:sticky`}>
              <h2 className="text-xl font-medium tracking-[-0.03em] text-hv-ink">Active contracts</h2>
              {data.contracts.length === 0 ? (
                <p className="mt-3 text-[15px] text-hv-sub">No contracts with payments in progress.</p>
              ) : (
                <ul className="mt-3">
                  {data.contracts.map((c) => (
                    <li key={c._id} className="border-t border-hv-line first:border-t-0">
                      <Link href={c.href} className={`group -mx-3 block rounded-2xl px-3 py-4 transition-colors hover:bg-hv-chip ${focusRing}`}>
                        <span className="flex items-start justify-between gap-3">
                          <span className="min-w-0">
                            <span className="block break-words text-[15px] font-medium text-hv-ink">{c.title}</span>
                            <span className="block break-words text-sm text-hv-sub">
                              {c.company}
                              {c.next ? ` · next ${formatDate(c.next)?.replace(/,\s*\d{4}$/, "")}` : ""}
                            </span>
                          </span>
                          <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-hv-muted transition-colors group-hover:text-hv-ink" />
                        </span>
                        <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-hv-chip group-hover:bg-white">
                          <span
                            className={`block h-full rounded-full ${c.paidPercent === 100 ? "bg-hv-green" : "bg-hv-brand"}`}
                            style={{ width: `${c.paidPercent}%` }}
                          />
                        </span>
                        <span className="mt-2 block text-sm text-hv-sub">
                          <span className="font-medium text-hv-ink">{c.paid}</span> paid of {c.total}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </StickySide>
          </div>
        </>
      )}
    </PageShell>
  );
}

function Stat({ label, value, note, noteTone = "text-hv-muted" }: { label: string; value: string | null; note: string; noteTone?: string }) {
  return (
    <div className="w-[68%] min-w-[11rem] shrink-0 snap-start rounded-2xl bg-hv-card p-4 sm:w-auto sm:min-w-0 sm:rounded-3xl sm:p-6">
      <p className="text-[13px] leading-snug text-hv-sub sm:text-[15px]">{label}</p>
      <p className="mt-1 break-words text-2xl font-normal leading-tight tracking-[-0.04em] tabular-nums text-hv-ink sm:mt-2 sm:text-[clamp(1.75rem,2.6vw,2.25rem)] sm:tracking-[-0.045em]">
        {value ?? "—"}
      </p>
      <p className={`mt-0.5 break-words text-[13px] sm:mt-1 sm:text-sm ${noteTone}`}>
        {note}
      </p>
    </div>
  );
}

function Ticket({ item }: { item: Item }) {
  const tone = toneFor(item.days);
  const isPayment = item.kind === "payment";
  const Icon = isPayment ? CreditCard : Flag;
  const due = formatDate(item.date);

  return (
    <li className="relative flex flex-col rounded-3xl bg-hv-card">
      {/* Body: links to the contract */}
      <Link href={item.href} className={`group block rounded-t-3xl p-4 sm:p-6 sm:pb-5 ${focusRing}`}>
        <span className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-sm text-hv-sub">
            <span className="grid size-7 place-items-center rounded-full bg-hv-chip text-hv-ink">
              <Icon className="size-3.5" />
            </span>
            {isPayment ? "Payment" : "Deadline"}
          </span>
          <span className={`text-sm ${tone.when}`}>{whenText(item.days)}</span>
        </span>

        <span className="mt-5 block break-words text-[clamp(1.75rem,2.4vw,2.25rem)] font-normal leading-tight tracking-[-0.045em] tabular-nums text-hv-ink">
          {isPayment ? item.amount : "Contract ends"}
        </span>
        <span className="mt-1 block break-words text-[15px] font-medium text-hv-ink">
          {isPayment ? item.label : item.contractTitle}
        </span>

        <span className="mt-4 flex items-center gap-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-hv-ink text-[0.6875rem] font-semibold text-white">
            {initials(item.company)}
          </span>
          <span className="min-w-0 break-words text-sm text-hv-sub">
            {isPayment ? `${item.contractTitle} · ${item.company}` : item.company}
          </span>
          <ArrowUpRight className="ml-auto size-4 shrink-0 text-hv-muted transition-colors group-hover:text-hv-ink" />
        </span>

        {/* Time bar: how late, or how close */}
        <span className="mt-5 block h-1.5 overflow-hidden rounded-full bg-hv-chip" aria-hidden>
          <span className={`block h-full rounded-full ${tone.bar}`} style={{ width: `${barFill(item.days)}%` }} />
        </span>
      </Link>

      {/* Perforation: a dashed tear line with notches cut out of both edges (page colour) */}
      <div className="relative mx-4 border-t-2 sm:mx-6 border-dashed border-hv-line" aria-hidden>
        <span className="absolute -left-9 -top-3 size-6 rounded-full bg-hv-chip" />
        <span className="absolute -right-9 -top-3 size-6 rounded-full bg-hv-chip" />
      </div>

      {/* Stub: date + reminder */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
        <span className="text-sm text-hv-sub">
          {item.days < 0 ? "Was due" : "Due"} <span className={`font-medium ${tone.date}`}>{due}</span>
        </span>
        {item.email ? (
          <a
            href={reminderHref(item)}
            title={`Email a reminder to ${item.email}`}
            className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors ${focusRing} ${
              item.days < 0
                ? "bg-hv-brand text-white hover:bg-hv-brand-deep"
                : "bg-hv-card text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] hover:shadow-[inset_0_0_0_1px_var(--hv-ink)]"
            }`}
          >
            <Mail className="size-4" />
            Remind
          </a>
        ) : (
          <span className="text-xs text-hv-muted">No email on file</span>
        )}
      </div>
    </li>
  );
}

function Skeleton() {
  const line = "rounded-full bg-hv-chip";
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading">
      <div className="-mx-1 flex gap-2 px-1 hv-scroll-x sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-3 sm:px-0 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="w-[68%] min-w-[11rem] shrink-0 rounded-2xl bg-hv-card p-4 sm:w-auto sm:min-w-0 sm:rounded-3xl sm:p-6">
            <div className={`h-4 w-20 max-w-full sm:w-24 ${line}`} />
            <div className={`mt-3 h-6 w-24 max-w-full sm:mt-4 sm:h-8 sm:w-32 ${line}`} />
            <div className={`mt-2 h-3 w-16 max-w-full sm:mt-3 sm:w-20 ${line}`} />
          </div>
        ))}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <div className="h-[3.25rem] w-80 max-w-full rounded-full bg-hv-card" />
          <div className="h-7 w-48 rounded-full bg-hv-card" />
          <div className="grid gap-3 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className={`${tile} space-y-4`}>
                <div className="flex justify-between">
                  <div className={`h-6 w-24 ${line}`} />
                  <div className={`h-6 w-28 ${line}`} />
                </div>
                <div className={`h-9 w-40 ${line}`} />
                <div className={`h-4 w-2/3 ${line}`} />
                <div className={`h-1.5 w-full ${line}`} />
                <div className="flex justify-between pt-4">
                  <div className={`h-4 w-32 ${line}`} />
                  <div className={`h-9 w-24 ${line}`} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className={`${tile} h-72`} />
      </div>
    </div>
  );
}
