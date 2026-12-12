/**
 * lib/currency.ts
 * ----------------
 * Utilities for handling currency formatting and validation.
 * Prevents application crashes caused by invalid currency codes.
 */

export const SUPPORTED_CURRENCIES = [
  { code: "USD", label: "US Dollar ($)", symbol: "$" },
  { code: "INR", label: "Indian Rupee (₹)", symbol: "₹" },
  { code: "EUR", label: "Euro (€)", symbol: "€" },
  { code: "GBP", label: "British Pound (£)", symbol: "£" },
  { code: "AED", label: "UAE Dirham (د.إ)", symbol: "د.إ" },
  { code: "CAD", label: "Canadian Dollar ($)", symbol: "C$" },
  { code: "AUD", label: "Australian Dollar ($)", symbol: "A$" },
  { code: "SGD", label: "Singapore Dollar ($)", symbol: "S$" },
];

/**
 * Intl has no symbol for the Singapore dollar in most locales and prints "SGD 1,200"; show "S$1,200" instead,
 * in line with "US$", "CA$" and "A$". A code placed after the number ("1.200 SGD") keeps its space.
 */
function formatWithSymbol(format: Intl.NumberFormat, amount: number): string {
  const parts = format.formatToParts(amount);
  return parts
    .filter((p, i) => !(p.type === "literal" && !p.value.trim() && parts[i - 1]?.value === "SGD"))
    .map((p) => (p.type === "currency" && p.value === "SGD" ? "S$" : p.value))
    .join("");
}

/**
 * Safe wrapper for Intl.NumberFormat to prevent RangeError crashes.
 * Whole-unit formatting (0 digits) still shows decimals for amounts under 1, so a small balance never reads as zero.
 * A malformed currency code is shown as written next to the number, never relabelled as dollars.
 */
export function formatCurrency(
  amount: number,
  currencyCode: string = "USD",
  maximumFractionDigits: number = 2,
  locale: string = "en-US"
) {
  const code = currencyCode?.toUpperCase().trim() || "USD";
  const value = Number.isFinite(amount) ? amount : 0;
  const digits = value !== 0 && Math.abs(value) < 1 ? Math.max(maximumFractionDigits, 2) : maximumFractionDigits;

  try {
    return formatWithSymbol(
      new Intl.NumberFormat(locale, { style: "currency", currency: code, maximumFractionDigits: digits }),
      value,
    );
  } catch {
    console.warn(`Invalid currency code or locale: "${currencyCode}", "${locale}".`);
    return `${code} ${value.toLocaleString("en-US", { maximumFractionDigits: digits })}`;
  }
}

/** Amounts from 10 million (1 crore) up are shortened for tight spaces: "₹12.45Cr", "$124.5M". Smaller ones are shown in full. */
export function formatCurrencyShort(amount: number, currencyCode: string, locale: string) {
  if (Math.abs(amount) < 10_000_000) return formatCurrency(amount, currencyCode, 0, locale);
  try {
    const compact = new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currencyCode,
      notation: "compact",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
    return formatWithSymbol(compact, amount);
  } catch {
    return formatCurrency(amount, currencyCode, 0, locale);
  }
}

/**
 * Returns the symbol for a given currency code.
 */
export function getCurrencySymbol(code: string = "USD") {
  const currency = SUPPORTED_CURRENCIES.find(c => c.code === code.toUpperCase());
  return currency?.symbol || "$";
}
