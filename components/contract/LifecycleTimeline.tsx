// components/contract/LifecycleTimeline.tsx
// The contract's life so far, as a vertical list: created, sent, changes proposed, approved, active,
// completed / terminated, and its renewal links (the contract it renews, the renewals made from it).
// Steps come from GET /api/contracts/[id] (timeline), built by lib/contractLifecycle.ts.
"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, FilePlus2, Play, RefreshCw, Send, X, type LucideIcon } from "lucide-react";
import { useLoadedContract } from "@/contexts/ContractRecordContext";
import type { ContractLink, TimelineStep } from "@/types/contract";
import { formatDate, getContractHref, getStage, getStatusLabel } from "@/components/dashboard/contractStatus";
import { focusRing } from "./ui";

const LABELS: Record<TimelineStep["type"], string> = {
  created: "Created the contract",
  renewed_from: "Started as a renewal",
  send: "Sent it for review",
  withdraw: "Withdrew it to drafts",
  propose: "Proposed changes",
  reject: "Rejected the changes",
  withdraw_approval: "Withdrew their approval",
  approve: "Approved",
  lock: "Locked it for signing",
  sign: "Signed",
  activate: "Contract became active",
  end_negotiation: "Exited the deal",
  request_termination: "Asked to end the contract",
  terminate: "Contract terminated",
  request_completion: "Marked the work complete",
  complete: "Contract completed",
  renew: "Renewed it as a new contract",
};

// Steps that change the stage get an icon marker in the app's own tones; the rest are small grey dots.
// Colour says how it went (brand: moving forward, green: done, red: ended), the icon says what happened.
const MILESTONE: Partial<Record<TimelineStep["type"], { icon: LucideIcon; tone: string }>> = {
  created: { icon: FilePlus2, tone: "bg-hv-chip text-hv-sub" },
  renewed_from: { icon: RefreshCw, tone: "bg-hv-brand-soft text-hv-brand" },
  send: { icon: Send, tone: "bg-hv-brand-soft text-hv-brand" },
  activate: { icon: Play, tone: "bg-hv-brand text-white" },
  complete: { icon: Check, tone: "bg-hv-green text-white" },
  terminate: { icon: X, tone: "bg-hv-red text-white" },
  end_negotiation: { icon: X, tone: "bg-hv-red-soft text-hv-red" },
  renew: { icon: RefreshCw, tone: "bg-hv-brand-soft text-hv-brand" },
};

const COLLAPSED = 6;
// Steps that happen to the contract rather than being done by one person.
const IMPERSONAL = new Set<TimelineStep["type"]>(["renewed_from", "activate", "complete", "terminate"]);

export default function LifecycleTimeline({ className = "" }: { className?: string }) {
  const contract = useLoadedContract();
  const [all, setAll] = useState(false);
  const steps = contract.timeline ?? [];
  const mySide = contract.viewerRole === "owner" ? "owner" : "partyB";
  const other = contract.counterpartyName || "The other party";

  const who = (s: TimelineStep) => (s.by === "system" || !s.by || IMPERSONAL.has(s.type) ? null : s.by === mySide ? "You" : other);
  const label = (s: TimelineStep) => {
    if (s.note === "Request withdrawn") return s.type === "request_termination" ? "Took back the request to end" : "Took back marking it complete";
    if (s.type === "approve" && s.by === mySide) return "Approved";
    return LABELS[s.type] ?? s.type;
  };

  const shown = all || steps.length <= COLLAPSED + 1 ? steps : steps.slice(-COLLAPSED);
  const hidden = steps.length - shown.length;

  return (
    <section className={`rounded-[1.75rem] bg-hv-card p-4 sm:p-6 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-medium tracking-[-0.02em] text-hv-ink">History</h2>
        <span className="text-sm text-hv-sub">{getStatusLabel(contract.contractStatus)}</span>
      </div>

      {contract.renewedFrom && <RenewalLink kind="from" link={contract.renewedFrom} />}

      {hidden > 0 && (
        <button type="button" onClick={() => setAll(true)} className={`mt-4 text-sm font-medium text-hv-brand hover:underline ${focusRing}`}>
          Show {hidden} earlier {hidden === 1 ? "step" : "steps"}
        </button>
      )}

      <ol className="mt-4">
        {shown.map((s, i) => {
          const mark = MILESTONE[s.type];
          const last = i === shown.length - 1;
          const person = who(s);
          return (
            <li key={`${s.type}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
              {!last && <span aria-hidden="true" className="absolute bottom-0 left-[0.8125rem] top-7 w-px bg-hv-line" />}
              <span aria-hidden="true" className="relative grid size-7 shrink-0 place-items-center">
                {mark ? (
                  <span className={`grid size-7 place-items-center rounded-full ${mark.tone}`}>
                    <mark.icon className="size-3.5" strokeWidth={2.25} />
                  </span>
                ) : (
                  <span className="size-2 rounded-full bg-hv-line-strong" />
                )}
              </span>
              <div className="min-w-0 flex-1 pt-1">
                <p className={`text-sm leading-snug ${mark ? "font-medium text-hv-ink" : "text-hv-body"}`}>
                  {person && <span className="font-medium text-hv-ink">{person} </span>}
                  {person ? label(s).replace(/^./, (c) => c.toLowerCase()) : label(s)}
                </p>
                {/* Older contracts have steps without a date; leave the line out rather than repeat "not recorded". */}
                {s.at && <p className="mt-0.5 text-xs text-hv-sub">{formatDate(s.at)}</p>}
                {s.note && s.note !== "Request withdrawn" && <p className="mt-1 break-words text-xs text-hv-sub">{s.note}</p>}
              </div>
            </li>
          );
        })}
      </ol>

      {(contract.renewedTo ?? []).map((l) => (
        <RenewalLink key={l.id} kind="to" link={l} />
      ))}
    </section>
  );
}

function RenewalLink({ kind, link }: { kind: "from" | "to"; link: ContractLink }) {
  const stage = getStage(link.status);
  return (
    <Link
      href={getContractHref(link.id, link.status)}
      className={`mt-4 flex items-center gap-3 rounded-2xl bg-hv-chip px-4 py-3 transition-colors hover:bg-hv-line ${focusRing}`}
    >
      <RefreshCw className="size-4 shrink-0 text-hv-brand" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-hv-sub">{kind === "from" ? "Renewal of" : "Renewed as"}</span>
        <span className="block break-words text-sm font-medium text-hv-ink">{link.title}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-hv-sub">
          <span className={`size-1.5 rounded-full ${stage.dot}`} />
          {getStatusLabel(link.status)} · {formatDate(link.startDate)} – {formatDate(link.deadline)}
        </span>
      </span>
      <ArrowUpRight className="size-4 shrink-0 text-hv-muted" />
    </Link>
  );
}
