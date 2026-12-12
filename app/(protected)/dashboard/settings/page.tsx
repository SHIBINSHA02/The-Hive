// app/(protected)/dashboard/settings/page.tsx
// Settings: profile (from Clerk), display currency (amounts across the app are converted to it at
// today's rates) and number & date format. Changes save immediately via PreferencesProvider.update.
"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useClerk } from "@clerk/nextjs";
import { AlertTriangle, Check, CheckCircle2, ExternalLink, X } from "lucide-react";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";
import { usePreferences } from "@/components/preferences/PreferencesProvider";
import { SUPPORTED_CURRENCIES, formatCurrency } from "@/lib/currency";
import { LOCALES, convert, Preferences, Rates } from "@/lib/preferencesShared";
import { initials } from "@/components/dashboard/contractStatus";

type Toast = { kind: "success" | "error"; message: string } | null;

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-brand";
const SAMPLE_DATE = new Date(2026, 3, 6); // 6 April 2026: day and month differ, so the order is visible

export default function SettingsPage() {
  const { preferences, rates, profile, update } = usePreferences();
  const { openUserProfile } = useClerk();
  const [saving, setSaving] = useState<keyof Preferences | null>(null);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const save = async (key: keyof Preferences, value: string) => {
    if (preferences[key] === value || saving) return;
    setSaving(key);
    const ok = await update({ [key]: value });
    setSaving(null);
    setToast(ok ? { kind: "success", message: "Saved." } : { kind: "error", message: "Couldn't save. Please try again." });
  };

  // Example conversion shown under the currency list: a ₹40,000 payment (or $500 if INR is selected).
  const sampleFrom = preferences.currency === "INR" ? "USD" : "INR";
  const sampleAmount = sampleFrom === "INR" ? 40000 : 500;
  const sampleConverted = convert(sampleAmount, sampleFrom, preferences.currency, rates);
  const rateDate = rates?.date
    ? new Date(rates.date).toLocaleDateString(preferences.locale, { month: "long", day: "numeric", year: "numeric" })
    : null;

  return (
    <div
      className={`hive-site ${hiveFontVars} -mx-6 -mb-6 min-h-[calc(100%+1.5rem)] px-3 py-4 sm:px-6 sm:py-6 md:-mx-8 md:-mb-8 md:-mt-8 md:min-h-[calc(100%+4rem)] lg:px-10 lg:py-10`}
      style={{ backgroundColor: "var(--hv-chip)" }}
    >
      <div className="mx-auto w-full max-w-[100rem] space-y-5 sm:space-y-8">
        <h1 className="text-[clamp(2rem,4.4vw,3.5rem)] font-normal leading-[1.05] tracking-[-0.05em] text-hv-ink">
          Settings <span className="text-hv-muted">for how The Hive looks to you.</span>
        </h1>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="flex flex-col gap-3">
          {/* ---------- PROFILE ---------- */}
          <section aria-labelledby="profile" className="rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
            <h2 id="profile" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
              Profile
            </h2>
            <div className="mt-5 flex items-center gap-4">
              <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-hv-chip">
                {profile?.imageUrl ? (
                  <img src={profile.imageUrl} alt="" className="size-full object-cover" />
                ) : (
                  <span className="text-base font-semibold text-hv-sub">{initials(profile?.name ?? undefined)}</span>
                )}
              </span>
              <div className="min-w-0">
                <p className="break-words text-lg font-medium tracking-[-0.02em] text-hv-ink">{profile?.name || "Your account"}</p>
                {profile?.email && <p className="text-[15px] text-hv-sub [overflow-wrap:anywhere]">{profile.email}</p>}
              </div>
            </div>
            <button
              type="button"
              onClick={() => openUserProfile()}
              className={`mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-hv-card px-5 text-[15px] font-medium text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--hv-ink)] ${focusRing}`}
            >
              Manage account
              <ExternalLink className="size-4" />
            </button>
            <p className="mt-3 text-sm text-hv-muted">Name, email, password and sign-in methods are managed in your account.</p>
          </section>

          {/* ---------- TODAY'S RATES ---------- */}
          <RatesTile currency={preferences.currency} locale={preferences.locale} rates={rates} rateDate={rateDate} />
          </div>

          <div className="flex flex-col gap-3">
            {/* ---------- CURRENCY ---------- */}
            <section aria-labelledby="currency" className="rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
              <h2 id="currency" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
                Display currency
              </h2>
              <p className="mt-1 text-[15px] text-hv-sub">
                Amounts everywhere are converted to this currency, with the original shown next to them.
              </p>
              <div role="radiogroup" aria-label="Display currency" className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {SUPPORTED_CURRENCIES.map((c) => {
                  const selected = preferences.currency === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={saving === "currency"}
                      onClick={() => save("currency", c.code)}
                      className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors disabled:cursor-wait ${focusRing} ${
                        selected ? "bg-hv-brand-soft" : "bg-hv-chip hover:bg-hv-line"
                      }`}
                    >
                      <span
                        className={`grid size-10 shrink-0 place-items-center rounded-full text-[15px] font-medium ${
                          selected ? "bg-hv-brand text-white" : "bg-white text-hv-ink"
                        }`}
                      >
                        {c.symbol.length > 2 ? c.code.slice(0, 1) : c.symbol}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-medium text-hv-ink">{c.code}</span>
                        <span className="block break-words text-sm text-hv-sub">{c.label.replace(/\s*\(.*\)$/, "")}</span>
                      </span>
                      {selected && <Check className="size-4 shrink-0 text-hv-brand" />}
                    </button>
                  );
                })}
              </div>
              <div className="mt-5 rounded-2xl bg-hv-chip px-5 py-4 text-[15px]">
                {sampleConverted !== null ? (
                  <p className="text-hv-ink">
                    A {formatCurrency(sampleAmount, sampleFrom, 0, preferences.locale)} payment shows as{" "}
                    <span className="font-medium">{formatCurrency(sampleConverted, preferences.currency, 0, preferences.locale)}</span>.
                  </p>
                ) : (
                  <p className="text-hv-ink">Exchange rates are unavailable right now, so amounts are shown in their own currency.</p>
                )}
              </div>
            </section>

            {/* ---------- NUMBER & DATE FORMAT ---------- */}
            <section aria-labelledby="format" className="rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
              <h2 id="format" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
                Number &amp; date format
              </h2>
              <p className="mt-1 text-[15px] text-hv-sub">How numbers, amounts and dates are written.</p>
              <ul role="radiogroup" aria-label="Number and date format" className="mt-5">
                {LOCALES.map((l) => {
                  const selected = preferences.locale === l.code;
                  const number = new Intl.NumberFormat(l.code, { maximumFractionDigits: 2 }).format(1234567.89);
                  const date = SAMPLE_DATE.toLocaleDateString(l.code);
                  return (
                    <li key={l.code} className="border-t border-hv-line first:border-t-0">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={saving === "locale"}
                        onClick={() => save("locale", l.code)}
                        className={`-mx-3 flex w-[calc(100%+1.5rem)] items-center gap-3 sm:gap-4 rounded-xl px-3 py-3.5 text-left transition-colors disabled:cursor-wait ${focusRing} ${
                          selected ? "bg-hv-brand-soft" : "hover:bg-hv-chip"
                        }`}
                      >
                        <span
                          className={`grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] ${
                            selected ? "border-hv-brand" : "border-hv-line-strong bg-white"
                          }`}
                        >
                          {selected && <span className="size-2.5 rounded-full bg-hv-brand" />}
                        </span>
                        <span className="w-28 shrink-0 text-[15px] font-medium text-hv-ink sm:w-40">{l.label}</span>
                        <span className="min-w-0 flex-1 text-[15px] tabular-nums text-hv-sub [overflow-wrap:anywhere]">{number}</span>
                        <span className="hidden w-32 text-right text-[15px] tabular-nums text-hv-sub sm:block">{date}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* ---------- LIVE PREVIEW ---------- */}
            <PreviewTile currency={preferences.currency} locale={preferences.locale} rates={rates} />
          </div>
        </div>
      </div>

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

/* ------------------------------ Today's rates ------------------------------ */

/** One or two characters that fit in a coin (AED's Arabic symbol is too wide, so it uses "D"). */
const coinSymbol = (code: string) => {
  const sym = SUPPORTED_CURRENCIES.find((c) => c.code === code)?.symbol ?? code;
  return sym.length > 2 ? code.slice(-1) : sym;
};

const subscribeMotion = (cb: () => void) => {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
function useReducedMotion() {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true, // server render: static, the client takes over after hydration
  );
}

// Coin spots around the centre of a 320×190 canvas (centre 160,95).
const SPOTS = [
  [38, 38], [160, 22], [282, 38], [300, 112], [242, 168], [78, 168], [20, 112],
] as const;

function FlowIllustration({ currency }: { currency: string }) {
  const still = useReducedMotion();
  const others = SUPPORTED_CURRENCIES.map((c) => c.code).filter((c) => c !== currency).slice(0, SPOTS.length);
  const cx = 160;
  const cy = 95;
  const DUR = 3.6;

  return (
    // key: restart the animation with the new currency in the middle whenever it changes
    <svg key={currency} viewBox="0 0 320 190" className="h-auto w-full" aria-hidden>
      <style>{`@keyframes hv-dash { to { stroke-dashoffset: -16; } }`}</style>
      {others.map((code, i) => {
        const [x, y] = SPOTS[i];
        // bend each path a little to the side so they read as curves, not spokes
        const qx = (x + cx) / 2 + (y - cy) * 0.35;
        const qy = (y + cy) / 2 - (x - cx) * 0.35;
        const d = `M${x},${y} Q${qx},${qy} ${cx},${cy}`;
        return (
          <g key={code}>
            <path
              d={d}
              fill="none"
              stroke="var(--hv-line-strong)"
              strokeWidth={1.25}
              strokeDasharray="3 5"
              strokeLinecap="round"
              style={still ? undefined : { animation: "hv-dash 1.4s linear infinite" }}
            />
            {!still && (
              <circle r={4} fill="var(--hv-brand)" opacity={0}>
                <animateMotion dur={`${DUR}s`} begin={`${(i * DUR) / others.length}s`} repeatCount="indefinite" path={d} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.4 0 0.2 1" />
                <animate attributeName="opacity" dur={`${DUR}s`} begin={`${(i * DUR) / others.length}s`} repeatCount="indefinite" values="0;1;1;0" keyTimes="0;0.15;0.85;1" />
              </circle>
            )}
            <circle cx={x} cy={y} r={17} fill="#fff" stroke="var(--hv-line)" />
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={500} fill="var(--hv-ink)">
              {coinSymbol(code)}
            </text>
          </g>
        );
      })}

      {/* centre: your currency, with a slow ripple each time money "arrives" */}
      {!still && (
        <circle cx={cx} cy={cy} r={30} fill="none" stroke="var(--hv-brand)" strokeWidth={1.5}>
          <animate attributeName="r" values="30;46" dur={`${DUR / others.length * 2}s`} repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.5;0" dur={`${DUR / others.length * 2}s`} repeatCount="indefinite" />
        </circle>
      )}
      <circle cx={cx} cy={cy} r={38} fill="var(--hv-brand-soft)" />
      <circle cx={cx} cy={cy} r={28} fill="var(--hv-brand)" />
      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={20} fontWeight={500} fill="#fff">
        {coinSymbol(currency)}
      </text>
    </svg>
  );
}

function RatesTile({
  currency,
  locale,
  rates,
  rateDate,
}: {
  currency: string;
  locale: string;
  rates: Rates | null;
  rateDate: string | null;
}) {
  const others = SUPPORTED_CURRENCIES.filter((c) => c.code !== currency);
  return (
    <section aria-labelledby="rates" className="flex flex-1 flex-col rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
      <div className="-mx-2 rounded-2xl bg-hv-chip/60 px-2 py-3">
        <FlowIllustration currency={currency} />
      </div>
      <h2 id="rates" className="mt-6 text-xl font-medium tracking-[-0.03em] text-hv-ink">
        Today&apos;s rates <span className="font-normal text-hv-muted">into {currency}</span>
      </h2>
      {rates ? (
        <ul className="mt-3">
          {others.map((c) => {
            const value = convert(1, c.code, currency, rates);
            return (
              <li key={c.code} className="flex items-center gap-3 border-t border-hv-line py-2.5 first:border-t-0">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-hv-chip text-[13px] font-medium text-hv-ink">
                  {coinSymbol(c.code)}
                </span>
                <span className="flex-1 text-[15px] text-hv-sub">1 {c.code}</span>
                <span className="text-[15px] font-medium tabular-nums text-hv-ink">
                  {value === null ? "—" : formatCurrency(value, currency, value < 1 ? 4 : 2, locale)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-[15px] text-hv-sub">Rates are unavailable right now, so amounts are shown in their own currency.</p>
      )}
      <p className="mt-auto pt-4 text-sm text-hv-muted">
        {rateDate ? `European Central Bank rates from ${rateDate}, via Frankfurter.` : "European Central Bank rates, via Frankfurter."} Updated daily.
      </p>
    </section>
  );
}

/* ------------------------------- Live preview ------------------------------ */

// A made-up contract, priced in rupees, shown the way the rest of the app will show it.
const SAMPLE = {
  company: "Northwind Studio",
  title: "Website redesign",
  currency: "INR",
  total: 240000,
  paid: 144000,
  start: new Date(2026, 2, 2),
  end: new Date(2026, 8, 30),
  milestones: [
    { title: "Design sign-off", amount: 96000, date: new Date(2026, 3, 6), paid: true },
    { title: "Build complete", amount: 48000, date: new Date(2026, 5, 15), paid: true },
    { title: "Launch", amount: 96000, date: new Date(2026, 8, 30), paid: false },
  ],
};

function PreviewTile({ currency, locale, rates }: { currency: string; locale: string; rates: Rates | null }) {
  const money = (n: number, digits = 0) => {
    const c = convert(n, SAMPLE.currency, currency, rates);
    return c === null ? formatCurrency(n, SAMPLE.currency, digits, locale) : formatCurrency(c, currency, digits, locale);
  };
  const converted = currency !== SAMPLE.currency && convert(1, SAMPLE.currency, currency, rates) !== null;
  const original = (n: number) => formatCurrency(n, SAMPLE.currency, 0, locale);
  const date = (d: Date) => d.toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" });
  const pct = Math.round((SAMPLE.paid / SAMPLE.total) * 100);

  return (
    <section aria-labelledby="preview" className="flex flex-1 flex-col rounded-[1.75rem] bg-hv-card p-4 sm:p-8">
      <h2 id="preview" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
        Preview <span className="font-normal text-hv-muted">of a contract with your settings</span>
      </h2>
      <p className="mt-1 text-[15px] text-hv-sub">A sample contract priced in rupees. It updates as you change the options above.</p>

      <div className="mt-5 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        {/* card, styled like the ones in My contracts */}
        <div className="rounded-2xl bg-hv-chip p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-sm font-semibold text-hv-sub">NS</span>
            <span className="min-w-0">
              <span className="block break-words text-[15px] font-medium text-hv-ink">{SAMPLE.company}</span>
              <span className="block text-sm text-hv-sub">You are the client</span>
            </span>
          </div>
          <p className="mt-4 text-lg font-medium tracking-[-0.02em] text-hv-ink">{SAMPLE.title}</p>
          <p className="mt-4 text-[clamp(1.75rem,3vw,2.25rem)] font-normal leading-none tracking-[-0.045em] text-hv-ink">
            {money(SAMPLE.total)}
          </p>
          <p className="mt-1.5 h-5 text-sm text-hv-muted">{converted ? `${original(SAMPLE.total)} in the contract` : ""}</p>
          <div className="mt-4 rounded-xl bg-white px-4 py-3">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-hv-sub">
                {date(SAMPLE.start)} – {date(SAMPLE.end)}
              </span>
              <span className="font-medium tabular-nums text-hv-ink">{pct}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-hv-chip">
              <div className="h-full rounded-full bg-hv-brand" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-2 text-sm text-hv-sub">
              <span className="text-hv-ink">{money(SAMPLE.paid)}</span> paid · {money(SAMPLE.total - SAMPLE.paid)} to go
            </p>
          </div>
        </div>

        {/* payment schedule */}
        <div className="rounded-2xl bg-hv-chip p-4 sm:p-5">
          <p className="text-[15px] font-medium text-hv-ink">Payment schedule</p>
          <ol className="mt-3">
            {SAMPLE.milestones.map((m, i) => (
              <li key={m.title} className="relative flex gap-3 pb-4 last:pb-0">
                {/* timeline line */}
                {i < SAMPLE.milestones.length - 1 && (
                  <span aria-hidden className="absolute left-[9px] top-6 bottom-0 w-px bg-hv-line-strong" />
                )}
                <span
                  className={`relative mt-0.5 grid size-[19px] shrink-0 place-items-center rounded-full ${
                    m.paid ? "bg-hv-brand text-white" : "border-[1.5px] border-hv-line-strong bg-white"
                  }`}
                >
                  {m.paid && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 break-words text-[15px] text-hv-ink">{m.title}</span>
                    <span className="shrink-0 text-[15px] font-medium tabular-nums text-hv-ink">{money(m.amount)}</span>
                  </span>
                  <span className="flex items-baseline justify-between gap-3 text-sm text-hv-sub">
                    <span>{m.paid ? `Paid ${date(m.date)}` : `Due ${date(m.date)}`}</span>
                    {converted && <span className="tabular-nums text-hv-muted">{original(m.amount)}</span>}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <p className="mt-auto pt-5 text-sm text-hv-muted">
        Numbers like {new Intl.NumberFormat(locale).format(1234567.89)} and dates like {date(SAMPLE.milestones[0].date)} use the
        format you picked.
      </p>
    </section>
  );
}
