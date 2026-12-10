// lib/fx.ts (server only)
// Daily exchange rates from Frankfurter (European Central Bank reference rates), relative to USD.
// Cached by Next's fetch cache for a day. AED isn't published by the ECB; it's pegged to USD at 3.6725.
import { CURRENCY_CODES, Rates } from "@/lib/preferencesShared";

const AED_PER_USD = 3.6725;

export async function getRates(): Promise<Rates | null> {
  const symbols = CURRENCY_CODES.filter((c) => c !== "USD" && c !== "AED").join(",");
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=USD&symbols=${symbols}`, {
      next: { revalidate: 86_400 },
    });
    if (!res.ok) throw new Error(`Rates request failed: ${res.status}`);
    const data: { date?: string; rates?: Record<string, number> } = await res.json();
    if (!data.rates) throw new Error("No rates in response");
    return { base: "USD", date: data.date ?? null, rates: { ...data.rates, AED: AED_PER_USD } };
  } catch (err) {
    console.error("Exchange rates unavailable:", err);
    return null; // callers fall back to showing amounts in their own currency
  }
}
