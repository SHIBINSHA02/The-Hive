/**
 * fieldRules.ts
 * -------------
 * One place for "does this field apply right now, and must it be filled". The builder form, the step
 * progress, the template picker and the server-side validation all use these, so a field that's hidden
 * never blocks anyone and a field that's shown is always checked.
 */

import { contractPlaceholders, placeholderDef, type PlaceholderKey } from "./placeholders";

type Values = Partial<Record<string, string>>;

const filled = (v?: string) => !!v && v.trim() !== "";

/** The field applies: its add-on (if any) is on, and its showWhen condition (if any) holds. */
export function isFieldActive(key: string, values: Values, selectedClauses: readonly string[] = []): boolean {
  const def = placeholderDef(key);
  if (!def) return false;
  if (def.clause && !selectedClauses.includes(def.clause)) return false;
  if (def.showWhen) {
    const v = (values[def.showWhen.field] ?? "").trim();
    if (!def.showWhen.in.includes(v)) return false;
  }
  return true;
}

/** The field applies and must be filled. */
export function isFieldRequired(key: string, values: Values, selectedClauses: readonly string[] = []): boolean {
  return !!placeholderDef(key)?.required && isFieldActive(key, values, selectedClauses);
}

/** Default values for the given keys that are still empty in `values`. */
export function defaultsFor(keys: readonly string[], values: Values): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of keys) {
    const d = placeholderDef(k)?.defaultValue;
    if (d !== undefined && !filled(values[k])) out[k] = d;
  }
  return out;
}

/** Defaults for every always-on field (not add-on fields; those fill in when their add-on is turned on). */
export function coreDefaults(values: Values): Record<string, string> {
  const keys = (Object.keys(contractPlaceholders) as PlaceholderKey[]).filter((k) => !placeholderDef(k)?.clause);
  return defaultsFor(keys, values);
}

/**
 * Clears stored values a select can't show (e.g. a draft saved before "Dispute resolution" became a
 * list, holding free text like "court"). A value that matches an option ignoring case is normalised.
 */
export function sanitizeValues<T extends Values>(values: T): T {
  const out: Values = { ...values };
  for (const [k, v] of Object.entries(values)) {
    const def = placeholderDef(k);
    if (!def || def.type !== "select" || !def.options || !filled(v)) continue;
    const match = def.options.find((o) => o.toLowerCase() === v!.trim().toLowerCase());
    out[k] = match ?? "";
  }
  return out as T;
}
