// components/preferences/PreferencesProvider.tsx
// Loads the user's display preferences + today's exchange rates once (GET /api/settings) and
// exposes them to every dashboard page. useMoney() converts amounts into the chosen currency;
// <Money> renders "$480" with the original "(₹40,000)" when the currencies differ.
"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { formatCurrency } from "@/lib/currency";
import { DEFAULT_PREFERENCES, Preferences, Rates, convert } from "@/lib/preferencesShared";
import { setDisplayLocale } from "@/components/dashboard/contractStatus";

interface Profile {
  name: string | null;
  email: string | null;
  imageUrl: string | null;
}

interface PreferencesValue {
  ready: boolean;
  preferences: Preferences;
  rates: Rates | null;
  profile: Profile | null;
  /** Save one or more preferences; resolves false if the server rejected it (state is rolled back). */
  update(patch: Partial<Preferences>): Promise<boolean>;
}

const Ctx = createContext<PreferencesValue | null>(null);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [rates, setRates] = useState<Rates | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setPreferences(data.preferences ?? DEFAULT_PREFERENCES);
        setRates(data.rates ?? null);
        setProfile(data.profile ?? null);
      })
      .catch(() => {})
      .finally(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  // Dates formatted with formatDate() follow the chosen locale. Set during render (it's an idempotent
  // module setting) so pages rendered below already use it.
  setDisplayLocale(preferences.locale);

  const update = useCallback(
    async (patch: Partial<Preferences>) => {
      const before = preferences;
      setPreferences({ ...preferences, ...patch });
      try {
        const res = await fetch("/api/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        setPreferences(data.preferences);
        return true;
      } catch {
        setPreferences(before);
        return false;
      }
    },
    [preferences],
  );

  const value = useMemo(() => ({ ready, preferences, rates, profile, update }), [ready, preferences, rates, profile, update]);
  // Pages wait for preferences (one small request) so amounts and dates never flash in the wrong format.
  // If the request fails, `ready` still turns true and the defaults are used.
  return <Ctx.Provider value={value}>{ready ? children : null}</Ctx.Provider>;
}

export function usePreferences(): PreferencesValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePreferences must be used inside <PreferencesProvider>");
  return v;
}

/** Money formatting in the user's currency and number format. */
export function useMoney() {
  const { preferences, rates } = usePreferences();
  return useMemo(() => {
    const toDisplay = (amount: number, from?: string) => convert(amount, from || "INR", preferences.currency, rates);
    const original = (amount: number, from?: string, digits = 0) =>
      formatCurrency(amount, from || "INR", digits, preferences.locale);
    const format = (amount: number, from?: string, digits = 0) => {
      const c = toDisplay(amount, from);
      return c === null ? original(amount, from, digits) : formatCurrency(c, preferences.currency, digits, preferences.locale);
    };
    const isConverted = (from?: string) =>
      (from || "INR").toUpperCase() !== preferences.currency && toDisplay(1, from) !== null;
    return { currency: preferences.currency, locale: preferences.locale, toDisplay, format, original, isConverted };
  }, [preferences, rates]);
}

/** "$480 (₹40,000)": converted amount, with the original in muted text when it was converted. */
export function Money({
  amount,
  currency,
  digits = 0,
  stacked = false,
  className = "",
}: {
  amount: number | null | undefined;
  currency?: string;
  digits?: number;
  /** Put the original amount on its own line under the converted one. */
  stacked?: boolean;
  className?: string;
}) {
  const money = useMoney();
  const value = Number(amount) || 0;
  const converted = money.isConverted(currency);
  return (
    <span className={className}>
      {money.format(value, currency, digits)}
      {converted &&
        (stacked ? (
          <span className="mt-0.5 block text-xs font-normal opacity-60">{money.original(value, currency, digits)}</span>
        ) : (
          <span className="font-normal opacity-60"> ({money.original(value, currency, digits)})</span>
        ))}
    </span>
  );
}
