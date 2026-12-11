// app/(protected)/dashboard/page.tsx
// Overview, top to bottom: a compact header (date, greeting, actions, three number tiles); what needs you; coming up + money; contracts by stage;
// recently updated + shortcuts. One request to /api/overview.
// Same soft-tile look as My contracts / Requests (.hive-site colours, landing fonts).
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, ArrowUpRight, CalendarClock, FilePlus2, Inbox, Plus, RefreshCw, ScanSearch } from "lucide-react";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";
import { STAGES, formatDate, timeAgo } from "@/components/dashboard/contractStatus";

interface OverviewData {
  fullName: string | null;
  attention: { key: string; title: string; company: string; reason: string; href: string }[];
  upcoming: { key: string; date: string; title: string; detail: string; href: string }[];
  ratesDate?: string | null;
  money: { currency: string; contracts: number; total: string; paid: string; outstanding: string; paidPercent: number }[];
  stages: { key: string; label: string; count: number }[];
  recent: { _id: string; title: string; company: string; status: string; updatedAt: string | null; href: string }[];
}

const SHORTCUTS = [
  { href: "/dashboard/mycontracts/create-contract", icon: FilePlus2, title: "New contract", text: "Draft one from a template" },
  { href: "/dashboard/other", icon: ScanSearch, title: "Analyze a contract", text: "Upload a file, spot risky clauses" },
  { href: "/dashboard/requests", icon: Inbox, title: "Requests", text: "Review what others sent you" },
  { href: "/dashboard/deadlines", icon: CalendarClock, title: "Deadlines & payments", text: "What's due, what's overdue, reminders" },
];

const stageColour = (key: string) => STAGES.find((s) => s.key === key)?.dot ?? "bg-hv-muted";

const ATTENTION_LIMIT = 4;
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-brand";
const btnLine = `inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-card px-6 text-[0.9375rem] font-medium tracking-[-0.01em] text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--hv-ink)] ${focusRing}`;

const shortDate = (iso: string) => formatDate(iso)?.replace(/,\s*\d{4}$/, "") ?? "";

function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);
  // Set after mount so the server render and the browser agree. The banner only shows once the overview
  // has loaded, so the greeting, name and summary all appear together.
  const [greeting, setGreeting] = useState("Hello");
  const [today, setToday] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("/api/overview");
      if (!res.ok) throw new Error("We couldn't load your overview.");
      setData(await res.json());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const now = new Date();
    setGreeting(greetingFor(now.getHours()));
    setToday(now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }));
    load();
  }, [load]);

  const attention = data?.attention ?? [];
  const shown = showAll ? attention : attention.slice(0, ATTENTION_LIMIT);
  const [mainMoney, ...otherMoney] = data?.money ?? [];
  const inProgress = data?.stages.find((s) => s.key === "active")?.count ?? 0;

  return (
    <div
      className={`hive-site ${hiveFontVars} -mx-6 -mb-6 min-h-[calc(100%+1.5rem)] md:-mx-8 md:-mb-8 md:-mt-8 md:min-h-[calc(100%+4rem)]`}
      style={{ backgroundColor: "var(--hv-chip)" }}
    >
      <div className="mx-auto w-full max-w-[100rem] space-y-3 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        {/* Header: placeholder until the overview has loaded, then it appears together with the rest. */}
        {loading ? (
          <HeroSkeleton />
        ) : (
          <Hero
            greeting={greeting}
            today={today}
            name={data?.fullName ?? null}
            needsYou={data ? attention.length : null}
            inProgress={data ? inProgress : null}
            outstanding={mainMoney?.outstanding ?? null}
          />
        )}

        {loading ? (
          <Skeleton />
        ) : error || !data ? (
          <section className="flex flex-col items-center rounded-[1.75rem] bg-hv-card px-6 py-14 text-center">
            <div className="grid size-14 place-items-center rounded-full bg-hv-red-soft">
              <AlertTriangle className="size-6 text-hv-red" />
            </div>
            <h2 className="mt-5 text-2xl font-normal tracking-[-0.04em] text-hv-ink">Couldn&apos;t load your overview.</h2>
            <p className="mt-1 text-[15px] text-hv-sub">{error || "Please try again."}</p>
            <button type="button" onClick={load} className={`${btnLine} mt-6`}>
              <RefreshCw className="size-4" /> Try again
            </button>
          </section>
        ) : (
          <div className="space-y-3">
            {/* ---------- NEEDS YOU (full width) ---------- */}
            <section aria-labelledby="needs-you" className="rounded-[1.75rem] bg-hv-card px-6 py-6 sm:px-8">
              <h2 id="needs-you" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
                Needs you{attention.length > 0 && <span className="font-normal text-hv-muted"> ({attention.length})</span>}
              </h2>

              {attention.length === 0 ? (
                <p className="mt-3 text-[15px] text-hv-sub">Nothing right now. You&apos;re all caught up.</p>
              ) : (
                <>
                  <ul className="mt-3">
                    {shown.map((item) => (
                      <li key={item.key} className="border-t border-hv-line first:border-t-0">
                        <Link
                          href={item.href}
                          className={`group -mx-3 flex items-center gap-4 rounded-xl px-3 py-4 transition-colors hover:bg-hv-chip ${focusRing}`}
                        >
                          <span className="min-w-0 flex-1 truncate text-[15px] text-hv-ink">
                            <span className="font-medium">{item.title}</span>
                            <span className="text-hv-muted"> · {item.company}</span>
                          </span>
                          <span className="hidden shrink-0 text-[15px] text-hv-sub sm:block">{item.reason}</span>
                          <ArrowRight className="size-4 shrink-0 text-hv-muted transition group-hover:translate-x-0.5 group-hover:text-hv-brand" />
                        </Link>
                        <p className="-mt-3 pb-3 text-sm text-hv-sub sm:hidden">{item.reason}</p>
                      </li>
                    ))}
                  </ul>
                  {attention.length > ATTENTION_LIMIT && (
                    <button
                      type="button"
                      onClick={() => setShowAll((v) => !v)}
                      className={`-ml-3 mt-2 rounded-full px-3 py-1.5 text-sm font-medium text-hv-brand hover:bg-hv-brand-soft ${focusRing}`}
                    >
                      {showAll ? "Show fewer" : `Show all ${attention.length}`}
                    </button>
                  )}
                </>
              )}
            </section>

            {/* ---------- COMING UP + MONEY (equal halves) ---------- */}
            <div className={`grid gap-3 ${mainMoney ? "md:grid-cols-2" : ""}`}>
              <section aria-labelledby="coming-up" className="rounded-[1.75rem] bg-hv-card px-6 py-6 sm:px-8">
                <h2 id="coming-up" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
                  Coming up
                </h2>
                {data.upcoming.length === 0 ? (
                  <p className="mt-3 text-[15px] text-hv-sub">Nothing due in the next 30 days.</p>
                ) : (
                  <ul className="mt-3">
                    {data.upcoming.map((u) => (
                      <li key={u.key} className="border-t border-hv-line first:border-t-0">
                        <Link
                          href={u.href}
                          className={`-mx-3 flex items-baseline gap-4 rounded-xl px-3 py-3.5 transition-colors hover:bg-hv-chip ${focusRing}`}
                        >
                          <span className="w-14 shrink-0 text-[15px] tabular-nums text-hv-sub">{shortDate(u.date)}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] text-hv-ink">{u.title}</span>
                            <span className="block truncate text-sm text-hv-muted">{u.detail}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {mainMoney && (
                <section aria-labelledby="money" className="flex flex-col rounded-[1.75rem] bg-hv-card px-6 py-6 sm:px-8">
                  <h2 id="money" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
                    Money
                  </h2>
                  <p className="mt-6 text-[clamp(2rem,3.5vw,2.75rem)] font-normal leading-none tracking-[-0.045em] text-hv-ink">
                    {mainMoney.paid}
                  </p>
                  <p className="mt-2 text-[15px] text-hv-sub">paid of {mainMoney.total}</p>
                  <div
                    className="mt-5 h-1.5 overflow-hidden rounded-full bg-hv-chip"
                    role="progressbar"
                    aria-valuenow={mainMoney.paidPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Paid so far"
                  >
                    <div className="h-full rounded-full bg-hv-brand" style={{ width: `${mainMoney.paidPercent}%` }} />
                  </div>
                  <p className="mt-3 text-[15px] text-hv-sub">
                    <span className="text-hv-ink">{mainMoney.outstanding}</span> outstanding
                  </p>
                  <p className="mt-auto pt-5 text-sm text-hv-muted">
                    {otherMoney.length > 0
                      ? `Also ${otherMoney.map((m) => `${m.paid} of ${m.total}`).join(" and ")} in other currencies. `
                      : data.ratesDate
                        ? `All contracts in ${mainMoney.currency}, at today's rates. `
                        : ""}
                    <Link href="/dashboard/settings" className="text-hv-brand hover:underline">
                      Change currency
                    </Link>
                  </p>
                </section>
              )}
            </div>

            {/* ---------- CONTRACTS BY STAGE (full width) ---------- */}
            {data.stages.length > 0 && (
              <section aria-labelledby="by-stage" className="rounded-[1.75rem] bg-hv-card px-6 py-6 sm:px-8">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 id="by-stage" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
                    Your contracts
                    <span className="font-normal text-hv-muted"> ({data.stages.reduce((n, s) => n + s.count, 0)})</span>
                  </h2>
                  <TileLink href="/dashboard/mycontracts">View all</TileLink>
                </div>
                <div className="mt-5 flex h-2.5 gap-1 overflow-hidden rounded-full" aria-hidden>
                  {data.stages.map((s) => (
                    <span key={s.key} className={`h-full rounded-full ${stageColour(s.key)}`} style={{ flexGrow: s.count }} />
                  ))}
                </div>
                <ul className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
                  {data.stages.map((s) => (
                    <li key={s.key} className="flex items-center gap-2.5 text-[15px]">
                      <span className={`size-2 rounded-full ${stageColour(s.key)}`} />
                      <span className="text-hv-sub">{s.label}</span>
                      <span className="font-medium tabular-nums text-hv-ink">{s.count}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* ---------- RECENTLY UPDATED + SHORTCUTS (equal halves) ---------- */}
            <div className={`grid gap-3 ${data.recent.length > 0 ? "md:grid-cols-2" : ""}`}>
              {data.recent.length > 0 && (
                <section aria-labelledby="recent" className="rounded-[1.75rem] bg-hv-card px-6 py-6 sm:px-8">
                  <h2 id="recent" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
                    Recently updated
                  </h2>
                  <ul className="mt-3">
                    {data.recent.map((c) => {
                      const updated = timeAgo(c.updatedAt);
                      return (
                        <li key={c._id} className="border-t border-hv-line first:border-t-0">
                          <Link
                            href={c.href}
                            className={`group -mx-3 flex items-center gap-4 rounded-xl px-3 py-3.5 transition-colors hover:bg-hv-chip ${focusRing}`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[15px] text-hv-ink">{c.title}</span>
                              <span className="block truncate text-sm text-hv-muted">
                                {c.company} · {c.status}
                              </span>
                            </span>
                            {updated && <span className="shrink-0 text-sm text-hv-muted">{updated}</span>}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              <section aria-labelledby="shortcuts" className="rounded-[1.75rem] bg-hv-card px-6 py-6 sm:px-8">
                <h2 id="shortcuts" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
                  Shortcuts
                </h2>
                <ul className={`mt-4 grid gap-2 ${data.recent.length > 0 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
                  {SHORTCUTS.map(({ href, icon: Icon, title, text }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        className={`group flex h-full flex-col gap-3 rounded-2xl bg-hv-chip p-4 transition-colors hover:bg-hv-brand-soft ${focusRing}`}
                      >
                        <span className="flex items-center justify-between">
                          <span className="grid size-9 place-items-center rounded-full bg-white text-hv-ink transition-colors group-hover:text-hv-brand">
                            <Icon className="size-[18px]" />
                          </span>
                          <ArrowUpRight className="size-4 text-hv-muted transition group-hover:text-hv-brand" />
                        </span>
                        <span>
                          <span className="block text-[15px] font-medium text-hv-ink">{title}</span>
                          <span className="mt-0.5 block text-sm text-hv-sub">{text}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function TileLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium text-hv-sub transition-colors hover:bg-hv-chip hover:text-hv-ink ${focusRing}`}
    >
      {children}
      <ArrowRight className="size-3.5" />
    </Link>
  );
}

function Skeleton() {
  const tile = "animate-pulse rounded-[1.75rem] bg-hv-card px-6 py-6 sm:px-8";
  const line = "rounded-full bg-hv-chip";
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading overview">
      <div className={tile}>
        <div className={`h-5 w-32 ${line}`} />
        <div className="mt-6 space-y-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex justify-between gap-6">
              <div className={`h-4 w-1/2 ${line}`} />
              <div className={`h-4 w-32 ${line}`} />
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className={tile}>
            <div className={`h-5 w-28 ${line}`} />
            <div className="mt-6 space-y-5">
              <div className={`h-4 w-3/4 ${line}`} />
              <div className={`h-4 w-1/2 ${line}`} />
              <div className={`h-4 w-2/3 ${line}`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------- Header --------------------------------- */
// A calm white header: date and greeting on the left, the two actions on the right, and three small
// number tiles underneath that link to where each number comes from.

const heroBtnInk = `inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-brand px-6 text-[0.9375rem] font-medium tracking-[-0.01em] text-white transition-colors hover:bg-hv-brand-deep ${focusRing}`;

function Hero({
  greeting,
  today,
  name,
  needsYou,
  inProgress,
  outstanding,
}: {
  greeting: string;
  today: string;
  name: string | null;
  needsYou: number | null;
  inProgress: number | null;
  outstanding: string | null;
}) {
  const figures = [
    needsYou !== null && { value: String(needsYou), label: needsYou === 1 ? "Needs you" : "Need you", href: "#needs-you" },
    inProgress !== null && { value: String(inProgress), label: "In progress", href: "/dashboard/mycontracts?stage=active" },
    outstanding && { value: outstanding, label: "Outstanding", href: "/dashboard/deadlines" },
  ].filter(Boolean) as { value: string; label: string; href: string }[];

  return (
    <header className="hv-fade rounded-[1.75rem] bg-hv-card p-6 sm:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {today && <p className="text-[15px] text-hv-sub">{today}</p>}
          <h1 className="mt-1 text-[clamp(1.75rem,3vw,2.5rem)] font-normal leading-[1.1] tracking-[-0.045em] text-hv-ink">
            {greeting}
            {name ? `, ${name}` : ""}
          </h1>
        </div>
        <div className="flex gap-2">
          <Link href="/dashboard/mycontracts" className={`${btnLine} flex-1 sm:flex-none`}>
            My contracts
          </Link>
          <Link
            href="/dashboard/mycontracts/create-contract"
            aria-label="New contract"
            className={`${heroBtnInk} flex-1 gap-2.5 pl-2 pr-5 sm:flex-none`}
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-hv-brand">
              <Plus className="size-4" strokeWidth={2.5} />
            </span>
            New<span className="hidden sm:inline">&nbsp;contract</span>
          </Link>
        </div>
      </div>

      {figures.length > 0 && (
        <ul className="mt-5 grid grid-cols-2 gap-2 sm:mt-6 sm:grid-cols-3 sm:gap-3">
          {figures.map((f, i) => (
            <li key={f.label} className={figures.length % 2 === 1 && i === figures.length - 1 ? "col-span-2 sm:col-span-1" : undefined}>
              <Link
                href={f.href}
                className={`group flex h-full items-center justify-between gap-3 rounded-2xl bg-hv-chip px-4 py-3 transition-colors hover:bg-hv-brand-soft sm:gap-4 sm:px-5 sm:py-4 ${focusRing}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-xl font-medium tracking-[-0.04em] text-hv-ink tabular-nums sm:text-2xl">{f.value}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-hv-sub sm:text-sm">{f.label}</span>
                </span>
                <ArrowRight className="hidden size-4 shrink-0 text-hv-muted transition group-hover:translate-x-0.5 group-hover:text-hv-brand sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

function HeroSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-pulse rounded-[1.75rem] bg-hv-card p-6 sm:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-3">
          <div className="h-4 w-40 rounded-full bg-hv-chip" />
          <div className="h-9 w-72 max-w-full rounded-xl bg-hv-chip" />
        </div>
        <div className="flex gap-2">
          <div className="h-12 w-36 rounded-full bg-hv-chip" />
          <div className="h-12 w-40 rounded-full bg-hv-chip" />
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:mt-6 sm:grid-cols-3 sm:gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`h-16 rounded-2xl bg-hv-chip sm:h-[4.75rem] ${i === 2 ? "col-span-2 sm:col-span-1" : ""}`} />
        ))}
      </div>
    </div>
  );
}
