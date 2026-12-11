/**
 * generator.ts
 * ------------
 * The engine that assembles legal text.
 * * DESIGN PHILOSOPHY:
 * 1. Deterministic: Clauses are always in the order defined in structure.ts.
 * 2. Safe: If a field is missing, it shows a visible marker [MISSING: KEY] instead of a blank space.
 * 3. Preview-Friendly: The 'isDraft' flag allows the UI to render incomplete contracts during editing.
 */

import { contractStructure, ClauseId } from "./structure";
import { coreClauses, CoreClauseId } from "./clauses/core";
import { optionalClauses, OptionalClauseId } from "./clauses/optional";
import { PlaceholderKey, PlaceholderValueMap } from "./placeholders";
import { validatePlaceholders } from "./validatePlaceholders";

/**
 * Input configuration for the generator.
 * * @param placeholderValues - The current form data from the UI.
 * @param selectedOptionalClauses - IDs of optional clauses selected in Step 5.
 * @param isDraft - If true, validation errors won't throw an exception (useful for Preview).
 */
export type GenerateContractInput = {
  placeholderValues: Partial<PlaceholderValueMap>;
  selectedOptionalClauses?: string[];
  isDraft?: boolean;
};

/**
 * Main assembly function.
 */
export function generateContract(input: GenerateContractInput): string {
  const { 
    placeholderValues, 
    selectedOptionalClauses = [], 
    isDraft = false 
  } = input;

  /**
   * STEP 1: Validation
   * We cast placeholderValues as the full Map for the validator's benefit,
   * but we only throw a hard error if isDraft is false (Final Generation).
   */
  const validation = validatePlaceholders(placeholderValues as PlaceholderValueMap, selectedOptionalClauses);

  if (!validation.isValid && !isDraft) {
    const missing = validation.missingRequired.join(", ");
    const datatypeErrors = validation.datatypeErrors.map((e) => e.key).join(", ");

    let errorMessage = "Validation failed.";
    if (validation.missingRequired.length > 0) errorMessage += ` Missing: ${missing}.`;
    if (validation.datatypeErrors.length > 0) errorMessage += ` Invalid formats: ${datatypeErrors}.`;

    throw new Error(errorMessage);
  }

  /**
   * STEP 2: Clause Collection
   * Start with core clauses, then add optional ones if they are valid IDs.
   */
  const allClauses: Partial<Record<ClauseId, string>> = {
    ...coreClauses,
  };

  for (const clauseId of selectedOptionalClauses) {
    // Safety check: ensure the string from the UI actually exists in our template
    if (clauseId in optionalClauses) {
      allClauses[clauseId as OptionalClauseId] = optionalClauses[clauseId as OptionalClauseId];
    }
  }

  /**
   * STEP 3: Ordering + conditions
   * Loop through the master structure, resolve each clause's {{#if}} blocks against the values,
   * renumber its items and tidy blank lines. Clauses are joined with blank lines so sections end up
   * separated by three empty lines, which is what parseContract splits on.
   */
  const orderedClauseTexts: string[] = [];

  for (const clauseId of contractStructure) {
    const clauseText = allClauses[clauseId];
    if (clauseText) {
      orderedClauseTexts.push(prepareClause(clauseText, placeholderValues as Record<string, string | undefined>));
    }
  }

  /**
   * STEP 4: Assembly
   */
  let contractText = orderedClauseTexts.join("\n\n");

  /**
   * STEP 5: Placeholder Replacement
   * We replace tokens like {{PARTY_A_NAME}} with the actual value.
   */
  const signatureFields = ["PARTY_A_SIGNATURE", "PARTY_B_SIGNATURE"];
  
  for (const key in placeholderValues) {
    const value = placeholderValues[key as PlaceholderKey];
    
    // Only filled values replace their token; an empty field stays a visible [MISSING] blank.
    if (value !== undefined && String(value).trim() !== "") {
      const placeholderToken = `{{${key}}}`;
      // Split/Join is faster and safer for global replacement in large strings
      contractText = contractText.split(placeholderToken).join(String(value));
    }
  }

  // Handle signature defaults if not explicitly provided
  for (const key of signatureFields) {
    if (!placeholderValues[key as PlaceholderKey]) {
      const placeholderToken = `{{${key}}}`;
      contractText = contractText.split(placeholderToken).join("_______________________");
    }
  }

  /**
   * STEP 6: Fallback for missing data
   * If any {{KEYS}} remain (because they weren't in the placeholderValues),
   * we highlight them so the user/admin knows the document is incomplete.
   */
  contractText = contractText.replace(/\{\{([^}]+)\}\}/g, "[MISSING: $1]");

  return contractText.trim();
}

// ------------------------------------------------------------------------------------------------
// Clause text helpers
// ------------------------------------------------------------------------------------------------

/** Values as compared by conditions: trimmed, without the live preview's highlight markers. */
const plain = (v?: string) => (v ?? "").replace(/[\u0001\u0002]/g, "").trim();

const IF_BLOCK = /\{\{#if\s+(!?)([A-Z0-9_]+)(?:=([^}]*))?\}\}((?:(?!\{\{#if\s)[\s\S])*?)\{\{\/if\}\}/;

/**
 * Resolves {{#if KEY}}, {{#if !KEY}}, {{#if KEY=Value}} (each with an optional {{else}}), innermost
 * first, so blocks can nest.
 */
export function resolveConditions(text: string, values: Record<string, string | undefined>): string {
  let out = text;
  for (let guard = 0; guard < 500; guard++) {
    const m = out.match(IF_BLOCK);
    if (!m || m.index === undefined) break;
    const [whole, negate, key, expected, body] = m;
    const value = plain(values[key]);
    let pass = expected !== undefined ? value.toLowerCase() === expected.trim().toLowerCase() : value !== "";
    if (negate) pass = !pass;
    const [yes, no = ""] = body.split("{{else}}");
    out = out.slice(0, m.index) + (pass ? yes : no) + out.slice(m.index + whole.length);
  }
  return out;
}

/**
 * Resolves conditions, renumbers the "1. " items that start a line (so a dropped item leaves no gap)
 * and keeps at most one blank line between paragraphs. The result starts and ends with a newline,
 * like the clause sources.
 */
export function prepareClause(text: string, values: Record<string, string | undefined>): string {
  let n = 0;
  const body = resolveConditions(text, values)
    .replace(/\r/g, "")
    .replace(/^[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .replace(/^(\d+)\.(?=\s)/gm, () => `${++n}.`);
  return `\n${body}\n`;
}

/**
 * Utility to find every placeholder mentioned in the text of a specific 
 * selection of clauses. Used to generate form fields dynamically.
 */
export function getUsedPlaceholders(
  selectedOptionalClauses: string[] = []
): PlaceholderKey[] {
  const placeholderPattern = /\{\{([^}]+)\}\}/g;
  const foundPlaceholders = new Set<PlaceholderKey>();

  // Scan Core
  for (const key in coreClauses) {
    const text = coreClauses[key as CoreClauseId];
    for (const match of text.matchAll(placeholderPattern)) {
      if (match[1].startsWith("#") || match[1].startsWith("/") || match[1] === "else") continue;
      foundPlaceholders.add(match[1] as PlaceholderKey);
    }
  }

  // Scan Selected Optional
  for (const clauseId of selectedOptionalClauses) {
    if (clauseId in optionalClauses) {
      const text = optionalClauses[clauseId as OptionalClauseId];
      for (const match of text.matchAll(placeholderPattern)) {
      if (match[1].startsWith("#") || match[1].startsWith("/") || match[1] === "else") continue;
        foundPlaceholders.add(match[1] as PlaceholderKey);
      }
    }
  }

  return Array.from(foundPlaceholders);
}