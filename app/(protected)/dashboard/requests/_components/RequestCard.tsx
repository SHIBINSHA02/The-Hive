// app/(protected)/dashboard/requests/_components/RequestCard.tsx
// A contract request in the soft-tile style shared with My contracts: white tile, large radius,
// details in an inset grey panel, no status pills (the group heading says who acts next). The whole tile opens the contract; the action
// buttons sit above that link. Must render inside a .hive-site wrapper.
"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Undo2 } from "lucide-react";
import { Contract } from "@/types/contract";
import { getContractHref, formatDate, initials, timeAgo } from "@/components/dashboard/contractStatus";

export type RequestContract = Contract & { updatedAt?: string | null };

interface RequestCardProps {
  contract: RequestContract;
  isOutbox: boolean;
  onWithdraw?: (contract: RequestContract) => void;
}

/** Withdrawing (back to draft) is only possible while the request is out and not yet locked. */
export function canWithdraw(c: Contract, isOutbox: boolean): boolean {
  return isOutbox && ["sent_for_review", "in_negotiation"].includes(c.contractStatus);
}

export function isMyTurn(c: Contract): boolean {
  return Boolean(c.currentTurn && c.viewerRole && c.currentTurn === c.viewerRole);
}

function Avatar({ src, name }: { src?: string; name?: string }) {
  const [failed, setFailed] = useState(false);
  const showImg = src && src.trim() !== "" && !failed;
  return (
    <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-hv-chip">
      {showImg ? (
        <img src={src} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <span className="text-sm font-semibold text-hv-sub">{initials(name)}</span>
      )}
    </span>
  );
}

export default function RequestCard({ contract, isOutbox, onWithdraw }: RequestCardProps) {
  const id = contract._id || contract.contractId;
  const href = getContractHref(id, contract.contractStatus);
  const title = contract.contractTitle || "Untitled contract";
  const company = contract.companyName || "Unknown company";
  const description = contract.summary || contract.description || "";
  const start = formatDate(contract.startDate);
  const end = formatDate(contract.deadline);
  const updated = timeAgo(contract.updatedAt);
  const myTurn = isMyTurn(contract);
  const party = isOutbox
    ? contract.partyB_Email
      ? `Sent to ${contract.partyB_Email}`
      : "Not sent to anyone yet"
    : `From ${company}`;

  return (
    <div className="group relative flex h-full flex-col gap-5 rounded-[1.75rem] bg-hv-card p-4 sm:p-6 transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="flex items-start gap-3">
        <Avatar src={contract.companyLogoUrl} name={company} />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="break-words text-[15px] font-medium text-hv-ink md:truncate">{company}</p>
          <p className="break-words text-sm text-hv-sub md:truncate">{party}</p>
        </div>
      </div>

      <div>
        <h3 className="break-words text-2xl md:line-clamp-2 font-medium leading-tight tracking-[-0.03em] text-hv-ink">
          <Link
            href={href}
            className="outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-hv-brand"
          >
            {title}
          </Link>
        </h3>
        {description && <p className="mt-2 line-clamp-4 text-[15px] md:line-clamp-2 leading-[1.55] text-hv-sub">{description}</p>}
      </div>

      <div className="mt-auto rounded-2xl bg-hv-chip px-4 py-3">
        <p className="break-words text-[15px] font-medium text-hv-ink">
          {start && end ? `${start} – ${end}` : end ? `Due ${end}` : start ? `From ${start}` : "No dates set"}
        </p>
        <p className="mt-0.5 break-words text-sm text-hv-sub">{updated ? `Updated ${updated}` : "Not updated yet"}</p>
      </div>

      <div className="relative z-10 flex items-center gap-2">
        <Link
          href={href}
          tabIndex={-1}
          aria-hidden
          className={`group/btn inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-5 text-[0.9375rem] font-medium transition-colors ${
            myTurn && !isOutbox
              ? "bg-hv-brand text-white hover:bg-hv-brand-deep"
              : "bg-hv-card text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] hover:shadow-[inset_0_0_0_1px_var(--hv-ink)]"
          }`}
        >
          {myTurn ? "Review now" : "Open"}
          <ArrowRight className="size-4 transition-transform group-hover/btn:translate-x-0.5" />
        </Link>
        {canWithdraw(contract, isOutbox) && onWithdraw && (
          <button
            type="button"
            onClick={() => onWithdraw(contract)}
            aria-label={`Withdraw ${title}`}
            title="Withdraw request"
            className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[0.9375rem] font-medium text-hv-red transition-colors hover:bg-hv-red-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-red"
          >
            <Undo2 className="size-4" />
            Withdraw
          </button>
        )}
      </div>
    </div>
  );
}
