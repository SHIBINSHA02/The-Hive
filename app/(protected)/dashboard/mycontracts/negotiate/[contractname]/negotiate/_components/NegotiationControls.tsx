// The negotiation status panel: whose turn it is, what just changed (with line counts), where each
// side stands on approval, and only the actions that make sense right now.
"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Circle, Clock, GitCompare, Loader2, LogOut, RefreshCw, Send, Undo2, X } from "lucide-react";
import { getContractHref } from "@/components/dashboard/contractStatus";
import { Contract, ContractVersionView } from "@/types/contract";
import { btnInk, btnLine, focusRing, tile } from "@/components/contract/ui";
import { DiffStat } from "@/components/contract/DiffView";
import { authorName } from "@/components/contract/versionLabels";

interface NegotiationControlsProps {
  contract: Contract;
  versions: ContractVersionView[];
  /** +/- lines of the latest version against the one before it. */
  latestStat: { additions: number; deletions: number } | null;
  /** +/- lines of the unsent edits, when there are any. */
  draftStat: { additions: number; deletions: number } | null;
  isDirty: boolean;
  note: string;
  setNote: (s: string) => void;
  onReviewChanges: () => void;
  onPropose: () => void;
  onAgree: () => void;
  onCancel: () => void;
  onReject: () => void;
  /** Walk away from the deal (optional reason). The contract closes as terminated for both sides. */
  onTerminate: (reason: string) => void;
  isSubmitting: boolean;
  isAgreeing: boolean;
  isRejecting: boolean;
  isTerminating: boolean;
}

const btnGreen = btnInk.replace("bg-hv-brand text-white hover:bg-hv-brand-deep", "bg-hv-green text-white hover:opacity-90");
const spin = <Loader2 className="size-4 animate-spin" />;

export default function NegotiationControls({
  contract,
  versions,
  latestStat,
  draftStat,
  isDirty,
  note,
  setNote,
  onReviewChanges,
  onPropose,
  onAgree,
  onCancel,
  onReject,
  onTerminate,
  isSubmitting,
  isAgreeing,
  isRejecting,
  isTerminating,
}: NegotiationControlsProps) {
  const isOwner = contract.viewerRole === "owner";
  const [exitOpen, setExitOpen] = useState(false);
  const [exitReason, setExitReason] = useState("");
  const me = isOwner ? "owner" : "partyB";
  const isMyTurn = contract.currentTurn === me;
  const hasAgreed = isOwner ? contract.ownerAgreed : contract.partyBAgreed;
  const theyAgreed = isOwner ? contract.partyBAgreed : contract.ownerAgreed;
  const other = contract.counterpartyName || "the other party";

  const latest = versions[versions.length - 1];
  const fromThem = latest.author !== me && latest.author !== undefined;
  // Anyone who hasn't approved the current version can approve it, whoever's turn it is
  // (proposing or sending a version counts as approving it).
  const canApprove = !hasAgreed && !isDirty;
  // The last approval makes the contract active.
  const finalApproval = canApprove && !!theyAgreed;
  const canReject = isMyTurn && canApprove && latest.action === "proposed_edit" && fromThem && versions.length > 1;
  const prev = versions[versions.length - 2];
  // A renewal is its own contract; it links back to the one it renews.
  const renewedFrom = contract.renewedFrom;

  let title: string;
  let message: React.ReactNode;
  if (isMyTurn && isDirty) {
    title = "Your turn · unsent edits";
    message = <>Add a short note if you like, then press <b className="font-medium text-hv-ink">Propose changes</b> to send them to {other}.</>;
  } else if (finalApproval) {
    title = "Ready to start · your approval is the last step";
    message = (
      <>
        {other} approved version {latest.revision}. Approve it too and the contract becomes active. Want something changed? Edit it and
        propose changes instead.
      </>
    );
  } else if (canReject) {
    title = "Your turn · review their changes";
    message = (
      <>
        {authorName(latest, contract)} changed the text in version {latest.revision}. Look at what changed, then approve it, reject it
        (the text goes back to version {prev?.revision}), or edit it and send your own changes.
      </>
    );
  } else if (canApprove) {
    title = isMyTurn ? "Your turn · review the contract" : "Review the contract";
    message = <>Read version {latest.revision}. Approve it as it is, or edit the text or payments and propose your changes.</>;
  } else if (isMyTurn) {
    title = "Your turn";
    message = <>Edit the text or payments, then propose your changes to {other}.</>;
  } else if (hasAgreed) {
    title = `Waiting for ${other}`;
    message = <>You approved version {latest.revision}. When {other} approves it too, the contract starts. If they propose changes, you&apos;ll review them here.</>;
  } else {
    title = `Waiting for ${other}`;
    message = <>{other} is reviewing version {latest.revision}. You can edit again when they reply.</>;
  }

  const party = (name: string, agreed?: boolean) => (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium ${
        agreed ? "bg-hv-green-soft text-hv-green" : "bg-hv-chip text-hv-sub"
      }`}
    >
      {agreed ? <Check className="size-3.5" /> : <Circle className="size-3" />}
      {name} {agreed ? "approved" : name === "You" ? "haven't approved" : "hasn't approved"}
    </span>
  );

  return (
    <section className={tile}>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {/* Your move: green check. Waiting on them: grey clock. */}
          <span
            aria-hidden="true"
            className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${isMyTurn || canApprove ? "bg-hv-green-soft text-hv-green" : "bg-hv-chip text-hv-sub"}`}
          >
            {isMyTurn || canApprove ? <Check className="size-3.5" strokeWidth={2.5} /> : <Clock className="size-3.5" />}
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-lg font-medium tracking-[-0.02em] text-hv-ink">
              {title}
              {renewedFrom && (
                <Link
                  href={getContractHref(renewedFrom.id, renewedFrom.status)}
                  title={`Renewal of ${renewedFrom.title}`}
                  className="inline-flex items-center gap-1 rounded-full bg-hv-brand-soft px-2.5 py-0.5 text-xs font-medium text-hv-brand hover:underline"
                >
                  <RefreshCw className="size-3" /> Renewal <ArrowUpRight className="size-3" />
                </Link>
              )}
            </p>
            <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-hv-sub">{message}</p>

            {/* What changed most recently */}
            {!isDirty && latestStat && versions.length > 1 && (
              <button
                type="button"
                onClick={onReviewChanges}
                className={`mt-3 inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full bg-hv-chip px-4 py-1.5 text-sm text-hv-ink transition-colors hover:bg-hv-line ${focusRing}`}
              >
                <GitCompare className="size-4 text-hv-sub" />
                <span>
                  Version {latest.revision} by {authorName(latest, contract)}
                </span>
                <DiffStat additions={latestStat.additions} deletions={latestStat.deletions} className="text-xs" />
                <span className="font-medium text-hv-brand">See changes</span>
              </button>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {party("You", hasAgreed)}
              {party(other, theyAgreed)}
            </div>
            <p className="mt-2 text-xs text-hv-sub">The contract starts when you both approve the same version. Proposing changes counts as your approval and asks the other side to approve again.</p>
          </div>
        </div>

        {!isDirty && (canApprove || canReject || (hasAgreed && !theyAgreed)) && (
          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row-reverse sm:flex-wrap sm:items-center lg:justify-start">
            {canApprove && (
              <button
                type="button"
                onClick={onAgree}
                disabled={isAgreeing || isRejecting}
                className={`${btnGreen} h-12 w-full px-6 text-base shadow-sm sm:w-auto`}
              >
                {isAgreeing ? spin : <Check className="size-5" />}
                {finalApproval ? "Approve and start contract" : `Approve version ${latest.revision}`}
              </button>
            )}
            {canReject && (
              <button
                type="button"
                onClick={onReject}
                disabled={isRejecting || isAgreeing}
                className={`${btnLine} w-full sm:w-auto`}
                title={`Undo their changes: the text goes back to version ${prev?.revision} and it's ${other}'s turn again`}
              >
                {isRejecting ? spin : <X className="size-4" />}
                Reject changes
              </button>
            )}
            {hasAgreed && !isMyTurn && (
              <button type="button" onClick={onReject} disabled={isRejecting} className={`${btnLine} w-full sm:w-auto`}>
                {isRejecting ? spin : <Undo2 className="size-4" />}
                Withdraw approval
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sending your edits */}
      {isMyTurn && isDirty && (
        <div className="mt-5 rounded-2xl bg-hv-brand-soft/50 p-4 ring-1 ring-hv-brand/20">
          {!hasAgreed && (
            <p className="mb-3 text-xs text-hv-sub">Approving is paused while you have unsent edits. Propose them (that counts as your approval) or discard them.</p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-sm font-medium text-hv-ink">Your edits</p>
            {draftStat && (draftStat.additions > 0 || draftStat.deletions > 0) ? (
              <DiffStat additions={draftStat.additions} deletions={draftStat.deletions} className="text-xs" />
            ) : (
              <span className="text-xs text-hv-sub">payment terms changed</span>
            )}
            <button type="button" onClick={onReviewChanges} className={`ml-auto text-sm font-medium text-hv-brand hover:underline ${focusRing}`}>
              Review my edits
            </button>
          </div>
          <label className="mt-3 block">
            <span className="sr-only">Note for {other}</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder={`Note for ${other} (optional), e.g. "Raised the fee to cover the extra pages"`}
              className="w-full resize-y rounded-xl bg-white px-3.5 py-2.5 text-sm text-hv-ink outline-none ring-1 ring-hv-line placeholder:text-hv-muted focus:ring-2 focus:ring-hv-brand"
            />
          </label>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onCancel} disabled={isSubmitting} className={btnLine}>
              <Undo2 className="size-4" />
              Discard edits
            </button>
            <button type="button" onClick={onPropose} disabled={isSubmitting} className={btnInk}>
              {isSubmitting ? spin : <Send className="size-4" />}
              Propose changes
            </button>
          </div>
        </div>
      )}

      {/* Exit the deal: either side can walk away before it starts. */}
      {exitOpen ? (
        <div className="mt-5 rounded-2xl bg-hv-red-soft p-4 sm:p-5">
          <p className="flex items-center gap-2 text-[15px] font-medium text-hv-red">
            <LogOut className="size-4" /> Exit this deal?
          </p>
          <p className="mt-1 text-sm leading-relaxed text-hv-body">
            The negotiation stops for both of you and the contract closes as terminated. It stays in both your
            histories, and either of you can renew it later as a new contract. This can&apos;t be undone.
          </p>
          <label className="mt-3 block">
            <span className="mb-1.5 block text-sm font-medium text-hv-ink">
              Reason <span className="font-normal text-hv-sub">(optional, {other} will see it)</span>
            </span>
            <textarea
              value={exitReason}
              onChange={(e) => setExitReason(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="e.g. We couldn't agree on the budget"
              className="w-full resize-y rounded-xl bg-white px-3.5 py-2.5 text-[15px] text-hv-ink outline-none focus:outline-2 focus:outline-hv-red"
            />
          </label>
          <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setExitOpen(false)} disabled={isTerminating} className={btnLine}>
              Stay in the deal
            </button>
            <button
              type="button"
              onClick={() => onTerminate(exitReason.trim())}
              disabled={isTerminating}
              className={`inline-flex h-11 items-center justify-center gap-2 rounded-full bg-hv-red px-5 text-[15px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 ${focusRing}`}
            >
              {isTerminating ? spin : <LogOut className="size-4" />}
              Exit deal
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 flex items-center justify-between gap-3 border-t border-hv-line pt-4">
          <p className="text-sm text-hv-sub">Can&apos;t reach an agreement?</p>
          <button
            type="button"
            onClick={() => setExitOpen(true)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-hv-red shadow-[inset_0_0_0_1px_var(--hv-line-strong)] transition-colors hover:bg-hv-red-soft ${focusRing}`}
          >
            <LogOut className="size-4" /> Exit deal
          </button>
        </div>
      )}
    </section>
  );
}
