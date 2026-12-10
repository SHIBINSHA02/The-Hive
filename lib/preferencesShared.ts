// lib/preferencesShared.ts
// Display preferences: allowed values and defaults. Safe to import from client and server code.
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

export interface Preferences {
  currency: string;
  locale: string;
}

export const DEFAULT_PREFERENCES: Preferences = { currency: "INR", locale: "en-IN" };

export const LOCALES = [
  { code: "en-IN", label: "India" },
  { code: "en-US", label: "United States" },
  { code: "en-GB", label: "United Kingdom" },
  { code: "de-DE", label: "Germany" },
  { code: "fr-FR", label: "France" },
] as const;

export const CURRENCY_CODES = SUPPORTED_CURRENCIES.map((c) => c.code);

export function isCurrency(code: unknown): code is string {
  return typeof code === "string" && CURRENCY_CODES.includes(code.toUpperCase());
}

export function isLocale(code: unknown): code is string {
  return typeof code === "string" && LOCALES.some((l) => l.code === code);
}

/** Fill missing or invalid values with defaults. */
export function normalizePreferences(p?: Partial<Preferences> | null): Preferences {
  return {
    currency: isCurrency(p?.currency) ? p!.currency!.toUpperCase() : DEFAULT_PREFERENCES.currency,
    locale: isLocale(p?.locale) ? p!.locale! : DEFAULT_PREFERENCES.locale,
  };
}

/** Exchange rates relative to USD (1 USD = rates[code]). */
export interface Rates {
  base: "USD";
  date: string | null;
  rates: Record<string, number>;
}

/** Convert between two supported currencies; null if a rate is missing. */
export function convert(amount: number, from: string, to: string, rates: Rates | null): number | null {
  const f = from.toUpperCase();
  const t = to.toUpperCase();
  if (f === t) return amount;
  const rf = f === "USD" ? 1 : rates?.rates[f];
  const rt = t === "USD" ? 1 : rates?.rates[t];
  if (!rf || !rt) return null;
  return (amount / rf) * rt;
}
