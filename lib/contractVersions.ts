// lib/contractVersions.ts
// Version management for contract text, like commits in git:
//   - every version is the FULL text of the contract after a change (revision 1, 2, 3 ...)
//   - a line diff (Myers) between any two versions, with word-level highlights inside changed lines
// Pure functions, no imports: used by the API routes (to write history) and by the UI (to show it).

/* ------------------------------------------------------------------------------------------------
 * Versions
 * ---------------------------------------------------------------------------------------------- */

export type VersionAction = "created" | "proposed_edit" | "reverted" | "accepted" | "edited" | "renewed";

/** A stored history entry (Contract.versionHistory). Entries written before revisions existed have no `revision`. */
export interface RawVersion {
  revision?: number;
  updatedBy?: string;
  updatedAt?: Date | string;
  contentSnapshot?: string;
  action?: string;
  message?: string;
}

/** One version of the contract text: `content` is the whole document after this change. */
export interface ContractVersion {
  revision: number;
  content: string;
  updatedBy?: string;
  updatedAt?: Date | string;
  action: VersionAction;
  message?: string;
}

const ACTIONS: VersionAction[] = ["created", "proposed_edit", "reverted", "accepted", "edited", "renewed"];
const asAction = (a?: string): VersionAction => (ACTIONS.includes(a as VersionAction) ? (a as VersionAction) : "edited");

/**
 * Turns whatever is stored into a clean list of versions, oldest first, ending with `currentContent`.
 *
 * Older entries (no `revision`) were written with mixed meanings: a "proposed_edit" stored the text
 * from BEFORE the edit, while "reverted" / "accepted" stored the text at that moment. This rebuilds
 * the after-state of each change from the entry that follows it (or the live text for the last one).
 */
export function normalizeVersions(
  history: RawVersion[] | undefined | null,
  currentContent: string,
  createdAt?: Date | string
): ContractVersion[] {
  const entries = (history ?? []).filter(Boolean);
  const out: ContractVersion[] = [];
  const push = (v: Omit<ContractVersion, "revision">) => out.push({ ...v, revision: out.length + 1 });
  const last = () => out[out.length - 1];

  entries.forEach((e, i) => {
    const snap = e.contentSnapshot ?? "";
    if (typeof e.revision === "number") {
      // Already in the new format: the snapshot is the text after the change.
      push({ content: snap, updatedBy: e.updatedBy, updatedAt: e.updatedAt, action: asAction(e.action), message: e.message });
      return;
    }

    if (e.action === "proposed_edit") {
      // Legacy: snapshot = text before the edit; the text after it is where the next entry starts.
      const next = entries[i + 1];
      const after = next ? next.contentSnapshot ?? "" : currentContent;
      if (!out.length) push({ content: snap, updatedAt: createdAt ?? e.updatedAt, action: "created" });
      else if (last().content !== snap) push({ content: snap, updatedAt: e.updatedAt, action: "edited" });
      if (after !== last().content) push({ content: after, updatedBy: e.updatedBy, updatedAt: e.updatedAt, action: "proposed_edit", message: e.message });
      return;
    }

    // Legacy "reverted" / "accepted" / anything else: snapshot = text at that moment.
    if (!out.length) push({ content: snap, updatedAt: createdAt ?? e.updatedAt, action: "created" });
    if (e.action === "accepted" || last().content !== snap) {
      push({ content: snap, updatedBy: e.updatedBy, updatedAt: e.updatedAt, action: asAction(e.action), message: e.message });
    }
  });

  if (!out.length) push({ content: currentContent, updatedAt: createdAt, action: "created" });
  // The live text changed without a history entry (e.g. edited as a draft): that is a version too.
  else if (last().content !== currentContent) push({ content: currentContent, updatedAt: undefined, action: "edited" });

  return out;
}

/** Versions in the shape stored in Contract.versionHistory. */
export function toStoredHistory(versions: ContractVersion[]) {
  return versions.map((v) => ({
    revision: v.revision,
    updatedBy: v.updatedBy,
    updatedAt: v.updatedAt ? new Date(v.updatedAt) : new Date(),
    contentSnapshot: v.content,
    action: v.action,
    ...(v.message ? { message: v.message } : {}),
  }));
}

/**
 * Normalized history with one more version on the end (the "commit").
 * Use when the text changes or both parties agree.
 */
export function appendVersion(
  history: RawVersion[] | undefined | null,
  previousContent: string,
  next: { content: string; updatedBy: string; action: VersionAction; message?: string },
  createdAt?: Date | string
) {
  const versions = normalizeVersions(history, previousContent, createdAt);
  versions.push({
    revision: versions.length + 1,
    content: next.content,
    updatedBy: next.updatedBy,
    updatedAt: new Date(),
    action: next.action,
    message: next.message?.trim().slice(0, 500) || undefined,
  });
  return toStoredHistory(versions);
}

/* ------------------------------------------------------------------------------------------------
 * Diff
 * ---------------------------------------------------------------------------------------------- */

type Op = { type: "equal" | "insert" | "delete"; aIndex: number; bIndex: number };

/** Myers O(ND) diff of two sequences. Returns one op per element, in order. */
function myers<T>(a: T[], b: T[]): Op[] {
  // Trim the common start and end: most edits touch a few lines of a long document.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const A = a.slice(start, endA);
  const B = b.slice(start, endB);
  const n = A.length;
  const m = B.length;
  const max = n + m;
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];

  let found = n === 0 && m === 0;
  for (let d = 0; d <= max && !found; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && A[x] === B[y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = true;
        break;
      }
    }
  }

  // Walk the trace backwards to recover the edit script.
  const middle: Op[] = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d >= 0 && (x > 0 || y > 0); d--) {
    const vd = trace[d];
    const k = x - y;
    const prevK = k === -d || (k !== d && vd[offset + k - 1] < vd[offset + k + 1]) ? k + 1 : k - 1;
    const prevX = vd[offset + prevK];
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      middle.push({ type: "equal", aIndex: start + x - 1, bIndex: start + y - 1 });
      x--;
      y--;
    }
    if (d > 0) {
      if (x === prevX) middle.push({ type: "insert", aIndex: start + x, bIndex: start + y - 1 });
      else middle.push({ type: "delete", aIndex: start + x - 1, bIndex: start + y });
      x = prevX;
      y = prevY;
    }
  }
  middle.reverse();

  const ops: Op[] = [];
  for (let i = 0; i < start; i++) ops.push({ type: "equal", aIndex: i, bIndex: i });
  ops.push(...middle);
  for (let i = 0; i < a.length - endA; i++) ops.push({ type: "equal", aIndex: endA + i, bIndex: endB + i });
  return ops;
}

export interface Segment {
  text: string;
  /** Part of the line that was added (on "add" lines) or removed (on "del" lines). */
  changed: boolean;
}

export interface DiffLine {
  kind: "context" | "add" | "del";
  /** Line number in the old text (context and removed lines). */
  oldNo?: number;
  /** Line number in the new text (context and added lines). */
  newNo?: number;
  text: string;
  /** Word-level highlights when this line is a modified version of a line on the other side. */
  segments?: Segment[];
}

export interface TextDiff {
  lines: DiffLine[];
  additions: number;
  deletions: number;
  /** True when the two texts are identical. */
  same: boolean;
}

const splitLines = (s: string) => (s ? s.replace(/\r\n?/g, "\n").split("\n") : []);
// Words, runs of spaces and single punctuation marks, so highlights land on whole words.
const tokenize = (s: string) => s.match(/[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu) ?? [];

/** Word-level diff of one removed line against the added line that replaced it. */
function wordDiff(oldText: string, newText: string): { del: Segment[]; add: Segment[] } | null {
  const a = tokenize(oldText);
  const b = tokenize(newText);
  const ops = myers(a, b);
  const del: Segment[] = [];
  const add: Segment[] = [];
  let same = 0;
  const pushSeg = (list: Segment[], text: string, changed: boolean) => {
    const prev = list[list.length - 1];
    if (prev && prev.changed === changed) prev.text += text;
    else list.push({ text, changed });
  };
  for (const op of ops) {
    if (op.type === "equal") {
      same += a[op.aIndex].trim() ? a[op.aIndex].length : 0;
      pushSeg(del, a[op.aIndex], false);
      pushSeg(add, b[op.bIndex], false);
    } else if (op.type === "delete") pushSeg(del, a[op.aIndex], true);
    else pushSeg(add, b[op.bIndex], true);
  }
  // Too little in common: the line was rewritten, so mark it whole instead of confetti.
  const size = Math.max(oldText.replace(/\s/g, "").length, newText.replace(/\s/g, "").length, 1);
  return same / size >= 0.35 ? { del: tidy(del), add: tidy(add) } : null;
}

/** Joins changed pieces split only by one punctuation mark or a space ("2,400" -> one highlight, not two). */
function tidy(list: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const prev = out[out.length - 1];
    const next = list[i + 1];
    if (!s.changed && prev?.changed && next?.changed && s.text.length === 1) {
      prev.text += s.text + next.text;
      i++;
    } else if (prev && prev.changed === s.changed) prev.text += s.text;
    else out.push({ ...s });
  }
  return out;
}

/** Line diff of two texts, every line included (collapse long unchanged runs when showing it). */
export function diffText(oldText: string, newText: string): TextDiff {
  const a = splitLines(oldText);
  const b = splitLines(newText);
  const ops = myers(a, b);
  const lines: DiffLine[] = [];
  let additions = 0;
  let deletions = 0;

  for (let i = 0; i < ops.length; ) {
    const op = ops[i];
    if (op.type === "equal") {
      lines.push({ kind: "context", oldNo: op.aIndex + 1, newNo: op.bIndex + 1, text: a[op.aIndex] });
      i++;
      continue;
    }
    // A change block: removed lines then added lines, like a git hunk body.
    const dels: Op[] = [];
    const adds: Op[] = [];
    while (i < ops.length && ops[i].type !== "equal") {
      if (ops[i].type === "delete") dels.push(ops[i]);
      else adds.push(ops[i]);
      i++;
    }
    const delLines: DiffLine[] = dels.map((d) => ({ kind: "del", oldNo: d.aIndex + 1, text: a[d.aIndex] }));
    const addLines: DiffLine[] = adds.map((d) => ({ kind: "add", newNo: d.bIndex + 1, text: b[d.bIndex] }));
    // Pair removed and added lines one to one, so an edited sentence shows exactly which words changed.
    for (let p = 0; p < Math.min(delLines.length, addLines.length); p++) {
      if (!delLines[p].text.trim() || !addLines[p].text.trim()) continue;
      const w = wordDiff(delLines[p].text, addLines[p].text);
      if (w) {
        delLines[p].segments = w.del;
        addLines[p].segments = w.add;
      }
    }
    deletions += delLines.length;
    additions += addLines.length;
    lines.push(...delLines, ...addLines);
  }

  return { lines, additions, deletions, same: additions === 0 && deletions === 0 };
}

/** Per-line status of `newText` against `baseText`, for marking lines in an editor gutter. */
export type LineMark = "same" | "added" | "modified";
export function lineMarks(baseText: string, newText: string): { marks: LineMark[]; removedBefore: number[] } {
  const L = diffText(baseText, newText).lines;
  const total = Math.max(splitLines(newText).length, 1);
  const marks: LineMark[] = Array(total).fill("same");
  // removedBefore[i] = old lines removed just before new line i (index `total` = after the last line).
  const removedBefore: number[] = Array(total + 1).fill(0);
  let i = 0;
  while (i < L.length) {
    if (L[i].kind === "context") {
      i++;
      continue;
    }
    let dels = 0;
    const added: number[] = [];
    while (i < L.length && L[i].kind !== "context") {
      if (L[i].kind === "del") dels++;
      else added.push(L[i].newNo! - 1);
      i++;
    }
    added.forEach((idx, p) => (marks[idx] = p < dels ? "modified" : "added"));
    const gone = dels - added.length;
    if (gone > 0) {
      const at = added.length ? added[added.length - 1] + 1 : i < L.length ? L[i].newNo! - 1 : total;
      removedBefore[Math.min(at, total)] += gone;
    }
  }
  return { marks, removedBefore };
}
