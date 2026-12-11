// components/contract/parseContract.ts
// Turns the plain text a contract template generates into structure the UI can lay out properly:
// title, sections (CAPS heading + numbered clauses, (a)/(b) items, markdown tables) and signatories.
// The text format it reads is the one lib/contract-templates/*/generator.ts produces: sections are
// separated by three blank lines, clauses by one, and the signature area by dashed lines.

export type ClausePart =
  | { kind: "text"; text: string }
  | { kind: "sub"; label: string; text: string }
  | { kind: "table"; head: string[]; rows: string[][] };

export type Block =
  | { kind: "para"; text: string }
  | { kind: "clause"; num: string; parts: ClausePart[] }
  | { kind: "table"; head: string[]; rows: string[][] };

export type Signatory = { party: string; name: string; lines: { label: string; value: string }[] };

export type Section = {
  id: string;
  /** Heading as written in the contract (e.g. "PAYMENT TERMS"), or null for untitled parts. */
  heading: string | null;
  /** Short name for navigation ("Payment terms", "Parties", "Signatures"). */
  label: string;
  blocks: Block[];
  signatories?: Signatory[];
};

export type ParsedContract = { title: string | null; sections: Section[]; words: number };

const HEADING = /^[A-Z][A-Z0-9 ()&,'’\-/]{2,80}$/;
const TABLE_LINE = /^\s*\|.*\|\s*$/;
const TABLE_SEP = /^\s*\|(\s*:?-{3,}:?\s*\|)+\s*$/;
const NUMBERED = /^\s*(\d+)\.\s+(.*)$/;
const SUB_ITEM = /^\(([a-z]{1,2}|[ivx]{1,4})\)\s+(.*)$/;

const sentenceCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function parseTable(lines: string[]) {
  const cells = (l: string) =>
    l
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((c) => c.trim());
  const [head = [], ...rows] = lines.filter((l) => !TABLE_SEP.test(l)).map(cells);
  return { head, rows };
}

function toParts(lines: string[]): ClausePart[] {
  const parts: ClausePart[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (TABLE_LINE.test(lines[i])) {
      const table = [lines[i]];
      while (i + 1 < lines.length && TABLE_LINE.test(lines[i + 1])) table.push(lines[++i]);
      parts.push({ kind: "table", ...parseTable(table) });
      continue;
    }
    const text = lines[i].trim();
    if (!text) continue;
    const sub = text.match(SUB_ITEM);
    parts.push(sub ? { kind: "sub", label: `(${sub[1]})`, text: sub[2] } : { kind: "text", text });
  }
  return parts;
}

function parseBody(body: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of body.split(/\n[ \t]*\n/)) {
    const unit = raw.replace(/^\n+/, "");
    if (!unit.trim()) continue;
    const lines = unit.split("\n");
    const numbered = lines[0].match(NUMBERED);
    const prev = blocks[blocks.length - 1];

    if (numbered) blocks.push({ kind: "clause", num: numbered[1], parts: toParts([numbered[2], ...lines.slice(1)]) });
    else if (/^\s+\S/.test(lines[0]) && prev?.kind === "clause") prev.parts.push(...toParts(lines));
    else if (lines.every((l) => TABLE_LINE.test(l) || !l.trim())) blocks.push({ kind: "table", ...parseTable(lines.filter((l) => l.trim())) });
    else blocks.push({ kind: "para", text: lines.map((l) => l.trim()).join("\n") });
  }
  return blocks;
}

function parseSignatory(chunk: string): Signatory | null {
  const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return null;
  const head = lines[0].match(/^(PARTY\s+[A-Z0-9]+)\s*:\s*(.*)$/i);
  return {
    party: head ? head[1].replace(/^party/i, "Party") : "Party",
    name: head ? head[2] : lines[0],
    lines: lines.slice(1).map((l) => {
      const i = l.indexOf(":");
      return i > 0 ? { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() } : { label: "", value: l };
    }),
  };
}

export function parseContract(text: string): ParsedContract {
  const clean = text.replace(/\r/g, "").replace(/^[ \t]+$/gm, "");
  const chunks = clean
    .split(/\n{4,}/)
    .map((c) => c.replace(/^\n+/, "").replace(/\s+$/, ""))
    .filter((c) => c.trim());

  let title: string | null = null;
  if (chunks.length > 1 && !chunks[0].includes("\n") && chunks[0].length < 140) title = chunks.shift()!.trim();

  const sections: Section[] = chunks.map((chunk, i) => {
    if (/^IN WITNESS WHEREOF/i.test(chunk.trim())) {
      const [intro, ...parties] = chunk.split(/^\s*-{5,}\s*$/m);
      return {
        id: `s-${i}-signatures`,
        heading: null,
        label: "Signatures",
        blocks: parseBody(intro),
        signatories: parties.map(parseSignatory).filter((s): s is Signatory => s !== null),
      };
    }
    const lines = chunk.split("\n");
    const first = lines[0].trim();
    if (lines.length > 1 && HEADING.test(first)) {
      const label = sentenceCase(first.replace(/\s*\(.*\)$/, ""));
      return { id: `s-${i}-${slug(first)}`, heading: first, label, blocks: parseBody(lines.slice(1).join("\n")) };
    }
    return { id: `s-${i}-intro`, heading: null, label: i === 0 ? "Parties" : "Clause", blocks: parseBody(chunk) };
  });

  return { title, sections, words: clean.split(/\s+/).filter(Boolean).length };
}

/** "[MISSING: KEY]" markers the generator writes for empty fields. */
export const MISSING_TOKEN = /\[MISSING:\s*([^\]]+?)\s*\]/g;

/** Stable, readable name of a section for links: "payment-terms", "parties", "signatures". */
export function sectionSlug(section: Section): string {
  return section.id.replace(/^s-\d+-/, "");
}

/** Slug of the section a clause template writes (its first line is the heading), or null. */
export function headingSlug(clauseText: string): string | null {
  const first = clauseText.trim().split("\n")[0]?.trim() ?? "";
  return HEADING.test(first) ? slug(first) : null;
}

/** The section with this slug (or full id). */
export function findSection(doc: ParsedContract, slugOrId: string): Section | undefined {
  return doc.sections.find((s) => s.id === slugOrId || sectionSlug(s) === slugOrId);
}

/** First sentence of a section's text, blanks shown as "…", at most `max` characters. */
export function sectionSummary(section: Section, max = 160): string {
  const parts: string[] = [];
  for (const b of section.blocks) {
    if (b.kind === "para") parts.push(b.text);
    else if (b.kind === "clause") for (const p of b.parts) if (p.kind !== "table") parts.push(p.text);
    if (parts.join(" ").length > max * 2) break;
  }
  if (!parts.length && section.signatories?.length) {
    return section.signatories.map((s) => `${s.party}: ${s.name.replace(MISSING_TOKEN, "…")}`).join(" · ");
  }
  const text = parts
    .join(" ")
    .replace(MISSING_TOKEN, "…")
    .replace(/[\u0001\u0002]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const sentence = text.match(/^.*?[.;](?=\s|$)/)?.[0] ?? text;
  return sentence.length > max ? `${sentence.slice(0, max - 1).trimEnd()}…` : sentence;
}
