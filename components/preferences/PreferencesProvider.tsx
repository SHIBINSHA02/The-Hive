// components/preferences/PreferencesProvider.tsx
// Loads the user's display preferences + today's exchange rates once (GET /api/settings) and
// exposes them to every dashboard page. useMoney() converts amounts into the chosen currency;
// <Money> renders "$480" with the original "(₹40,000)" when the currencies differ.
"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { deadlinesQuery, overviewQuery, settingsQuery } from "@/lib/queries";
import type { SettingsData } from "@/types/dashboard";
import { formatCurrency } from "@/lib/currency";
import { DEFAULT_PREFERENCES, Preferences, Rates, convert } from "@/lib/preferencesShared";
import { setDisplayLocale } from "@/components/dashboard/contractStatus";

interface PreferencesValue {
  ready: boolean;
  preferences: Preferences;
  rates: Rates | null;
  profile: SettingsData["profile"];
  /** Save one or more preferences; resolves false if the server rejected it (state is rolled back). */
  update(patch: Partial<Preferences>): Promise<boolean>;
}

const SETTINGS_KEY = settingsQuery().queryKey;
const Ctx = createContext<PreferencesValue | null>(null);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  // isFetched stays true once the first request is over, even if it failed: a later retry must never take
  // the page (and what's being typed in it) off the screen.
  const { data, isFetched: ready } = useQuery(settingsQuery());
  const preferences = data?.preferences ?? DEFAULT_PREFERENCES;
  const rates = data?.rates ?? null;
  const profile = data?.profile ?? null;

  // Dates formatted with formatDate() follow the chosen locale. Set during render (it's an idempotent
  // module setting) so pages rendered below already use it.
  setDisplayLocale(preferences.locale);

  const { mutateAsync } = useMutation({
    mutationFn: (patch: Partial<Preferences>) =>
      api<{ preferences: Preferences }>("/api/settings", { method: "PATCH", body: patch }),
    // Show the choice straight away; put the old one back if saving fails.
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: SETTINGS_KEY });
      const before = queryClient.getQueryData(SETTINGS_KEY);
      if (before) queryClient.setQueryData(SETTINGS_KEY, { ...before, preferences: { ...before.preferences, ...patch } });
      return { before };
    },
    onError: (_err, _patch, context) => {
      if (context?.before) queryClient.setQueryData(SETTINGS_KEY, context.before);
    },
    onSuccess: (saved, _patch, { before }) => {
      queryClient.setQueryData(SETTINGS_KEY, { rates: before?.rates ?? null, profile: before?.profile ?? null, preferences: saved.preferences });
      // The first load had failed: get the rates and profile too.
      if (!before) void queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
      // The server writes these pages' amounts and dates in the chosen format.
      void queryClient.invalidateQueries({ queryKey: overviewQuery().queryKey });
      void queryClient.invalidateQueries({ queryKey: deadlinesQuery().queryKey });
    },
  });

  const update = useCallback(
    (patch: Partial<Preferences>) =>
      mutateAsync(patch).then(
        () => true,
        () => false,
      ),
    [mutateAsync],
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
