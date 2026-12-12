// The negotiation editor's Document tab. Three views of the contract text:
//   Changes - a GitHub-style diff: the latest proposal, your unsent edits, or any two versions
//   Edit    - the text, with every line you changed marked as you type (read-only when it isn't your turn)
//   History - every version, newest first, like a commit list: who, when, their note, +/- lines
"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, Eye, GitCommitHorizontal, GitCompare, History, PencilLine, RotateCcw } from "lucide-react";
import DiffView, { DiffStat } from "@/components/contract/DiffView";
import HighlightEditor from "@/components/contract/HighlightEditor";
import { diffText } from "@/lib/contractVersions";
import { formatDate } from "@/components/dashboard/contractStatus";
import { focusRing } from "@/components/contract/ui";
import type { Contract, ContractVersionView } from "@/types/contract";
import { versionsOf, describeVersion } from "@/components/contract/versionLabels";

export { versionsOf };

type Mode = "changes" | "edit" | "history";
type Head = number | "draft"; // a revision, or the unsent text in the editor
type Preset = "latest" | "mine" | "custom";

export default function NegotiationDocument({
  contract,
  editContent,
  setEditContent,
  isMyTurn,
  initialMode,
}: {
  contract: Contract;
  editContent: string;
  setEditContent: (s: string) => void;
  isMyTurn: boolean;
  /** Which view to open on; by default whatever needs attention. */
  initialMode?: Mode;
}) {
  const versions = useMemo(() => versionsOf(contract), [contract]);
  const latest = versions[versions.length - 1];
  const parent = versions[versions.length - 2];
  const current = contract.contractContent || "";
  const dirty = isMyTurn && editContent !== current;
  const me = contract.viewerRole === "owner" ? "owner" : "partyB";
  const incoming = !!parent && latest.author !== me && latest.action !== "created";

  // Open on what needs attention: their new changes, otherwise the editor.
  const [mode, setMode] = useState<Mode>(initialMode ?? (incoming || !isMyTurn ? (parent ? "changes" : "edit") : "edit"));
  const [preset, setPreset] = useState<Preset>(dirty ? "mine" : "latest");
  const [base, setBase] = useState<number>(parent?.revision ?? latest.revision);
  const [head, setHead] = useState<Head>(latest.revision);

  const textOf = (h: Head) => (h === "draft" ? editContent : versions.find((v) => v.revision === h)?.content ?? "");
  const labelOf = (h: Head) => (h === "draft" ? "your edits" : `version ${h}`);

  const mineStat = useMemo(() => (dirty ? diffText(current, editContent) : null), [dirty, current, editContent]);
  // Change counts for each version against the one before it (History list).
  const stats = useMemo(
    () => versions.map((v, i) => (i === 0 ? null : diffText(versions[i - 1].content, v.content))),
    [versions]
  );

  // What the Changes view compares.
  let cmp: { base: Head; head: Head };
  if (preset === "mine" && dirty) cmp = { base: latest.revision, head: "draft" };
  else if (preset === "custom") cmp = { base, head };
  else cmp = { base: parent?.revision ?? latest.revision, head: latest.revision };
  const headVersion = cmp.head === "draft" ? null : versions.find((v) => v.revision === cmp.head);

  const openCompare = (b: number, h: Head) => {
    setBase(b);
    setHead(h);
    setPreset("custom");
    setMode("changes");
  };

  const tabBtn = (on: boolean) =>
    `inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors ${focusRing} ${
      on ? "bg-hv-ink text-white" : "text-hv-sub hover:bg-hv-chip hover:text-hv-ink"
    }`;
  const chipBtn = (on: boolean) =>
    `inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors ${focusRing} ${
      on ? "bg-hv-brand-soft text-hv-brand ring-1 ring-hv-brand/30" : "bg-hv-chip text-hv-sub hover:text-hv-ink"
    }`;
  const select = `h-9 appearance-none rounded-full bg-hv-chip pl-3.5 pr-9 text-sm font-medium text-hv-ink ${focusRing}`;

  return (
    <section className="flex flex-col p-3 sm:p-6">
      {/* Title + views: pinned under the page's tab bar while the document scrolls (wide screens). */}
      <div className="flex flex-wrap items-center justify-between gap-3 xl:sticky xl:top-10 xl:z-10 xl:-mx-6 xl:-mt-6 xl:rounded-t-[1.75rem] xl:bg-hv-card/95 xl:px-6 xl:pb-3 xl:pt-6 xl:backdrop-blur">
        <div className="min-w-0">
          <h2 className="text-lg font-medium tracking-[-0.02em] text-hv-ink">Document</h2>
          <p className="text-sm text-hv-sub">
            Version {latest.revision}
            {latest.updatedAt && <> · {formatDate(latest.updatedAt)}</>}
            {dirty && <span className="font-medium text-hv-brand"> · unsent edits</span>}
          </p>
        </div>
        <div role="tablist" aria-label="Document view" className="flex flex-wrap gap-1 rounded-full bg-hv-chip/60 p-1">
          <button role="tab" aria-selected={mode === "changes"} type="button" onClick={() => setMode("changes")} className={tabBtn(mode === "changes")}>
            <GitCompare className="size-4" /> Changes
            {incoming && mode !== "changes" && <span className="size-2 rounded-full bg-hv-brand" aria-label="new" />}
          </button>
          <button role="tab" aria-selected={mode === "edit"} type="button" onClick={() => setMode("edit")} className={tabBtn(mode === "edit")}>
            {isMyTurn ? <PencilLine className="size-4" /> : <Eye className="size-4" />} {isMyTurn ? "Edit" : "Read"}
            {dirty && <span className="size-2 rounded-full bg-hv-brand" aria-label="unsent edits" />}
          </button>
          <button role="tab" aria-selected={mode === "history"} type="button" onClick={() => setMode("history")} className={tabBtn(mode === "history")}>
            <History className="size-4" /> History <span className="tabular-nums opacity-60">{versions.length}</span>
          </button>
        </div>
      </div>

      {/* ---------------- CHANGES ---------------- */}
      {mode === "changes" && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm text-hv-sub">Show</span>
            {parent && (
              <button type="button" aria-pressed={preset === "latest"} onClick={() => setPreset("latest")} className={chipBtn(preset === "latest")}>
                Latest changes · v{parent.revision} → v{latest.revision}
              </button>
            )}
            {dirty && (
              <button type="button" aria-pressed={preset === "mine"} onClick={() => setPreset("mine")} className={chipBtn(preset === "mine")}>
                Your unsent edits
                {mineStat && <span className="tabular-nums opacity-80">+{mineStat.additions} −{mineStat.deletions}</span>}
              </button>
            )}
            {versions.length > 1 && (
              <button type="button" aria-pressed={preset === "custom"} onClick={() => setPreset("custom")} className={chipBtn(preset === "custom")}>
                Compare any two versions
              </button>
            )}
          </div>

          {preset === "custom" && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-hv-chip/60 p-3">
              <label className="relative">
                <span className="sr-only">From</span>
                <select value={base} onChange={(e) => setBase(Number(e.target.value))} className={select}>
                  {versions.map((v) => (
                    <option key={v.revision} value={v.revision}>
                      Version {v.revision}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-hv-sub" />
              </label>
              <ArrowRight className="size-4 text-hv-sub" />
              <label className="relative">
                <span className="sr-only">To</span>
                <select value={String(head)} onChange={(e) => setHead(e.target.value === "draft" ? "draft" : Number(e.target.value))} className={select}>
                  {versions.map((v) => (
                    <option key={v.revision} value={v.revision}>
                      Version {v.revision}
                      {v.revision === latest.revision ? " (current)" : ""}
                    </option>
                  ))}
                  {dirty && <option value="draft">Your unsent edits</option>}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-hv-sub" />
              </label>
            </div>
          )}

          {/* Who made the version being shown, and their note */}
          {cmp.head === "draft" ? (
            <p className="text-sm text-hv-sub">
              Your edits on top of version {latest.revision}. They aren&apos;t sent until you press <strong className="font-medium text-hv-ink">Propose changes</strong>.
            </p>
          ) : (
            headVersion && <VersionHeader v={headVersion} contract={contract} />
          )}

          {versions.length < 2 && cmp.head !== "draft" ? (
            <div className="rounded-2xl bg-hv-chip px-4 py-10 text-center sm:px-6 sm:py-10">
              <p className="text-[15px] font-medium text-hv-ink">This is the first version</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-hv-sub">
                Nothing has changed yet. When someone edits the text, each change shows up here line by line.
              </p>
            </div>
          ) : (
            <DiffView
              oldText={textOf(cmp.base)}
              newText={textOf(cmp.head)}
              oldLabel={labelOf(cmp.base)}
              newLabel={labelOf(cmp.head)}
              emptyMessage={`${labelOf(cmp.head).replace(/^./, (c) => c.toUpperCase())} has the same text as ${labelOf(cmp.base)}.`}
            />
          )}
        </div>
      )}

      {/* ---------------- EDIT / READ ---------------- */}
      {mode === "edit" && (
        <div className="mt-5 space-y-3">
          {isMyTurn ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-hv-chip/60 px-4 py-3 text-sm">
              <span className="text-hv-sub">Changed lines are marked:</span>
              <span className="inline-flex items-center gap-1.5 text-hv-body">
                <span className="h-3.5 w-[3px] rounded bg-hv-green" /> new
              </span>
              <span className="inline-flex items-center gap-1.5 text-hv-body">
                <span className="h-3.5 w-[3px] rounded bg-hv-brand" /> edited
              </span>
              <span className="inline-flex items-center gap-1.5 text-hv-body">
                <span className="rounded-full bg-hv-red px-1.5 text-[10px] font-semibold leading-4 text-white">−1</span> removed here
              </span>
              {mineStat && (
                <button
                  type="button"
                  onClick={() => {
                    setPreset("mine");
                    setMode("changes");
                  }}
                  className={`ml-auto inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 font-medium text-hv-brand ring-1 ring-hv-line hover:ring-hv-brand ${focusRing}`}
                >
                  <DiffStat additions={mineStat.additions} deletions={mineStat.deletions} /> Review my edits
                </button>
              )}
            </div>
          ) : (
            <p className="rounded-2xl bg-hv-chip/60 px-4 py-3 text-sm text-hv-sub">
              Read only: it&apos;s {contract.counterpartyName || "the other party"}&apos;s turn. You can edit when they send it back.
            </p>
          )}
          <HighlightEditor value={isMyTurn ? editContent : current} onChange={setEditContent} base={current} readOnly={!isMyTurn} />
        </div>
      )}

      {/* ---------------- HISTORY ---------------- */}
      {mode === "history" && (
        <ol className="relative mt-5">
          {dirty && (
            <HistoryRow
              dot="draft"
              title="Your unsent edits"
              sub="Not sent yet"
              stat={mineStat}
              actions={
                <button type="button" onClick={() => openCompare(latest.revision, "draft")} className={rowBtn}>
                  <GitCompare className="size-3.5" /> View changes
                </button>
              }
            />
          )}
          {[...versions].reverse().map((v, r) => {
            const i = versions.length - 1 - r;
            const isLatest = i === versions.length - 1;
            return (
              <HistoryRow
                key={v.revision}
                dot={isLatest ? "current" : "past"}
                last={i === 0}
                badge={`v${v.revision}`}
                title={describeVersion(v, contract)}
                sub={[formatDate(v.updatedAt) ?? null, isLatest ? "current version" : null].filter(Boolean).join(" · ")}
                message={v.message}
                stat={stats[i]}
                actions={
                  <>
                    {i > 0 && (
                      <button type="button" onClick={() => openCompare(versions[i - 1].revision, v.revision)} className={rowBtn}>
                        <GitCompare className="size-3.5" /> View changes
                      </button>
                    )}
                    {isMyTurn && !isLatest && v.content !== editContent && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditContent(v.content);
                          setMode("edit");
                        }}
                        className={rowBtn}
                        title="Put this version's text in the editor. Nothing is sent until you propose it."
                      >
                        <RotateCcw className="size-3.5" /> Use this text
                      </button>
                    )}
                  </>
                }
              />
            );
          })}
        </ol>
      )}
    </section>
  );
}

const rowBtn = `inline-flex h-8 items-center gap-1.5 rounded-full bg-hv-chip px-3 text-xs font-medium text-hv-ink transition-colors hover:bg-hv-line ${focusRing}`;

function VersionHeader({ v, contract }: { v: ContractVersionView; contract: Contract }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-hv-chip/60 px-4 py-3">
      <GitCommitHorizontal className="mt-0.5 size-5 shrink-0 text-hv-sub" />
      <div className="min-w-0">
        <p className="text-sm text-hv-ink">
          <span className="font-medium">{describeVersion(v, contract)}</span>
          <span className="text-hv-sub">
            {" "}
            · version {v.revision}
            {v.updatedAt && <> · {formatDate(v.updatedAt)}</>}
          </span>
        </p>
        {v.message && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-hv-body">&ldquo;{v.message}&rdquo;</p>}
      </div>
    </div>
  );
}

function HistoryRow({
  dot,
  last,
  badge,
  title,
  sub,
  message,
  stat,
  actions,
}: {
  dot: "draft" | "current" | "past";
  last?: boolean;
  badge?: string;
  title: string;
  sub?: string;
  message?: string;
  stat?: { additions: number; deletions: number; same?: boolean } | null;
  actions?: React.ReactNode;
}) {
  return (
    <li className="relative flex gap-3 pb-5">
      {!last && <span aria-hidden="true" className="absolute bottom-0 left-[0.6875rem] top-7 w-px bg-hv-line" />}
      <span
        className={`relative mt-1 grid size-[1.375rem] shrink-0 place-items-center rounded-full ${
          dot === "current" ? "bg-hv-brand" : dot === "draft" ? "border-2 border-dashed border-hv-brand bg-white" : "bg-white ring-1 ring-hv-line-strong"
        }`}
      >
        {dot === "current" && <span className="size-1.5 rounded-full bg-white" />}
      </span>
      <div className="min-w-0 flex-1 rounded-2xl bg-white px-4 py-3 ring-1 ring-hv-line">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {badge && <span className="rounded-md bg-hv-chip px-1.5 py-0.5 font-mono text-xs text-hv-sub">{badge}</span>}
          <span className="text-sm font-medium text-hv-ink">{title}</span>
          {stat && !stat.same && <DiffStat additions={stat.additions} deletions={stat.deletions} className="ml-auto text-xs" />}
          {stat?.same && <span className="ml-auto text-xs text-hv-sub">no text changes</span>}
        </div>
        {sub && <p className="mt-0.5 text-xs text-hv-sub">{sub}</p>}
        {message && <p className="mt-2 whitespace-pre-wrap break-words border-l-2 border-hv-line pl-3 text-sm text-hv-body">{message}</p>}
        {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </li>
  );
}
