// components/contract/ContractDetailsView.tsx
// Shared contract view (draft, negotiation, in progress, other), laid out like the other dashboard pages:
// header (status, title, company, actions), key facts, then tabs (Overview · Payments · Document · Clauses)
// beside a details sidebar. Hive AI opens in a drawer.
//
// On phones the page is built for the thumb: key facts and tools sit right under the title, the main
// action lives in a bar above the bottom navigation, and the other actions open in a sheet. Actions that
// need a second thought ask in an in-app sheet rather than a browser pop-up.
"use client";

import { Suspense, useEffect, useState, useRef } from "react";
import { usePathname } from "next/navigation";
import { useUrlChoice } from "@/lib/useUrlState";
import Image from "next/image";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Contract, Financial, FinanceMilestone } from "@/types/contract";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import type { ConversationType } from "@/types/conversation";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  FileText,
  LayoutList,
  ListChecks,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { Money } from "@/components/preferences/PreferencesProvider";
import { getStage, getStatusLabel, formatDate, daysUntil, initials, getContractHref } from "@/components/dashboard/contractStatus";
import { PageShell, StickySide, btnInk, btnLine, chip, fillMin, focusRing, pageTitle, tile, BackLink } from "./ui";
import LifecycleTimeline from "./LifecycleTimeline";

/** A page-level action (Edit, Send for review, Delete, ...). Rendered as header buttons on larger
 *  screens and as the bottom action bar + "More" sheet on phones. */
export type ContractAction = {
  key: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  onClick?: () => void;
  /** primary: the main next step (one per page). danger: destructive. */
  tone?: "primary" | "default" | "danger";
  busy?: boolean;
  disabled?: boolean;
  /** Ask before running onClick. */
  confirm?: { title: string; body: string; confirmLabel: string };
};

interface ContractDetailsViewProps {
  contractId: string;
  data: Contract | null;
  finance?: Financial | null;
  userRoles?: { isClient: boolean; isContractor: boolean; isOwner: boolean; isPartyB: boolean } | null;
  loading?: boolean;
  error?: string;
  actions?: ContractAction[];
  logoOverlay?: React.ReactNode;
  isEditing?: boolean;
  editContent?: string;
  setEditContent?: (content: string) => void;
  onPayMilestone?: (index: number) => Promise<void>;
  isPaying?: number | null;
  onFinanceChange?: (finance: Financial) => void;
  tempFinance?: Financial | null;
  onRequestTerminate?: () => Promise<void>;
  /** Active contracts: mark complete (or take it back with withdraw). Completes when both have. */
  onRequestComplete?: (withdraw?: boolean) => Promise<void>;
  /** Closed or active contracts the viewer can renew: opens the renew dialog. */
  onRenew?: () => void;
  /** Where "Back" goes; defaults to the contracts list. */
  backHref?: string;
  backLabel?: string;
  /** Rendered at the top of the main column, above the tabs (e.g. the negotiation panel). */
  topContent?: React.ReactNode;
  /** Replaces the plain Document editor tab (the negotiation page passes its versioned editor). */
  documentTabContent?: React.ReactNode;
}

type TabKey = "overview" | "payments" | "document" | "clauses";

const label = "text-sm text-hv-sub";
const heading = "text-lg font-medium tracking-[-0.02em] text-hv-ink";
const inputCls =
  "w-full rounded-xl bg-hv-chip px-3 py-2.5 text-sm font-medium text-hv-ink outline-none transition focus:bg-white focus:outline-2 focus:outline-hv-brand";

const ROLE_LABELS: Record<string, string> = { owner: "Owner", partyB: "Party B", client: "Client", contractor: "Contractor" };
const currencySymbol = (c?: string) => (c === "INR" ? "₹" : c === "GBP" ? "£" : c === "EUR" ? "€" : "$");

const AI_SUGGESTIONS = ["Summarize this contract", "When are the payments due?", "What should I watch out for?"];

// useSearchParams needs a Suspense boundary in the App Router.
export default function ContractDetailsView(props: ContractDetailsViewProps) {
  return (
    <Suspense fallback={null}>
      <ContractDetailsViewInner {...props} />
    </Suspense>
  );
}

function ContractDetailsViewInner({
  contractId,
  data,
  finance,
  userRoles,
  loading,
  error,
  actions = [],
  logoOverlay,
  isEditing = false,
  editContent = "",
  setEditContent,
  onPayMilestone,
  isPaying = null,
  onFinanceChange,
  tempFinance,
  onRequestTerminate,
  onRequestComplete,
  onRenew,
  backHref = "/dashboard/mycontracts",
  backLabel = "Back to contracts",
  topContent,
  documentTabContent,
}: ContractDetailsViewProps) {
  const hasDocTab = isEditing || !!documentTabContent;
  const pathname = usePathname();
  // Sub-pages (document, conversation, risk check) hang off the contract's page, not the editor at .../negotiate.
  const basePath = pathname.replace(/\/negotiate$/, "");
  const [conversationPreview, setConversationPreview] = useState<ConversationType | null>(null);
  // The open tab lives in the URL (?tab=payments), so it survives reloads, works with Back and can be shared.
  // The default tab (Overview; Document while editing) keeps a clean URL.
  const [activeTab, setActiveTab] = useUrlChoice<TabKey>(
    "tab",
    hasDocTab ? "document" : "overview",
    hasDocTab ? ["overview", "payments", "document", "clauses"] : ["overview", "payments", "clauses"],
  );
  const [logoFailed, setLogoFailed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [confirming, setConfirming] = useState<ContractAction | null>(null);

  // --- AI CHAT STATES ---
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "bot"; text: string }[]>([
    {
      role: "bot",
      text: "Hi! I'm your Hive Assistant. I've read this contract. Ask me anything about its clauses, payments or deadlines, and I'll answer from this document only.",
    },
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isTyping]);

  // Escape closes whichever overlay is open.
  const anyOverlay = isChatOpen || moreOpen || !!confirming;
  useEffect(() => {
    if (!anyOverlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setIsChatOpen(false);
      setMoreOpen(false);
      setConfirming(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [anyOverlay]);

  // Load the conversation preview once the contract has loaded, not again on every change to `data`
  // (a logo save or an action replaces `data` and used to refetch it each time).
  const hasData = !!data;
  useEffect(() => {
    if (!contractId || !hasData) return;
    const ctrl = new AbortController();
    fetch(`/api/contracts/${contractId}/conversation`, { cache: "no-store", signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((conv) => conv && setConversationPreview(conv))
      .catch(() => {});
    return () => ctrl.abort();
  }, [contractId, hasData]);

  const handleSendMessage = async (text?: string) => {
    const userMsg = (text ?? chatInput).trim();
    if (!userMsg || isTyping) return;
    setChatInput("");
    setChatMessages((prev) => [...prev, { role: "user", text: userMsg }]);
    setIsTyping(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        body: JSON.stringify({ prompt: userMsg, contractId: data?.contractId }),
      });
      const result = await response.json();
      setChatMessages((prev) => [...prev, { role: "bot", text: result.text }]);
    } catch {
      setChatMessages((prev) => [...prev, { role: "bot", text: "Error connecting to AI. Please try again." }]);
    } finally {
      setIsTyping(false);
    }
  };

  const runAction = (a: ContractAction) => {
    setMoreOpen(false);
    if (a.confirm) setConfirming(a);
    else a.onClick?.();
  };

  const backLink = <BackLink href={backHref} label={backLabel} />;

  if (loading)
    return (
      <PageShell fill>
        <div className="animate-pulse space-y-6 xl:flex xl:min-h-0 xl:flex-1 xl:flex-col" aria-busy="true" aria-label="Loading contract">
          <div className="space-y-4">
            <div className="h-9 w-40 rounded-full bg-hv-card" />
            <div className="h-7 w-28 rounded-full bg-hv-card" />
            <div className="h-12 w-2/3 rounded-xl bg-hv-card" />
          </div>
          <div className={`grid gap-6 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_22rem] ${fillMin}`}>
            <div className="space-y-6 xl:flex xl:flex-col">
              <div className="h-13 w-96 max-w-full rounded-full bg-hv-card" />
              <div className="h-80 rounded-[1.75rem] bg-hv-card xl:h-auto xl:flex-1" />
            </div>
            <div className="h-96 rounded-[1.75rem] bg-hv-card xl:h-auto" />
          </div>
        </div>
      </PageShell>
    );

  if (error || !data)
    return (
      <PageShell>
        {backLink}
        <div className={`${tile} flex flex-col items-center py-16 text-center`}>
          <div className={`grid size-14 place-items-center rounded-full ${error ? "bg-hv-red-soft" : "bg-hv-chip"}`}>
            {error ? <ShieldAlert className="size-6 text-hv-red" /> : <FileText className="size-6 text-hv-sub" />}
          </div>
          <h2 className="mt-4 text-xl font-medium tracking-tight text-hv-ink">
            {error ? "Couldn't load this contract." : "Contract not found."}
          </h2>
          {error && <p className="mt-1 text-sm text-hv-sub">{error}</p>}
        </div>
      </PageShell>
    );

  // The two sides: the owner, and everyone else (Party B, or the client/contractor on the other side).
  const isOwner = data.viewerRole ? data.viewerRole === "owner" : userRoles?.isOwner;
  const hasUserRequestedTermination = isOwner ? data?.ownerRequestedTermination : data?.partyBRequestedTermination;
  const hasOtherPartyRequestedTermination = isOwner ? data?.partyBRequestedTermination : data?.ownerRequestedTermination;
  const hasUserRequestedCompletion = isOwner ? data?.ownerRequestedCompletion : data?.partyBRequestedCompletion;
  const hasOtherPartyRequestedCompletion = isOwner ? data?.partyBRequestedCompletion : data?.ownerRequestedCompletion;
  const otherName = data.counterpartyName || "The other party";

  const terminateAction: ContractAction = {
    key: "terminate",
    label: hasOtherPartyRequestedTermination ? "Agree to end" : "Request to end",
    icon: ShieldAlert,
    tone: "danger",
    onClick: () => onRequestTerminate?.(),
    confirm: {
      title: hasOtherPartyRequestedTermination ? "End this contract?" : "Ask to end this contract?",
      body: hasOtherPartyRequestedTermination
        ? "The other party already asked to end it. Once you agree, the contract is terminated and can't be changed."
        : "The other party will be asked to agree. Once both agree, the contract is terminated and can't be changed.",
      confirmLabel: hasOtherPartyRequestedTermination ? "End contract" : "Send request",
    },
  };

  const activeFinance = tempFinance || finance;
  const isStarted = data?.contractStatus === "active" || data?.contractStatus === "completed";
  const totalMilestones = activeFinance?.milestones?.length || 0;
  const paidMilestonesCount = activeFinance?.milestones?.filter((m) => m.isPaid).length || 0;
  const financialProgress = totalMilestones > 0 ? Math.round((paidMilestonesCount / totalMilestones) * 100) : data?.progress || 0;
  const displayedProgress = isStarted ? (activeFinance && totalMilestones > 0 ? financialProgress : data?.progress || 0) : 0;

  const stage = getStage(data.contractStatus);
  const statusLabel = getStatusLabel(data.contractStatus);
  const role = data.viewerRole ? ROLE_LABELS[data.viewerRole] : null;
  const clauses = data.clauses ?? [];
  const keypoints = data.keypoints ?? [];
  const start = formatDate(data.startDate);
  const end = formatDate(data.deadline);
  const daysLeft = daysUntil(data.deadline);
  const deadlineNote =
    daysLeft === null || stage.key === "completed" || stage.key === "terminated"
      ? null
      : daysLeft === 0
        ? "Today"
        : daysLeft > 0
          ? `in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`
          : `${-daysLeft} ${daysLeft === -1 ? "day" : "days"} late`;

  const tabs: { key: TabKey; label: string; icon: LucideIcon; count?: number }[] = [
    { key: "overview", label: "Overview", icon: LayoutList },
    { key: "payments", label: "Payments", icon: CreditCard, count: totalMilestones || undefined },
    ...(hasDocTab ? [{ key: "document" as const, label: "Document", icon: FileText }] : []),
    { key: "clauses", label: "Clauses", icon: ListChecks, count: clauses.length || undefined },
  ];

  const tools = [
    { key: "doc", icon: FileText, title: "Document", href: `${basePath}/document` },
    {
      key: "conv",
      icon: MessageSquare,
      title: conversationPreview ? "Conversation" : "Start a conversation",
      href: `${basePath}/conversation`,
    },
    { key: "risk", icon: ShieldAlert, title: "Risk check", href: `${basePath}/riskdetect` },
  ];

  // Phone action bar: the primary action takes the wide button; everything else goes in "More".
  const primary = actions.find((a) => a.tone === "primary") ?? null;
  const secondary = actions.filter((a) => a !== primary);

  const updateMilestones = (milestones: FinanceMilestone[]) =>
    onFinanceChange?.({ ...(activeFinance as Financial), milestones });

  const emptyState = (Icon: typeof FileText, title: string, body: string) => (
    <div className="flex flex-col items-center rounded-2xl bg-hv-chip px-6 py-14 text-center">
      <Icon className="size-7 text-hv-muted" />
      <p className="mt-3 text-[15px] font-medium text-hv-ink">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-hv-sub">{body}</p>
    </div>
  );

  /* --------------------------------- Header -------------------------------- */
  const header = (
    <header className="space-y-5">
      {backLink}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className={`${chip} gap-2`}>
            <span className={`size-2 rounded-full ${stage.dot}`} />
            {stage.key === "other" ? data.contractStatus?.replace(/_/g, " ") || "Contract" : statusLabel}
          </p>
          <h1 className={`mt-4 break-words ${pageTitle}`}>{data.contractTitle}</h1>
          <div className="mt-4 flex items-center gap-3">
            <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-hv-card">
              {data.companyLogoUrl && !logoFailed ? (
                <Image src={data.companyLogoUrl} alt="" fill className="object-cover" onError={() => setLogoFailed(true)} />
              ) : (
                <span className="text-sm font-semibold text-hv-sub">{initials(data.companyName)}</span>
              )}
              {logoOverlay}
            </span>
            <p className="min-w-0 text-[15px] leading-snug text-hv-sub">
              <span className="block break-words font-medium text-hv-ink">{data.companyName}</span>
              {role && <span className="block text-sm">You are {role}</span>}
            </p>
          </div>
        </div>

        {/* Header buttons from md up; phones use the bottom action bar. */}
        <div className="hidden flex-wrap gap-2 md:flex lg:justify-end">
          <button type="button" onClick={() => setIsChatOpen(true)} className={btnLine}>
            <Sparkles className="size-4 text-hv-brand" />
            Ask Hive AI
          </button>
          {[...secondary, ...(primary ? [primary] : [])].map((a) => (
            <ActionButton key={a.key} action={a} onRun={runAction} />
          ))}
        </div>
      </div>

    </header>
  );

  /* -------------------------------- Notices -------------------------------- */
  const closed = data.contractStatus === "terminated" || data.contractStatus === "completed";
  const allPaid = totalMilestones > 0 && paidMilestonesCount === totalMilestones;
  const latestRenewal = data.renewedTo?.[data.renewedTo.length - 1];
  const pill = (tone: "line" | "ink" | "green" | "red") =>
    `inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-5 text-sm font-medium transition-colors disabled:opacity-50 ${focusRing} ${
      tone === "ink"
        ? "bg-hv-brand text-white hover:bg-hv-brand-deep"
        : tone === "green"
          ? "bg-hv-green text-white hover:opacity-90"
          : tone === "red"
            ? "bg-hv-red text-white hover:opacity-90"
            : "text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] hover:bg-hv-chip"
    }`;

  const completeAction: ContractAction = {
    key: "complete",
    label: hasOtherPartyRequestedCompletion ? "Confirm completion" : "Mark as completed",
    icon: CheckCircle2,
    onClick: () => onRequestComplete?.(),
    confirm: {
      title: hasOtherPartyRequestedCompletion ? "Confirm the contract is complete?" : "Mark this contract as completed?",
      body: hasOtherPartyRequestedCompletion
        ? `${otherName} marked the work complete. Once you confirm, the contract is closed as completed and can't be changed.`
        : `${otherName} will be asked to confirm. Once you both have, the contract is closed as completed and can't be changed.`,
      confirmLabel: hasOtherPartyRequestedCompletion ? "Confirm completion" : "Mark as completed",
    },
  };

  const renewalNote = latestRenewal ? (
    <Link href={getContractHref(latestRenewal.id, latestRenewal.status)} className={`inline-flex items-center gap-1 font-medium text-hv-brand hover:underline ${focusRing}`}>
      Renewed as a new contract ({getStatusLabel(latestRenewal.status).toLowerCase()}) <ArrowUpRight className="size-3.5" />
    </Link>
  ) : null;

  const notice = closed ? (
    <div
      className={`flex flex-col gap-4 rounded-[1.75rem] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 ${
        data.contractStatus === "terminated" ? "bg-hv-red-soft" : "bg-hv-green-soft"
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        {data.contractStatus === "terminated" ? (
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-hv-red" />
        ) : (
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-hv-green" />
        )}
        <div className="min-w-0 text-[15px]">
          <p className={`font-medium ${data.contractStatus === "terminated" ? "text-hv-red" : "text-hv-green"}`}>
            {data.exit
              ? `${data.exit.by === (isOwner ? "owner" : "partyB") ? "You" : otherName} exited the deal`
              : data.contractStatus === "terminated"
                ? "Terminated"
                : "Completed"}
            {(data.contractStatus === "terminated" ? data.terminatedAt : data.completedAt) &&
              ` on ${formatDate(data.contractStatus === "terminated" ? data.terminatedAt : data.completedAt)}`}
          </p>
          {data.exit?.reason && <p className="mt-0.5 text-hv-body">Reason: “{data.exit.reason}”</p>}
          <p className="mt-0.5 text-hv-body">
            This contract is closed and kept as a record.{" "}
            {renewalNote ?? (data.canRenew ? "To work together again, renew it as a new contract." : "")}
          </p>
        </div>
      </div>
      {data.canRenew && onRenew && !latestRenewal && (
        <button type="button" onClick={onRenew} className={pill("ink")}>
          Renew contract
        </button>
      )}
    </div>
  ) : data.contractStatus === "active" && (onRequestTerminate || onRequestComplete) ? (
    <div className="divide-y divide-hv-line rounded-[1.75rem] bg-hv-card">
      {onRequestComplete && (
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <CheckCircle2 className={`mt-0.5 size-5 shrink-0 ${hasUserRequestedCompletion || hasOtherPartyRequestedCompletion ? "text-hv-green" : "text-hv-muted"}`} />
            <p className="text-[15px] text-hv-body">
              {hasUserRequestedCompletion
                ? `You marked the work complete. Waiting for ${otherName} to confirm.`
                : hasOtherPartyRequestedCompletion
                  ? `${otherName} marked the work complete. Confirm to close the contract.`
                  : allPaid
                    ? "Every payment is made. When the work is done, mark the contract as completed."
                    : "When the work is done, either of you can mark the contract as completed. It closes when both confirm."}
            </p>
          </div>
          {hasUserRequestedCompletion ? (
            <button type="button" onClick={() => onRequestComplete(true)} className={pill("line")}>
              Undo
            </button>
          ) : (
            <button type="button" onClick={() => runAction(completeAction)} className={pill(hasOtherPartyRequestedCompletion ? "green" : allPaid ? "ink" : "line")}>
              {completeAction.label}
            </button>
          )}
        </div>
      )}
      {onRequestTerminate && (
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <ShieldAlert className={`mt-0.5 size-5 shrink-0 ${hasUserRequestedTermination || hasOtherPartyRequestedTermination ? "text-hv-red" : "text-hv-muted"}`} />
            <p className="text-[15px] text-hv-body">
              {hasUserRequestedTermination
                ? `You asked to end this contract early. Waiting for ${otherName} to agree.`
                : hasOtherPartyRequestedTermination
                  ? `${otherName} wants to end this contract early.`
                  : "Need to stop before the work is done? Either party can ask to end it. It ends when both agree."}
            </p>
          </div>
          {hasUserRequestedTermination ? (
            <span className="text-sm font-medium text-hv-sub">Pending</span>
          ) : (
            <button
              type="button"
              onClick={() => runAction(terminateAction)}
              className={`${pill(hasOtherPartyRequestedTermination ? "red" : "line")} ${hasOtherPartyRequestedTermination ? "" : "!text-hv-red"}`}
            >
              {terminateAction.label}
            </button>
          )}
        </div>
      )}
      {renewalNote && <p className="px-5 py-3 text-sm sm:px-6">{renewalNote}</p>}
    </div>
  ) : null;

  // A renewal says so at the top, with a link back to the contract it renews.
  const renewalBanner = data.renewedFrom ? (
    <Link
      href={getContractHref(data.renewedFrom.id, data.renewedFrom.status)}
      className={`flex items-center gap-3 rounded-[1.75rem] bg-hv-brand-soft px-5 py-3.5 text-[15px] transition-colors hover:bg-hv-brand-soft/70 sm:px-6 ${focusRing}`}
    >
      <RefreshCw className="size-4 shrink-0 text-hv-brand" />
      <span className="min-w-0 flex-1 text-hv-body">
        Renewal of <span className="font-medium text-hv-ink">{data.renewedFrom.title}</span>{" "}
        <span className="text-hv-sub">
          ({getStatusLabel(data.renewedFrom.status).toLowerCase()}, {formatDate(data.renewedFrom.startDate)} – {formatDate(data.renewedFrom.deadline)})
        </span>
      </span>
      <ArrowUpRight className="size-4 shrink-0 text-hv-brand" />
    </Link>
  ) : null;

  /* -------------------------------- Details -------------------------------- */
  // Same card everywhere: under the title below xl, in the sidebar on xl.
  const detailsBody = (
    <>
      <dl className="divide-y divide-hv-line text-[15px]">
        {[
          { k: "Start date", v: start ?? "—" },
          {
            k: "Deadline",
            v: end ? (
              <>
                {end}
                {deadlineNote && (
                  <span className={`ml-1.5 font-normal ${daysLeft !== null && daysLeft < 0 ? "text-hv-red" : "text-hv-sub"}`}>· {deadlineNote}</span>
                )}
              </>
            ) : (
              "—"
            ),
          },
          {
            k: "Value",
            v: activeFinance ? <Money amount={activeFinance.totalAmount || 0} currency={activeFinance.currency} digits={0} stacked /> : "—",
          },
          { k: "Created by", v: data.ownerEmail || "—" },
          { k: "Counterparty", v: data.partyB_Email || "Not invited yet" },
        ].map((row) => (
          <div key={row.k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-3 first:pt-0">
            <dt className="shrink-0 text-hv-sub">{row.k}</dt>
            <dd className="ml-auto min-w-0 text-right font-medium text-hv-ink [overflow-wrap:anywhere]">
              {row.v}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 rounded-2xl bg-hv-chip px-4 py-3">
        <div className="flex items-baseline justify-between text-[15px]">
          <span className="text-hv-sub">Progress</span>
          <span className="font-medium tabular-nums text-hv-ink">{displayedProgress}%</span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white">
          <div
            className={`h-full rounded-full transition-[width] duration-700 ${displayedProgress === 100 ? "bg-hv-green" : "bg-hv-brand"}`}
            style={{ width: `${displayedProgress}%` }}
          />
        </div>
        {totalMilestones > 0 && (
          <p className="mt-2 text-sm text-hv-sub">
            {paidMilestonesCount} of {totalMilestones} payments made
          </p>
        )}
      </div>
    </>
  );

  // Sidebar (xl): always open.
  const detailsCard = (className: string) => (
    <section className={`${tile} ${className}`}>
      <h2 className={`${heading} mb-4`}>Details</h2>
      {detailsBody}
    </section>
  );

  // Phones and tablets: a dropdown that shows a one-line summary while closed.
  const detailsSummary = [
    activeFinance ? null : "No value set",
    end ? `Due ${end}` : null,
    `${displayedProgress}% done`,
  ].filter(Boolean);
  const detailsDropdown = (
    <section className="overflow-hidden rounded-[1.75rem] bg-hv-card xl:hidden">
      <button
        type="button"
        aria-expanded={detailsOpen}
        aria-controls="contract-details"
        onClick={() => setDetailsOpen((o) => !o)}
        className={`flex w-full items-center gap-3 px-5 py-4 text-left transition-colors active:bg-hv-chip ${focusRing}`}
      >
        <span className="min-w-0 flex-1">
          <span className={`block ${heading}`}>Details</span>
          <span className="block break-words text-sm text-hv-sub">
            {activeFinance && <Money amount={activeFinance.totalAmount || 0} currency={activeFinance.currency} digits={0} />}
            {activeFinance && detailsSummary.length > 0 && " · "}
            {detailsSummary.join(" · ")}
          </span>
        </span>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-hv-chip text-hv-ink">
          <ChevronDown className={`size-4 transition-transform duration-300 ${detailsOpen ? "rotate-180" : ""}`} />
        </span>
      </button>
      <div
        id="contract-details"
        className={`grid transition-[grid-template-rows] duration-300 ease-out ${detailsOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
      >
        <div className="min-h-0 overflow-hidden" inert={!detailsOpen}>
          <div className="border-t border-hv-line px-5 pb-5 pt-4">{detailsBody}</div>
        </div>
      </div>
    </section>
  );

  /* --------------------------------- Tools --------------------------------- */
  // Same list everywhere: near the top below xl, in the sidebar on xl.
  const toolList = (className: string) => (
    <nav className={`rounded-[1.75rem] bg-hv-card p-2 ${className}`} aria-label="Contract tools">
      {tools.map(({ key, icon: Icon, title, href }) => (
        <Link
          key={key}
          href={href}
          className={`group flex items-center gap-3 rounded-2xl px-4 py-3.5 transition-colors hover:bg-hv-chip active:bg-hv-chip ${focusRing}`}
        >
          <Icon className="size-[18px] shrink-0 text-hv-sub" />
          <span className="flex-1 text-[15px] font-medium text-hv-ink">{title}</span>
          <ArrowUpRight className="size-4 text-hv-muted transition-colors group-hover:text-hv-ink" />
        </Link>
      ))}
    </nav>
  );

  /* -------------------------------- Sidebar -------------------------------- */
  const sidebar = (
    <StickySide className="hidden flex-col gap-6 xl:sticky xl:flex">
      {detailsCard("")}

      {toolList("")}

      <LifecycleTimeline contract={data} />
    </StickySide>
  );

  /* ---------------------------------- Tabs --------------------------------- */
  const overviewTab = (
    <section className="p-5 sm:p-6">
      <h2 className={heading}>Summary</h2>
      <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-hv-body">{data.summary || "No summary yet."}</p>

      {keypoints.length > 0 && (
        <>
          <h2 className={`${heading} mt-8`}>Key points</h2>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {keypoints.map((k, idx) => {
              const isPaymentPoint = k.toLowerCase().trim().startsWith("payment:");
              return (
                <li key={idx} className="flex gap-3 rounded-2xl bg-hv-chip px-4 py-3 text-[15px] leading-relaxed text-hv-body">
                  <CheckCircle2 className="mt-1 size-4 shrink-0 text-hv-brand" />
                  {isPaymentPoint && activeFinance ? (
                    <span>
                      <span className="font-medium text-hv-ink">Payment:</span>{" "}
                      <Money amount={activeFinance.totalAmount} currency={activeFinance.currency} digits={2} />
                    </span>
                  ) : (
                    <span>{k}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );

  const paymentsEditor = (
    <section className="p-5 sm:p-6">
      <h2 className={heading}>Payment terms</h2>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={label}>Total amount</span>
          <div className="relative mt-1.5">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-hv-muted">
              {currencySymbol(activeFinance?.currency)}
            </span>
            <input
              type="number"
              value={activeFinance?.totalAmount || 0}
              onChange={(e) => onFinanceChange?.({ ...(activeFinance as Financial), totalAmount: Number(e.target.value) })}
              className={`${inputCls} pl-7`}
            />
          </div>
        </label>
        <label className="block">
          <span className={label}>Currency</span>
          <select
            value={activeFinance?.currency || "USD"}
            onChange={(e) => onFinanceChange?.({ ...(activeFinance as Financial), currency: e.target.value })}
            className={`${inputCls} mt-1.5`}
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-8 flex items-center justify-between">
        <h3 className="text-[15px] font-medium text-hv-ink">Milestones</h3>
        <span className="text-sm text-hv-muted">{totalMilestones}</span>
      </div>

      <div className="mt-3 space-y-2">
        {activeFinance?.milestones?.map((m, idx) => (
          <div
            key={idx}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 rounded-2xl bg-hv-chip p-2 sm:grid-cols-[minmax(0,1fr)_10rem_11rem_auto]"
          >
            <input
              type="text"
              value={m.title}
              onChange={(e) => {
                const newM = [...(activeFinance?.milestones || [])];
                newM[idx].title = e.target.value;
                updateMilestones(newM);
              }}
              placeholder={`Milestone ${idx + 1}`}
              className={`${inputCls} col-span-2 bg-white sm:col-span-1`}
            />
            <button
              type="button"
              aria-label="Remove milestone"
              onClick={() => updateMilestones((activeFinance?.milestones || []).filter((_, i) => i !== idx))}
              className={`grid size-10 place-items-center justify-self-end rounded-full text-hv-muted transition-colors hover:bg-white hover:text-hv-red sm:order-last ${focusRing}`}
            >
              <X className="size-4" />
            </button>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-hv-muted">
                {currencySymbol(activeFinance?.currency)}
              </span>
              <input
                type="number"
                value={m.amount}
                onChange={(e) => {
                  const newM = [...(activeFinance?.milestones || [])];
                  newM[idx].amount = Number(e.target.value);
                  updateMilestones(newM);
                }}
                className={`${inputCls} bg-white pl-7`}
              />
            </div>
            <input
              type="date"
              value={m.dueDate ? new Date(m.dueDate).toISOString().split("T")[0] : ""}
              onChange={(e) => {
                const newM = [...(activeFinance?.milestones || [])];
                newM[idx].dueDate = e.target.value;
                updateMilestones(newM);
              }}
              className={`${inputCls} col-span-2 bg-white sm:col-span-1`}
            />
          </div>
        ))}

        <button
          type="button"
          onClick={() =>
            updateMilestones([
              ...(activeFinance?.milestones || []),
              { title: "", amount: 0, dueDate: new Date().toISOString().split("T")[0], isPaid: false },
            ])
          }
          className={`flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-hv-line-strong py-3.5 text-sm font-medium text-hv-sub transition-colors hover:border-hv-brand hover:bg-hv-brand-soft hover:text-hv-brand ${focusRing}`}
        >
          <Plus className="size-4" /> Add milestone
        </button>
      </div>
    </section>
  );

  // Whole amounts without ".00"; cents only when there are some.
  const cents = (n?: number | null) => (Number.isInteger(Number(n) || 0) ? 0 : 2);
  const paidPercent =
    activeFinance && activeFinance.totalAmount > 0
      ? Math.min(100, Math.round(((activeFinance.paidAmount || 0) / activeFinance.totalAmount) * 100))
      : 0;

  const milestoneStatus = (milestone: FinanceMilestone, idx: number) =>
    milestone.isPaid ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-hv-green-soft px-2.5 py-0.5 text-xs font-medium text-hv-green">
        <CheckCircle2 className="size-3.5" /> Paid
      </span>
    ) : data.contractStatus === "active" ? (
      userRoles?.isContractor ? (
        <button
          type="button"
          onClick={() => onPayMilestone?.(idx)}
          disabled={isPaying === idx}
          className={`inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-hv-brand px-4 text-sm font-medium text-white transition-colors hover:bg-hv-brand-deep disabled:opacity-60 sm:h-9 sm:w-auto ${focusRing}`}
        >
          {isPaying === idx && <Loader2 className="size-3.5 animate-spin" />}
          {isPaying === idx ? "Saving" : "Mark as paid"}
        </button>
      ) : (
        <span className="text-sm text-hv-sub">Awaiting payment</span>
      )
    ) : (
      <span className="text-sm text-hv-muted">After signing</span>
    );

  const paymentsView = activeFinance ? (
    <div className="space-y-8 p-5 sm:p-6">
      {/* Summary: one card, so long or converted amounts have the full width */}
      <section aria-label="Payment summary" className="rounded-2xl bg-hv-chip p-5 sm:p-6">
        <p className={label}>Contract value</p>
        <p className="mt-1 break-words text-[clamp(1.75rem,4vw,2.5rem)] font-normal leading-[1.1] tracking-[-0.045em] tabular-nums text-hv-ink">
          <Money amount={activeFinance.totalAmount || 0} currency={activeFinance.currency} digits={cents(activeFinance.totalAmount)} stacked />
        </p>

        <div
          className="mt-5 h-2 overflow-hidden rounded-full bg-white"
          role="progressbar"
          aria-valuenow={paidPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Paid so far"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-700 ${paidPercent === 100 ? "bg-hv-green" : "bg-hv-brand"}`}
            style={{ width: `${paidPercent}%` }}
          />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-4">
          <div className="min-w-0">
            <dt className="flex items-center gap-2 text-sm text-hv-sub">
              <span className="size-2 rounded-full bg-hv-green" /> Paid · {paidPercent}%
            </dt>
            <dd className="mt-1 break-words text-lg font-medium tracking-[-0.02em] tabular-nums text-hv-ink">
              <Money amount={activeFinance.paidAmount || 0} currency={activeFinance.currency} digits={cents(activeFinance.paidAmount)} stacked />
            </dd>
          </div>
          <div className="min-w-0 text-right">
            <dt className="flex items-center justify-end gap-2 text-sm text-hv-sub">
              <span className="size-2 rounded-full bg-hv-line-strong" /> Remaining
            </dt>
            <dd className="mt-1 break-words text-lg font-medium tracking-[-0.02em] tabular-nums text-hv-ink">
              <Money amount={activeFinance.dueAmount || 0} currency={activeFinance.currency} digits={cents(activeFinance.dueAmount)} stacked />
            </dd>
          </div>
        </dl>
      </section>

      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={heading}>Payment schedule</h2>
          {totalMilestones > 0 && (
            <span className="text-sm tabular-nums text-hv-sub">
              {paidMilestonesCount} of {totalMilestones} paid
            </span>
          )}
        </div>

        {totalMilestones === 0 ? (
          <div className="mt-4">{emptyState(CreditCard, "No milestones", "This contract has a total amount but no payment schedule.")}</div>
        ) : (
          <ol className="mt-3 divide-y divide-hv-line">
            {activeFinance.milestones!.map((milestone, idx) => (
              <li key={idx} className="flex gap-3 py-4 first:pt-2 last:pb-0 sm:gap-4">
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-medium tabular-nums ${
                    milestone.isPaid ? "bg-hv-green-soft text-hv-green" : "bg-hv-chip text-hv-sub"
                  }`}
                >
                  {milestone.isPaid ? <CheckCircle2 className="size-4" /> : idx + 1}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className={`break-words text-[15px] font-medium leading-snug ${milestone.isPaid ? "text-hv-sub" : "text-hv-ink"}`}>
                        {milestone.title || `Installment ${idx + 1}`}
                      </p>
                      <p className="mt-0.5 text-sm text-hv-sub">
                        {milestone.isPaid ? "Was due" : "Due"} {formatDate(milestone.dueDate) ?? "—"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`text-[15px] font-medium tabular-nums ${milestone.isPaid ? "text-hv-sub" : "text-hv-ink"}`}>
                        <Money amount={milestone.amount} currency={activeFinance.currency} digits={cents(milestone.amount)} stacked />
                      </p>
                      <div className="mt-1.5 hidden sm:block">{milestoneStatus(milestone, idx)}</div>
                    </div>
                  </div>
                  {/* Phones: status / action on its own row, full width */}
                  <div className="mt-2.5 sm:hidden">{milestoneStatus(milestone, idx)}</div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  ) : (
    <section className="p-5 sm:p-6">{emptyState(CreditCard, "No payment terms yet", "Totals and milestones will appear here once they are set.")}</section>
  );

  // Only the negotiation editor has a Document tab (to edit the text); otherwise the document has its own page.
  const documentTab = (
    <section className="flex flex-col p-5 sm:p-6">
      <h2 className={heading}>Edit document</h2>
      <textarea
        value={editContent}
        onChange={(e) => setEditContent?.(e.target.value)}
        className="mt-5 min-h-[60vh] w-full flex-1 rounded-2xl bg-hv-chip p-4 font-mono text-sm leading-relaxed text-hv-ink outline-none transition focus:bg-white focus:outline-2 focus:outline-hv-brand sm:p-5 xl:min-h-80"
        placeholder="Type your contract edits here..."
      />
    </section>
  );

  const clausesTab = (
    <section className="p-5 sm:p-6">
      <h2 className={heading}>Clauses</h2>
      {clauses.length === 0 ? (
        <div className="mt-4">{emptyState(ListChecks, "No clauses", "Clauses extracted from the contract will be listed here.")}</div>
      ) : (
        <ol className="mt-4 divide-y divide-hv-line">
          {clauses.map((c, idx) => (
            <li key={idx} className="flex gap-3 py-4 first:pt-0 last:pb-0 sm:gap-4">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-hv-chip text-xs font-medium tabular-nums text-hv-sub">
                {idx + 1}
              </span>
              <p className="text-[15px] leading-relaxed text-hv-body">{c}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );

  /* --------------------------------- Render -------------------------------- */
  return (
    <PageShell>
      {header}

      {/* The page scrolls as a whole; on wide screens the right column stays pinned beside it. */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          {renewalBanner}
          {notice}
          {topContent}
          {detailsDropdown}
          {toolList("xl:hidden")}

          {/* Pinned strip in the page colour, so scrolled content never shows beside the tabs. */}
          <div className="xl:sticky xl:-top-8 xl:z-20 xl:-my-3 xl:py-3" style={{ backgroundColor: "var(--hv-chip)" }}>
          <div
            role="tablist"
            aria-label="Contract sections"
            className="flex w-full gap-1 rounded-full bg-hv-card p-1.5 hv-scroll-x sm:inline-flex sm:w-fit sm:max-w-full"
          >
            {tabs.map((t) => {
              const selected = activeTab === t.key;
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  role="tab"
                  type="button"
                  id={`tab-${t.key}`}
                  aria-selected={selected}
                  aria-controls={`panel-${t.key}`}
                  onClick={() => setActiveTab(t.key)}
                  className={`inline-flex h-10 flex-[1_0_auto] snap-start items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 sm:flex-none text-sm font-medium transition-colors sm:gap-2 sm:px-4 sm:text-[15px] ${focusRing} ${
                    selected ? "bg-hv-ink text-white" : "text-hv-sub hover:bg-hv-chip hover:text-hv-ink"
                  }`}
                >
                  <Icon className={`size-4 shrink-0 ${selected ? "" : "text-hv-muted"} hidden sm:hidden ${tabs.length > 3 ? "" : "min-[380px]:block"}`} />
                  <span>{t.label}</span>
                  {t.count !== undefined && <span className={`tabular-nums ${selected ? "text-white/60" : "text-hv-muted"}`}>{t.count}</span>}
                </button>
              );
            })}
          </div>
          </div>

          {/* One panel for every tab: same size whichever tab is open; long content scrolls inside it. */}
          <div
            role="tabpanel"
            id={`panel-${activeTab}`}
            aria-labelledby={`tab-${activeTab}`}
            className="min-h-80 rounded-[1.75rem] bg-hv-card"
          >
            {activeTab === "overview" && overviewTab}
            {activeTab === "payments" && (isEditing ? paymentsEditor : paymentsView)}
            {activeTab === "document" && (documentTabContent ?? documentTab)}
            {activeTab === "clauses" && clausesTab}
          </div>

          {/* Below xl the sidebar is hidden: the history goes under the tabs. */}
          <LifecycleTimeline contract={data} className="xl:hidden" />
        </div>

        {sidebar}
      </div>

      {/* Room so the last content isn't hidden behind the phone action bar. */}
      <div className="h-[calc(4.5rem+env(safe-area-inset-bottom))] md:hidden" aria-hidden="true" />

      {/* ---------- Phone action bar (the app's bottom tabs are hidden on contract pages) ---------- */}
      <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden">
        <div className="flex items-center gap-1.5 rounded-full bg-hv-card/95 p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] ring-1 ring-hv-line backdrop-blur">
          {primary ? (
            <>
              <IconButton label="Ask Hive AI" onClick={() => setIsChatOpen(true)}>
                <Sparkles className="size-[18px] text-hv-brand" />
              </IconButton>
              {secondary.length > 0 && (
                <IconButton label="More actions" onClick={() => setMoreOpen(true)}>
                  <MoreHorizontal className="size-[18px]" />
                </IconButton>
              )}
              <ActionButton action={primary} onRun={runAction} className="h-11 flex-1 px-4 text-[15px]" />
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setIsChatOpen(true)}
                className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-hv-ink px-4 text-[15px] font-medium text-white ${focusRing}`}
              >
                <Sparkles className="size-4 text-hv-sky" /> Ask Hive AI
              </button>
              {secondary.length > 0 && (
                <IconButton label="More actions" onClick={() => setMoreOpen(true)}>
                  <MoreHorizontal className="size-[18px]" />
                </IconButton>
              )}
            </>
          )}
        </div>
      </div>

      {/* ---------- "More" sheet ---------- */}
      {moreOpen && (
        <Sheet label="More actions" onClose={() => setMoreOpen(false)}>
          <p className="px-2 pb-2 text-sm font-medium text-hv-muted">Actions</p>
          <ul className="space-y-1">
            {secondary.map((a) => {
              const Icon = a.icon;
              const danger = a.tone === "danger";
              const inner = (
                <>
                  <span className={`grid size-10 place-items-center rounded-full ${danger ? "bg-hv-red-soft text-hv-red" : "bg-hv-chip text-hv-ink"}`}>
                    {a.busy ? <Loader2 className="size-[18px] animate-spin" /> : <Icon className="size-[18px]" />}
                  </span>
                  <span className={`flex-1 text-[15px] font-medium ${danger ? "text-hv-red" : "text-hv-ink"}`}>{a.label}</span>
                </>
              );
              const cls = `flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-hv-chip disabled:opacity-50 ${focusRing}`;
              return (
                <li key={a.key}>
                  {a.href ? (
                    <Link href={a.href} className={cls} onClick={() => setMoreOpen(false)}>
                      {inner}
                    </Link>
                  ) : (
                    <button type="button" disabled={a.disabled || a.busy} onClick={() => runAction(a)} className={cls}>
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => setMoreOpen(false)} className={`${btnLine} mt-4 w-full`}>
            Cancel
          </button>
        </Sheet>
      )}

      {/* ---------- Confirm sheet ---------- */}
      {confirming?.confirm && (
        <Sheet label={confirming.confirm.title} onClose={() => setConfirming(null)}>
          <div className="px-2">
            <span
              className={`grid size-12 place-items-center rounded-full ${
                confirming.tone === "danger" ? "bg-hv-red-soft text-hv-red" : "bg-hv-brand-soft text-hv-brand"
              }`}
            >
              <confirming.icon className="size-5" />
            </span>
            <h2 className="mt-4 text-xl font-medium tracking-[-0.03em] text-hv-ink">{confirming.confirm.title}</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-hv-sub">{confirming.confirm.body}</p>
          </div>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setConfirming(null)} className={btnLine}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const a = confirming;
                setConfirming(null);
                a.onClick?.();
              }}
              className={confirming.tone === "danger" ? `${btnInk} !bg-hv-red hover:!bg-hv-red hover:opacity-90` : btnInk}
            >
              {confirming.confirm.confirmLabel}
            </button>
          </div>
        </Sheet>
      )}

      {/* ---------- Hive AI drawer (bottom sheet on phones) ---------- */}
      {isChatOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-hv-ink/30 motion-safe:animate-[hv-in_0.2s_ease-out]" onClick={() => setIsChatOpen(false)} aria-hidden="true" />
          <aside
            role="dialog"
            aria-label="Hive AI"
            className="fixed inset-x-0 bottom-0 top-10 z-50 flex flex-col overflow-hidden rounded-t-[1.75rem] bg-hv-card shadow-2xl motion-safe:animate-[hv-up_0.3s_ease-out] sm:inset-y-0 sm:left-auto sm:right-0 sm:top-0 sm:w-104 sm:rounded-none sm:animate-in sm:slide-in-from-right"
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-hv-line-strong sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-hv-line px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-full bg-hv-brand text-white">
                  <Sparkles className="size-4" />
                </span>
                <div>
                  <p className="text-[15px] font-medium leading-tight text-hv-ink">Hive AI</p>
                  <p className="text-xs text-hv-muted">Answers from this contract only</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setIsChatOpen(false)}
                className={`grid size-9 place-items-center rounded-full bg-hv-chip text-hv-sub hover:text-hv-ink ${focusRing}`}
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {chatMessages.map((m, i) => (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`prose prose-sm max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] ${
                      m.role === "user" ? "rounded-br-md bg-hv-brand text-white prose-invert" : "rounded-bl-md bg-hv-chip text-hv-body"
                    }`}
                  >
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown>
                  </div>
                </div>
              ))}
              {chatMessages.length === 1 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {AI_SUGGESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSendMessage(q)}
                      className={`rounded-full px-3.5 py-2 text-sm font-medium text-hv-brand ring-1 ring-inset ring-hv-brand/25 transition-colors hover:bg-hv-brand-soft ${focusRing}`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
              {isTyping && (
                <div className="flex items-center gap-2 text-sm text-hv-muted">
                  <Loader2 className="size-3.5 animate-spin" /> Thinking…
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              className="border-t border-hv-line p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4"
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
            >
              <div className="flex items-center gap-2 rounded-full bg-hv-chip p-1.5 pl-4">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask about this contract…"
                  className="min-w-0 flex-1 bg-transparent text-base text-hv-ink outline-none placeholder:text-hv-muted sm:text-[15px]"
                />
                <button
                  type="submit"
                  aria-label="Send"
                  disabled={!chatInput.trim() || isTyping}
                  className={`grid size-10 place-items-center rounded-full bg-hv-brand text-white transition-colors hover:bg-hv-brand-deep disabled:opacity-40 ${focusRing}`}
                >
                  <Send className="size-4" />
                </button>
              </div>
            </form>
          </aside>
        </>
      )}
    </PageShell>
  );
}

/* --------------------------------- Pieces --------------------------------- */


function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`grid size-11 shrink-0 place-items-center rounded-full bg-hv-chip text-hv-ink transition-colors active:bg-hv-line ${focusRing}`}
    >
      {children}
    </button>
  );
}

function ActionButton({ action: a, onRun, className = "" }: { action: ContractAction; onRun: (a: ContractAction) => void; className?: string }) {
  const Icon = a.icon;
  const tone =
    a.tone === "primary" ? btnInk : a.tone === "danger" ? `${btnLine} text-hv-red hover:shadow-[inset_0_0_0_1px_var(--hv-red)]` : btnLine;
  const content = (
    <>
      {a.busy ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
      {a.label}
    </>
  );
  if (a.href) {
    return (
      <Link href={a.href} className={`${tone} ${className}`}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={() => onRun(a)} disabled={a.disabled || a.busy} className={`${tone} ${className}`}>
      {content}
    </button>
  );
}

/** Bottom sheet on phones, centred dialog from sm up. */
function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-hv-ink/40 motion-safe:animate-[hv-in_0.2s_ease-out] sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-t-[1.75rem] bg-hv-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl motion-safe:animate-[hv-up_0.25s_ease-out] sm:max-w-md sm:rounded-[1.75rem] sm:p-6"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-hv-line-strong sm:hidden" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
