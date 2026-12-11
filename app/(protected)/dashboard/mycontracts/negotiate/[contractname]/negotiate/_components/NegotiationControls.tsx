// Whose turn it is, one line on what to do next, and the actions that fit right now.
"use client";

import { Check, Loader2, Send, Undo2, X } from "lucide-react";
import { Contract } from "@/types/contract";
import { btnInk, btnLine, focusRing, tile } from "@/components/contract/ui";

interface NegotiationControlsProps {
  contract: Contract;
  isDirty: boolean;
  onPropose: () => void;
  onAgree: () => void;
  onCancel: () => void;
  onReject: () => void;
  onTerminate: () => void;
  isSubmitting: boolean;
  isAgreeing: boolean;
  isRejecting: boolean;
  isTerminating: boolean;
}

const btnGreen = btnInk.replace("bg-hv-brand text-white hover:bg-hv-brand-deep", "bg-hv-green text-white hover:opacity-90");

const spin = <Loader2 className="size-4 animate-spin" />;

export default function NegotiationControls({
  contract,
  isDirty,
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
  const isOwner = contract?.viewerRole === "owner";
  const isMyTurn = contract?.currentTurn === (isOwner ? "owner" : "partyB");
  const hasAgreed = isOwner ? contract?.ownerAgreed : contract?.partyBAgreed;
  const counterpartyAgreed = isOwner ? contract?.partyBAgreed : contract?.ownerAgreed;
  const other = contract.counterpartyName || "the other party";

  // Is there a proposal from the other side to respond to?
  const hasHistoryFromOthers = contract?.versionHistory?.some(
    (v) => v.updatedBy !== (isOwner ? contract?.ownerId : contract?.partyB_ClerkId),
  );
  const hasCounterpartyProposal = hasHistoryFromOthers || (contract?.contractStatus === "sent_for_review" && !isOwner);
  const canRespond = isMyTurn && !hasAgreed && !isDirty && hasCounterpartyProposal;

  const message = isMyTurn
    ? isDirty
      ? `You have unsent edits. Propose them to send them to ${other}.`
      : canRespond
        ? `${other} sent changes. Approve them, reject them, or edit and send your own.`
        : "Edit the document or payments below, then propose your changes."
    : hasAgreed
      ? `You approved this version. Waiting for ${other}.`
      : `${other} is reviewing. You can edit again when it's your turn.`;

  return (
    <section className={tile}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className={`mt-2.5 size-2.5 shrink-0 rounded-full ${isMyTurn ? "bg-hv-green" : "bg-amber-500"}`} />
          <div className="min-w-0">
            <p className="text-lg font-medium tracking-[-0.02em] text-hv-ink">{isMyTurn ? "Your turn" : `Waiting for ${other}`}</p>
            <p className="mt-0.5 text-[15px] text-hv-sub">{message}</p>
            {(hasAgreed || counterpartyAgreed) && (
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-hv-green">
                {hasAgreed && (
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="size-4" /> You agreed
                  </span>
                )}
                {counterpartyAgreed && (
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="size-4" /> {contract.counterpartyName || "Other party"} agreed
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          {canRespond && (
            <>
              <button type="button" onClick={onReject} disabled={isRejecting || isSubmitting} className={btnLine}>
                {isRejecting ? spin : <X className="size-4" />}
                Reject
              </button>
              <button
                type="button"
                onClick={onAgree}
                disabled={isAgreeing || isSubmitting}
                className={btnGreen}
              >
                {isAgreeing ? spin : <Check className="size-4" />}
                Approve
              </button>
            </>
          )}

          {isMyTurn && isDirty && (
            <button type="button" onClick={onCancel} disabled={isSubmitting} className={btnLine}>
              <Undo2 className="size-4" />
              Discard edits
            </button>
          )}

          {isMyTurn && (
            <button type="button" onClick={onPropose} disabled={!isDirty || isSubmitting} className={btnInk}>
              {isSubmitting ? spin : <Send className="size-4" />}
              Propose changes
            </button>
          )}

          {hasAgreed && !isMyTurn && (
            <button type="button" onClick={onReject} disabled={isRejecting || isSubmitting} className={btnLine}>
              {isRejecting ? spin : <Undo2 className="size-4" />}
              Withdraw agreement
            </button>
          )}
        </div>
      </div>

      <div className="mt-5 flex justify-end border-t border-hv-line pt-4">
        <button
          type="button"
          onClick={onTerminate}
          disabled={isTerminating}
          className={`inline-flex items-center gap-1.5 rounded-full text-sm font-medium text-hv-red hover:underline disabled:opacity-50 ${focusRing}`}
        >
          {isTerminating && <Loader2 className="size-3.5 animate-spin" />}
          End negotiation
        </button>
      </div>
    </section>
  );
}
