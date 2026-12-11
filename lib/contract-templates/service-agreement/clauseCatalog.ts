/**
 * clauseCatalog.ts
 * ----------------
 * How the builder presents each add-on clause (optional.ts): a real title, what it protects in plain
 * words, whether we recommend it, and the fields it asks for (defined in placeholders.ts with
 * `clause: "<id>"`). The order here is the order of the cards in step 5.
 */

import { contractPlaceholders, type PlaceholderKey } from "./placeholders";
import type { OptionalClauseId } from "./clauses/optional";

export type ClauseCatalogEntry = {
  id: OptionalClauseId;
  title: string;
  /** One sentence: what this protects, for someone who isn't a lawyer. */
  summary: string;
  recommended: boolean;
  /** Who it mostly protects; shown as a small tag. */
  protects: "Client" | "Contractor" | "Both";
  fields: PlaceholderKey[];
};

const fieldsOf = (id: OptionalClauseId) =>
  (Object.keys(contractPlaceholders) as PlaceholderKey[]).filter(
    (k) => (contractPlaceholders[k] as { clause?: string }).clause === id
  );

export const clauseCatalog: ClauseCatalogEntry[] = [
  {
    id: "acceptance",
    title: "Acceptance & warranty",
    summary: "How deliverables get signed off, how many revisions are included, and how long the contractor fixes defects for free.",
    recommended: true,
    protects: "Both",
    fields: fieldsOf("acceptance"),
  },
  {
    id: "indemnification",
    title: "Indemnification",
    summary: "Who pays if a third party sues because of the other side's breach, negligence or illegal conduct.",
    recommended: true,
    protects: "Both",
    fields: fieldsOf("indemnification"),
  },
  {
    id: "non_solicitation",
    title: "Non-solicitation",
    summary: "Stops either side from poaching the other's staff (and optionally clients) during and after the work.",
    recommended: false,
    protects: "Both",
    fields: fieldsOf("non_solicitation"),
  },
  {
    id: "data_protection",
    title: "Data protection",
    summary: "Needed when the contractor handles personal data: which law applies and how fast breaches must be reported.",
    recommended: false,
    protects: "Client",
    fields: fieldsOf("data_protection"),
  },
  {
    id: "force_majeure",
    title: "Force majeure",
    summary: "Excuses delays caused by events nobody controls, and lets either side walk away if they drag on.",
    recommended: true,
    protects: "Both",
    fields: fieldsOf("force_majeure"),
  },
  {
    id: "assignment",
    title: "Assignment",
    summary: "Whether either side can hand this agreement over to another company.",
    recommended: false,
    protects: "Both",
    fields: fieldsOf("assignment"),
  },
];

export function catalogEntry(id: string): ClauseCatalogEntry | undefined {
  return clauseCatalog.find((c) => c.id === id);
}
