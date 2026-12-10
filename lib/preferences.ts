// lib/preferences.ts (server only)
// The signed-in user's display preferences plus a money formatter that converts to their currency.
import User from "@/db/models/User";
import { connectDB } from "@/lib/db";
import { formatCurrency } from "@/lib/currency";
import { getRates } from "@/lib/fx";
import { Preferences, Rates, convert, normalizePreferences } from "@/lib/preferencesShared";

export async function getPreferences(clerkId: string): Promise<Preferences> {
  await connectDB();
  const user = await User.findOne({ clerkId }).select("preferences").lean();
  return normalizePreferences(user?.preferences);
}

export interface MoneyContext {
  prefs: Preferences;
  rates: Rates | null;
  /** Amount in the user's currency, or null if it can't be converted. */
  toDisplay(amount: number, from: string): number | null;
  /** "$480" (converted), or the original "₹40,000" if conversion isn't possible. */
  format(amount: number, from: string, digits?: number): string;
  /** Same as format, plus the original amount when the currency differs: "$480 (₹40,000)". */
  formatWithOriginal(amount: number, from: string, digits?: number): string;
}

export async function getMoneyContext(clerkId: string): Promise<MoneyContext> {
  const [prefs, rates] = await Promise.all([getPreferences(clerkId), getRates()]);
  const toDisplay = (amount: number, from: string) => convert(amount, from || "INR", prefs.currency, rates);
  const format = (amount: number, from: string, digits = 0) => {
    const converted = toDisplay(amount, from);
    return converted === null
      ? formatCurrency(amount, from, digits, prefs.locale)
      : formatCurrency(converted, prefs.currency, digits, prefs.locale);
  };
  return {
    prefs,
    rates,
    toDisplay,
    format,
    formatWithOriginal(amount, from, digits = 0) {
      const main = format(amount, from, digits);
      const same = (from || "INR").toUpperCase() === prefs.currency || toDisplay(amount, from) === null;
      return same ? main : `${main} (${formatCurrency(amount, from, digits, prefs.locale)})`;
    },
  };
}
