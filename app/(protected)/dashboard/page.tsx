// app/(protected)/dashboard/page.tsx
// Overview, top to bottom: a landing-style blue banner (date, greeting, summary, actions, key numbers); what needs you; coming up + money; contracts by stage;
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
  money: { currency: string; contracts: number; total: string; paid: string; outstanding: string; outstandingShort: string; paidPercent: number }[];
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
  const totalContracts = data?.stages.reduce((n, s) => n + s.count, 0) ?? 0;
  const inProgress = data?.stages.find((s) => s.key === "active")?.count ?? 0;

  return (
    <div
      className={`hive-site ${hiveFontVars} -mx-6 -mb-6 min-h-[calc(100%+1.5rem)] md:-mx-8 md:-mb-8 md:-mt-8 md:min-h-[calc(100%+4rem)]`}
      style={{ backgroundColor: "var(--hv-chip)" }}
    >
      <div className="mx-auto w-full max-w-[100rem] space-y-3 px-3 py-4 sm:px-6 sm:py-6 lg:px-10 lg:py-10">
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
            total={data ? totalContracts : null}
            outstanding={mainMoney?.outstandingShort ?? null}
            outstandingLabel={otherMoney.length > 0 ? `Outstanding in ${mainMoney.currency}` : "Outstanding"}
          />
        )}

        {loading ? (
          <Skeleton />
        ) : error || !data ? (
          <section className="flex flex-col items-center rounded-[1.75rem] bg-hv-card px-4 py-10 text-center sm:px-6 sm:py-14">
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
            <section aria-labelledby="needs-you" className="rounded-[1.75rem] bg-hv-card p-4 sm:px-8 sm:py-6">
              <h2 id="needs-you" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
                Needs you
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
                          <span className="min-w-0 flex-1 break-words text-[15px] text-hv-ink md:truncate">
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
              <section aria-labelledby="coming-up" className="rounded-[1.75rem] bg-hv-card p-4 sm:px-8 sm:py-6">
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
                            <span className="block break-words text-[15px] text-hv-ink">{u.title}</span>
                            <span className="block break-words text-sm text-hv-muted">{u.detail}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {mainMoney && (
                <section aria-labelledby="money" className="flex flex-col rounded-[1.75rem] bg-hv-card p-4 sm:px-8 sm:py-6">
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
                      ? `Also ${otherMoney.map((m) => `${m.paid} paid of ${m.total}`).join(", ")} in other currencies. `
                      : data.ratesDate
                        ? `Converted to ${mainMoney.currency} at ${shortDate(data.ratesDate)} rates. `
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
              <section aria-labelledby="by-stage" className="rounded-[1.75rem] bg-hv-card p-4 sm:px-8 sm:py-6">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 id="by-stage" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
                    Your contracts
                    <span className="font-normal text-hv-muted"> ({totalContracts})</span>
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
                <section aria-labelledby="recent" className="rounded-[1.75rem] bg-hv-card p-4 sm:px-8 sm:py-6">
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
                              <span className="block break-words text-[15px] text-hv-ink">{c.title}</span>
                              <span className="block break-words text-sm text-hv-muted">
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

              <section aria-labelledby="shortcuts" className="rounded-[1.75rem] bg-hv-card p-4 sm:px-8 sm:py-6">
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
  const tile = "animate-pulse rounded-[1.75rem] bg-hv-card p-4 sm:px-8 sm:py-6";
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
// Landing-style banner on the logo blue, like the site's own hero: a meta line, a large greeting with a
// one-sentence summary and the two actions, then a white rule and the key numbers, each linking to its source.

const focusRingWhite = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const heroBtn = `group inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[0.9375rem] font-medium tracking-[-0.01em] transition-colors sm:px-6 ${focusRingWhite}`;

function summaryFor(needsYou: number, total: number): string {
  if (total === 0) return "Draft your first contract, or upload one to check it for risky clauses.";
  if (needsYou === 0) return "You're all caught up. Nothing is waiting on you right now.";
  return needsYou === 1 ? "One thing is waiting on you today." : `${needsYou} things are waiting on you today.`;
}

function Hero({
  greeting,
  today,
  name,
  needsYou,
  inProgress,
  total,
  outstanding,
  outstandingLabel,
}: {
  greeting: string;
  today: string;
  name: string | null;
  needsYou: number | null;
  inProgress: number | null;
  total: number | null;
  outstanding: string | null;
  outstandingLabel: string;
}) {
  const figures = [
    needsYou !== null && { value: String(needsYou), label: needsYou === 1 ? "Needs you" : "Need you", href: "#needs-you" },
    inProgress !== null && { value: String(inProgress), label: "In progress", href: "/dashboard/mycontracts?stage=active" },
    outstanding && { value: outstanding, label: outstandingLabel, href: "/dashboard/deadlines" },
  ].filter(Boolean) as { value: string; label: string; href: string }[];

  return (
    <header className="hv-fade rounded-[1.75rem] bg-hv-brand p-5 text-white sm:p-8 lg:p-10">
      <div className="flex items-center justify-between gap-6 border-b border-white/25 pb-4 text-[15px] text-white/80">
        <p>{today || "Overview"}</p>
        {total !== null && total > 0 && (
          <p className="shrink-0 tabular-nums">
            {total} {total === 1 ? "contract" : "contracts"}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-8 pt-10 sm:pt-14 lg:flex-row lg:items-end lg:justify-between lg:gap-12 lg:pt-20">
        <div className="min-w-0">
          <h1 className="break-words text-[clamp(2.5rem,5.5vw,5rem)] font-semibold leading-[0.98] tracking-[-0.055em]">
            {greeting}
            {name && (
              <>
                , <span className="block">{name}</span>
              </>
            )}
          </h1>
          {needsYou !== null && total !== null && (
            <p className="hv-lead mt-5 max-w-xl text-white/80">{summaryFor(needsYou, total)}</p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Link
            href="/dashboard/mycontracts/create-contract"
            className={`${heroBtn} flex-1 bg-white text-hv-ink hover:bg-hv-ink hover:text-white sm:flex-none`}
          >
            <Plus className="size-4" strokeWidth={2.5} />
            New contract
          </Link>
          <Link
            href="/dashboard/mycontracts"
            className={`${heroBtn} flex-1 border border-white/60 text-white hover:border-white hover:bg-white hover:text-hv-ink sm:flex-none`}
          >
            My contracts
          </Link>
        </div>
      </div>

      {figures.length > 0 && (
        <ul className="mt-8 grid grid-cols-2 gap-x-6 border-t-2 border-white sm:mt-10 sm:flex sm:gap-x-10">
          {figures.map((f, i) => (
            <li
              key={f.label}
              className={`min-w-0 sm:flex-1 ${i === 2 ? "col-span-2 border-t border-white/25 sm:border-t-0" : ""}`}
            >
              <Link
                href={f.href}
                className={`group flex h-full items-end justify-between gap-3 rounded-lg pb-4 pt-5 sm:pb-0 sm:pt-6 ${focusRingWhite}`}
              >
                <span className="min-w-0">
                  <span className="block break-words text-[clamp(1.75rem,2.6vw,2.5rem)] font-medium leading-none tracking-[-0.045em] tabular-nums">
                    {f.value}
                  </span>
                  <span className="mt-2 block text-[15px] text-white/80 underline-offset-4 group-hover:text-white group-hover:underline">
                    {f.label}
                  </span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-white/70 transition group-hover:translate-x-0.5 group-hover:text-white" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

function HeroSkeleton() {
  const bar = "animate-pulse bg-white/15";
  return (
    <div aria-busy="true" aria-label="Loading" className="rounded-[1.75rem] bg-hv-brand p-5 sm:p-8 lg:p-10">
      <div className="border-b border-white/25 pb-4">
        <div className={`h-[1.375rem] w-40 rounded-full ${bar}`} />
      </div>
      <div className="flex flex-col gap-8 pt-10 sm:pt-14 lg:flex-row lg:items-end lg:justify-between lg:gap-12 lg:pt-20">
        <div className="min-w-0 flex-1">
          <div className={`h-[clamp(4.9rem,10.8vw,9.8rem)] w-full max-w-2xl rounded-2xl ${bar}`} />
          <div className={`mt-5 h-7 w-80 max-w-full rounded-full ${bar}`} />
        </div>
        <div className="flex gap-2">
          <div className={`h-12 w-40 rounded-full ${bar}`} />
          <div className={`h-12 w-36 rounded-full ${bar}`} />
        </div>
      </div>
      <div className="mt-8 grid grid-cols-2 gap-x-6 border-t-2 border-white/25 pt-6 sm:mt-10 sm:grid-cols-3 sm:gap-x-10">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`h-16 rounded-xl ${bar} ${i === 2 ? "col-span-2 mt-4 sm:col-span-1 sm:mt-0" : ""}`} />
        ))}
      </div>
    </div>
  );
}
