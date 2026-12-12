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
import { Contract, Financial, FinanceMilestone, PAYMENT_METHODS, PaymentDetails, PaymentMethod } from "@/types/contract";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import type { ConversationType } from "@/types/conversation";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,

  Clock,
  CreditCard,
  FileText,
  History as HistoryIcon,
  LayoutList,
  ListChecks,
  Loader2,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Plus,

  Send,
  ShieldAlert,
  UserRound,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { Money } from "@/components/preferences/PreferencesProvider";
import { getStage, getStatusLabel, formatDate, daysUntil, initials, getContractHref } from "@/components/dashboard/contractStatus";
import { NextStepCard, PageShell, StickySide, pillBtn, btnInk, btnLine, chip, fillMin, focusRing, pageTitle, tile, BackLink } from "./ui";
import LifecycleTimeline from "./LifecycleTimeline";
import { headingSlug, parseContract, sectionSlug, sectionSummary } from "./parseContract";
import { sentenceCase } from "./ContractPaper";
import { getContractTemplate, isValidContractType } from "@/lib/contract-templates/registry";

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
  /** Records a payment phase as paid with its transaction details. Throws (with a message) on failure. */
  onPayMilestone?: (index: number, details: PaymentDetails) => Promise<void>;
  isPaying?: number | null;
  onFinanceChange?: (finance: Financial) => void;
  tempFinance?: Financial | null;
  /** Active contracts: ask to end early (with a reason), agree to the other side's request, or take yours
   *  back with withdraw. Ends when both have asked. Throws (with a message) on failure. */
  onRequestTerminate?: (opts?: { withdraw?: boolean; note?: string }) => Promise<void>;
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

type TabKey = "overview" | "payments" | "closeout" | "document" | "clauses" | "history";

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
  // An active contract with close-out actions gets a "Close out" tab (payments, then completion).
  const canClose = data?.contractStatus === "active" && !!(onRequestTerminate || onRequestComplete);
  const [activeTab, setActiveTab] = useUrlChoice<TabKey>(
    "tab",
    hasDocTab ? "document" : "overview",
    [
      "overview",
      "payments",
      ...(canClose ? (["closeout"] as const) : []),
      ...(hasDocTab ? (["document"] as const) : []),
      "clauses",
      "history",
    ],
  );
  const [logoFailed, setLogoFailed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const [confirming, setConfirming] = useState<ContractAction | null>(null);
  // The payment phase being recorded in the "Record payment" dialog.
  const [payTarget, setPayTarget] = useState<number | null>(null);
  // The "End early" dialog: open while asking to end, or agreeing to the other side's request.
  const [endOpen, setEndOpen] = useState(false);
  const [endBusy, setEndBusy] = useState(false);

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
  // On phones the tab bar scrolls sideways: keep the selected tab in view (e.g. ?tab=history on load).
  const tabListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = tabListRef.current;
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const left = tab.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
    if (left < list.scrollLeft || left + tab.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: Math.max(0, left - 16), behavior: "smooth" });
    }
  }, [activeTab, loading]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isTyping]);

  // Escape closes whichever overlay is open.
  const anyOverlay = isChatOpen || moreOpen || !!confirming || payTarget !== null || endOpen;
  useEffect(() => {
    if (!anyOverlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setIsChatOpen(false);
      setMoreOpen(false);
      setConfirming(null);
      setPayTarget(null);
      setEndOpen(false);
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
          <div className={`grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] ${fillMin}`}>
            <div className="space-y-6">
              <div className="h-20 rounded-[1.75rem] bg-hv-card" />
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:hidden">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-24 rounded-3xl bg-hv-card" />
                ))}
              </div>
              <div className="h-13 w-96 max-w-full rounded-full bg-hv-card" />
              <div className="h-80 rounded-[1.75rem] bg-hv-card" />
            </div>
            <div className="hidden space-y-4 xl:block">
              <div className="h-60 rounded-[1.75rem] bg-hv-card" />
              <div className="h-40 rounded-[1.75rem] bg-hv-card" />
            </div>
          </div>
        </div>
      </PageShell>
    );

  if (error || !data)
    return (
      <PageShell>
        {backLink}
        <div className={`${tile} flex flex-col items-center py-10 sm:py-16 text-center`}>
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

  // The latest request to end from one side, for its date and reason (a withdrawal clears it).
  const endRequestBy = (side: "owner" | "partyB") => {
    // Only the two parties ask; a step with no side is the counterparty's (linked through a profile, not a user ID).
    const step = [...(data.timeline ?? [])].reverse().find((s) => s.type === "request_termination" && (s.by ?? "partyB") === side);
    return step && step.note !== "Request withdrawn" ? step : null;
  };
  const mySide = isOwner ? "owner" : "partyB";
  const myEndRequest = hasUserRequestedTermination ? endRequestBy(mySide) : null;
  const theirEndRequest = hasOtherPartyRequestedTermination ? endRequestBy(mySide === "owner" ? "partyB" : "owner") : null;

  const activeFinance = tempFinance || finance;
  // Whole amounts without ".00"; cents only when there are some.
  const cents = (n?: number | null) => (Number.isInteger(Number(n) || 0) ? 0 : 2);
  const isStarted = data?.contractStatus === "active" || data?.contractStatus === "completed";
  const totalMilestones = activeFinance?.milestones?.length || 0;
  const paidMilestonesCount = activeFinance?.milestones?.filter((m) => m.isPaid).length || 0;
  // Once every payment phase is paid the contract is fully paid, even when the phase amounts don't add up
  // to the total exactly (rounding when amounts were converted between currencies).
  const everyPhasePaid = totalMilestones > 0 && paidMilestonesCount === totalMilestones;
  const paidTotal = everyPhasePaid ? activeFinance?.totalAmount || 0 : activeFinance?.paidAmount || 0;
  const dueTotal = everyPhasePaid ? 0 : activeFinance?.dueAmount || 0;
  const financialProgress = totalMilestones > 0 ? Math.round((paidMilestonesCount / totalMilestones) * 100) : data?.progress || 0;
  const displayedProgress = isStarted ? (activeFinance && totalMilestones > 0 ? financialProgress : data?.progress || 0) : 0;

  const stage = getStage(data.contractStatus);
  const statusLabel = getStatusLabel(data.contractStatus);
  const role = data.viewerRole ? ROLE_LABELS[data.viewerRole] : null;
  const clauses = data.clauses ?? [];
  // The Clauses tab lists the sections of the actual document; each opens the reader at that section.
  const parsedDoc = parseContract(data.contractContent || "");
  const structuredDoc = parsedDoc.sections.filter((s) => s.heading).length >= 2;
  const optionalTexts =
    data.contractType && isValidContractType(data.contractType) ? getContractTemplate(data.contractType).optionalClauses : {};
  const addedSlugs = new Set(clauses.map((id) => (optionalTexts[id] ? headingSlug(optionalTexts[id]) : null)).filter(Boolean));
  let headingNo = 0;
  const sectionRows = structuredDoc
    ? parsedDoc.sections.map((s) => ({
        slug: sectionSlug(s),
        n: s.heading ? ++headingNo : null,
        title: s.heading ? sentenceCase(s.heading.replace(/\s*\(.*\)$/, "")) : s.label,
        summary: sectionSummary(s),
        added: addedSlugs.has(sectionSlug(s)),
      }))
    : [];
  const clauseCount = structuredDoc ? sectionRows.length : clauses.length;
  // The "Payment: ..." point only repeats the contract value, which is always shown with the key numbers.
  const keypoints = (data.keypoints ?? []).filter((k) => !(activeFinance && k.toLowerCase().trim().startsWith("payment:")));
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
    ...(canClose ? [{ key: "closeout" as const, label: "Close out", icon: CheckCircle2 }] : []),
    ...(hasDocTab ? [{ key: "document" as const, label: "Document", icon: FileText }] : []),
    { key: "clauses", label: "Clauses", icon: ListChecks, count: clauseCount || undefined },
    { key: "history", label: "History", icon: HistoryIcon },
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
    <div className="flex flex-col items-center rounded-2xl bg-hv-chip px-4 py-10 text-center sm:px-6 sm:py-14">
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
          {/* Document, conversation and risk check: one swipeable row instead of a stacked list. */}
          <nav aria-label="Contract tools" className="-mx-1 mt-5 flex gap-2 px-1 hv-scroll-x xl:hidden">
            {tools.map(({ key, icon: Icon, title, href }) => (
              <Link
                key={key}
                href={href}
                className={`inline-flex h-10 shrink-0 snap-start items-center gap-2 rounded-full bg-hv-card px-4 text-sm font-medium text-hv-ink transition-colors hover:bg-hv-line ${focusRing}`}
              >
                <Icon className="size-4 text-hv-sub" />
                {title}
              </Link>
            ))}
          </nav>
        </div>

        {/* Header buttons from md up; phones use the bottom action bar. */}
        <div className="hidden flex-wrap gap-2 md:flex lg:shrink-0 lg:flex-nowrap lg:justify-end">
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

  const latestRenewal = data.renewedTo?.[data.renewedTo.length - 1];
  const pill = pillBtn;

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


  /* ------------------------------- Close out ------------------------------- */
  // An active contract closes in order: every payment phase is paid, then both sides confirm the work
  // is complete. Ending early is a separate, quieter way out. The server enforces the same order
  // (lib/mutualRequest.ts refuses completion while a payment is due).
  const phases = activeFinance?.milestones ?? [];
  const duePhases = phases.filter((m) => !m.isPaid);
  const paymentsDone = duePhases.length === 0;
  const nextDueIdx = phases.findIndex((m) => !m.isPaid);
  const nextDue = nextDueIdx >= 0 ? phases[nextDueIdx] : null;
  const phaseName = (idx: number) => phases[idx]?.title || `Installment ${idx + 1}`;
  const canMarkPaid = !!onPayMilestone && !!userRoles?.isContractor;
  const theyAskedToEnd = !!hasOtherPartyRequestedTermination && !hasUserRequestedTermination;
  const theyConfirmed = !!hasOtherPartyRequestedCompletion && !hasUserRequestedCompletion;
  const nextDueDays = nextDue ? daysUntil(nextDue.dueDate) : null;
  const nextDueWhen =
    nextDueDays === null ? "" : nextDueDays < 0 ? `${-nextDueDays} ${nextDueDays === -1 ? "day" : "days"} late` : nextDueDays === 0 ? "due today" : `due in ${nextDueDays} ${nextDueDays === 1 ? "day" : "days"}`;

  const stepDot = (state: "done" | "current" | "locked", n: number) => (
    <span
      className={`relative z-10 grid size-8 shrink-0 place-items-center rounded-full text-sm font-medium tabular-nums ${
        state === "done" ? "bg-hv-green text-white" : state === "current" ? "bg-hv-ink text-white" : "bg-hv-chip text-hv-muted"
      }`}
    >
      {state === "done" ? <Check className="size-4" strokeWidth={2.5} /> : n}
    </span>
  );

  /* ------------------------------- End early ------------------------------- */
  // Three states: nobody asked (offer it), I asked (waiting, take back), they asked (review and agree).
  const takeBackEnd = async () => {
    setEndBusy(true);
    try {
      await onRequestTerminate?.({ withdraw: true });
    } finally {
      setEndBusy(false);
    }
  };
  const quote = (text?: string) => text && <span className="mt-1.5 block break-words text-hv-body">“{text}”</span>;
  const endEarlyCard = !onRequestTerminate ? null : theyAskedToEnd ? (
    <div className="rounded-2xl bg-hv-red-soft p-4 sm:p-5">
      <div className="flex gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-hv-red">
          <ShieldAlert className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium text-hv-ink">{otherName} asked to end early</p>
          <p className="mt-0.5 text-sm text-hv-sub">
            {theirEndRequest?.at ? `Asked ${formatDate(theirEndRequest.at)}. ` : ""}If you don&apos;t agree, the contract carries on as normal.
            {quote(theirEndRequest?.note)}
          </p>
          <button type="button" onClick={() => setEndOpen(true)} className={`${pill("red")} mt-3 w-full sm:w-auto`}>
            Review request
          </button>
        </div>
      </div>
    </div>
  ) : hasUserRequestedTermination ? (
    <div className="rounded-2xl bg-hv-chip p-4 sm:p-5">
      <div className="flex gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-hv-sub">
          <Clock className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium text-hv-ink">You asked to end early</p>
          <p className="mt-0.5 text-sm text-hv-sub">
            {myEndRequest?.at ? `Sent ${formatDate(myEndRequest.at)}. ` : ""}Waiting for {otherName} to agree. Until then nothing changes.
            {quote(myEndRequest?.note)}
          </p>
          <button type="button" disabled={endBusy} onClick={takeBackEnd} className={`${pill("line")} mt-3 w-full sm:w-auto`}>
            {endBusy && <Loader2 className="size-3.5 animate-spin" />}
            Take back request
          </button>
        </div>
      </div>
    </div>
  ) : (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-[15px] font-medium text-hv-ink">End early</p>
        <p className="mt-0.5 text-sm text-hv-sub">Need to stop before the work is done? Both of you have to agree.</p>
      </div>
      <button
        type="button"
        onClick={() => setEndOpen(true)}
        className={`${pill("line")} w-full text-hv-red! sm:w-auto`}
      >
        <ShieldAlert className="size-4" />
        Request to end
      </button>
    </div>
  );

  const closeOutTab = canClose ? (
    <section className="p-4 sm:p-6">
      <h2 className={heading}>Close out</h2>
      <p className="mt-1 text-sm text-hv-sub">Finish every payment, then both of you confirm the work is done.</p>

      <ol className="relative mt-6 max-w-2xl space-y-7 before:absolute before:bottom-4 before:left-4 before:top-4 before:w-px before:bg-hv-line">
        {/* Step 1: payments (the full schedule lives in the Payments tab) */}
        <li className="flex gap-3">
          {stepDot(paymentsDone ? "done" : "current", 1)}
          <div className="min-w-0 flex-1 pt-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <p className="text-[15px] font-medium text-hv-ink">Payments</p>
              <p className={`text-sm tabular-nums ${paymentsDone ? "text-hv-green" : "text-hv-sub"}`}>
                {phases.length === 0 ? "No schedule" : paymentsDone ? "All paid" : `${phases.length - duePhases.length} of ${phases.length} paid`}
              </p>
            </div>
            {phases.length > 0 && (
              <div className="mt-2.5 flex gap-1" aria-hidden>
                {phases.map((m, idx) => (
                  <span key={idx} className={`h-1.5 flex-1 rounded-full ${m.isPaid ? "bg-hv-green" : idx === nextDueIdx ? "bg-hv-brand" : "bg-hv-chip"}`} />
                ))}
              </div>
            )}
            {nextDue && (
              <p className="mt-2.5 text-sm text-hv-sub">
                Next: <span className="font-medium text-hv-ink">{phaseName(nextDueIdx)}</span> ·{" "}
                <Money amount={nextDue.amount} currency={activeFinance?.currency} digits={cents(nextDue.amount)} />
                {nextDueWhen && <span className={nextDueDays !== null && nextDueDays < 0 ? "text-hv-red" : ""}> · {nextDueWhen}</span>}
              </p>
            )}
            <button
              type="button"
              onClick={() => setActiveTab("payments")}
              className={`mt-2 inline-flex items-center gap-1 rounded-full text-sm font-medium text-hv-brand hover:underline ${focusRing}`}
            >
              {paymentsDone ? "View payments" : canMarkPaid ? "Record payments" : "View payments"} <ArrowRight className="size-3.5" />
            </button>
          </div>
        </li>

        {/* Step 2: both confirm */}
        {onRequestComplete && (
          <li className="flex gap-3">
            {stepDot(hasUserRequestedCompletion ? "done" : paymentsDone ? "current" : "locked", 2)}
            <div className="min-w-0 flex-1 pt-1">
              <p className={`text-[15px] font-medium ${paymentsDone ? "text-hv-ink" : "text-hv-muted"}`}>Confirm completion</p>
              <p className="mt-0.5 text-sm text-hv-sub">
                {!paymentsDone
                  ? `Unlocks when ${duePhases.length === 1 ? "the last payment is" : `the last ${duePhases.length} payments are`} made.`
                  : hasUserRequestedCompletion
                    ? `You confirmed. Waiting for ${otherName}.`
                    : theyConfirmed
                      ? `${otherName} confirmed. Confirm to close the contract.`
                      : "Both of you confirm. The contract closes when the second one does."}
              </p>
              <div className="mt-3">
                {hasUserRequestedCompletion ? (
                  <button type="button" onClick={() => onRequestComplete(true)} className={`${pill("line")} w-full sm:w-auto`}>
                    Take back
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!paymentsDone}
                    onClick={() => runAction(completeAction)}
                    className={`${pill(theyConfirmed ? "green" : "ink")} w-full disabled:cursor-not-allowed disabled:bg-hv-chip disabled:text-hv-muted disabled:opacity-100 sm:w-auto`}
                  >
                    {!paymentsDone && <Lock className="size-3.5" />}
                    {completeAction.label}
                  </button>
                )}
              </div>
            </div>
          </li>
        )}
      </ol>

      {/* Ending early: a separate path below the normal one, so it isn't mistaken for how to finish. */}
      {onRequestTerminate && <div className="mt-8 max-w-2xl border-t border-hv-line pt-6">{endEarlyCard}</div>}

      {renewalNote && <p className="mt-4 text-sm">{renewalNote}</p>}
    </section>
  ) : null;

  /* ------------------------------- Next step ------------------------------- */
  // One card under the header that says where the contract stands and the single thing to do now.
  // It replaces the separate banners (reply needed, completion, termination, payments).
  const nextCard = (
    tone: "brand" | "green" | "red" | "plain",
    Icon: LucideIcon,
    title: React.ReactNode,
    body: React.ReactNode,
    action?: React.ReactNode,
  ) => <NextStepCard tone={tone} icon={Icon} title={title} body={body} action={action} />;

  const nextStep = !canClose
    ? null
    : theyAskedToEnd
      ? nextCard(
          "red",
          ShieldAlert,
          `${otherName} wants to end this contract early`,
          <>
            {theirEndRequest?.note ? `“${theirEndRequest.note}” ` : ""}If you agree, the contract is terminated. If not, it carries on.
          </>,
          <button type="button" onClick={() => setEndOpen(true)} className={pill("red")}>
            Review request
          </button>,
        )
      : theyConfirmed && paymentsDone && onRequestComplete
        ? nextCard(
            "green",
            CheckCircle2,
            `${otherName} confirmed the work is complete`,
            "Every payment is made. Confirm to close the contract.",
            <button type="button" onClick={() => runAction(completeAction)} className={pill("green")}>
              {completeAction.label}
            </button>,
          )
        : hasUserRequestedCompletion
          ? nextCard(
              "plain",
              Clock,
              `Waiting for ${otherName} to confirm completion`,
              "You confirmed the work is done. The contract closes when they confirm too.",
              <button type="button" onClick={() => onRequestComplete?.(true)} className={pill("line")}>
                Take back
              </button>,
            )
          : nextDue
            ? nextCard(
                nextDueDays !== null && nextDueDays < 0 ? "red" : "brand",
                CreditCard,
                <>
                  Next payment: {phaseName(nextDueIdx)} ·{" "}
                  <Money amount={nextDue.amount} currency={activeFinance?.currency} digits={cents(nextDue.amount)} />
                </>,
                <>
                  {formatDate(nextDue.dueDate) ? `Due ${formatDate(nextDue.dueDate)}` : "No due date"}
                  {nextDueWhen && ` (${nextDueWhen})`} · {phases.length - duePhases.length} of {phases.length} paid
                  {theyConfirmed && `. ${otherName} confirmed the work; finish the payments to close.`}
                </>,
                canMarkPaid ? (
                  <button type="button" onClick={() => setPayTarget(nextDueIdx)} className={pill("ink")}>
                    <Check className="size-4" />
                    Mark as paid
                  </button>
                ) : (
                  <button type="button" onClick={() => setActiveTab("payments")} className={pill("line")}>
                    View payments
                  </button>
                ),
              )
            : hasUserRequestedTermination
              ? nextCard(
                  "plain",
                  Clock,
                  `Waiting for ${otherName} to agree to end early`,
                  "The contract ends when they agree. Until then nothing changes.",
                  <button type="button" disabled={endBusy} onClick={takeBackEnd} className={pill("line")}>
                    Take back
                  </button>,
                )
              : onRequestComplete
                ? nextCard(
                    "green",
                    CheckCircle2,
                    phases.length > 0 ? "All payments are made" : "Ready to close when the work is done",
                    "When the work is done, confirm completion. The contract closes when you both have.",
                    <button type="button" onClick={() => runAction(completeAction)} className={pill("ink")}>
                      {completeAction.label}
                    </button>,
                  )
                : null;

  // Closed contracts: the same card, saying how it ended and offering a renewal.
  const closedAt = data.contractStatus === "terminated" ? data.terminatedAt : data.completedAt;
  const notice = closed
    ? nextCard(
        data.contractStatus === "terminated" ? "red" : "green",
        data.contractStatus === "terminated" ? ShieldAlert : CheckCircle2,
        <>
          {data.exit
            ? `${data.exit.by === (isOwner ? "owner" : "partyB") ? "You" : otherName} exited the deal`
            : data.contractStatus === "terminated"
              ? "Terminated"
              : "Completed"}
          {closedAt && ` on ${formatDate(closedAt)}`}
        </>,
        <>
          {data.exit?.reason && <>Reason: “{data.exit.reason}”. </>}
          This contract is closed and kept as a record.{" "}
          {renewalNote ?? (data.canRenew ? "To work together again, renew it as a new contract." : "")}
        </>,
        data.canRenew && onRenew && !latestRenewal ? (
          <button type="button" onClick={onRenew} className={pill("ink")}>
            Renew contract
          </button>
        ) : undefined,
      )
    : null;

  /* ------------------------------ Key facts -------------------------------- */
  // Four numbers in one row (a swipeable row on phones). Replaces the Details dropdown and side card.
  const facts: { k: string; v: React.ReactNode; sub?: React.ReactNode; bar?: number }[] = [
    {
      k: "Value",
      v: activeFinance ? <Money amount={activeFinance.totalAmount || 0} currency={activeFinance.currency} digits={0} /> : "Not set",
      sub: totalMilestones > 0 ? `${totalMilestones} ${totalMilestones === 1 ? "payment" : "payments"}` : "No payment schedule",
    },
    isStarted
      ? {
          k: "Paid",
          v: activeFinance ? <Money amount={paidTotal} currency={activeFinance.currency} digits={0} /> : "—",
          sub: totalMilestones > 0 ? `${paidMilestonesCount} of ${totalMilestones} payments` : undefined,
        }
      : { k: "Starts", v: start ?? "Not set" },
    {
      k: "Deadline",
      v: end ?? "Not set",
      sub: deadlineNote ? <span className={daysLeft !== null && daysLeft < 0 ? "text-hv-red" : undefined}>{deadlineNote}</span> : undefined,
    },
    { k: "Progress", v: `${displayedProgress}%`, bar: displayedProgress },
  ];

  const factsStrip = (
    <dl className="-mx-1 flex gap-2 px-1 hv-scroll-x sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-3 sm:px-0 lg:grid-cols-4">
      {facts.map((f) => (
        <div key={f.k} className="w-[60%] min-w-[10rem] shrink-0 snap-start rounded-2xl bg-hv-card p-4 sm:w-auto sm:min-w-0 sm:rounded-3xl sm:p-5">
          <dt className="text-sm text-hv-sub">{f.k}</dt>
          <dd className="mt-1 break-words text-xl font-normal leading-tight tracking-[-0.04em] tabular-nums text-hv-ink sm:text-2xl">{f.v}</dd>
          {f.bar !== undefined ? (
            <dd className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-hv-chip" aria-hidden>
              <span className={`block h-full rounded-full ${f.bar === 100 ? "bg-hv-green" : "bg-hv-brand"}`} style={{ width: `${f.bar}%` }} />
            </dd>
          ) : (
            f.sub && <dd className="mt-0.5 break-words text-sm text-hv-sub">{f.sub}</dd>
          )}
        </div>
      ))}
    </dl>
  );

  // Who and when: shown in the Overview tab.
  const partiesSection = (
    <dl className="mt-3 divide-y divide-hv-line rounded-2xl bg-hv-chip px-4 text-[15px]">
      {[
        { k: "Start date", v: start ?? "—" },
        { k: "Deadline", v: end ?? "—" },
        { k: "Created by", v: data.ownerEmail || "—" },
        { k: "Counterparty", v: data.partyB_Email || data.counterpartyName || "Not invited yet" },
        ...(role ? [{ k: "Your role", v: role }] : []),
      ].map((row) => (
        <div key={row.k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-3">
          <dt className="shrink-0 text-hv-sub">{row.k}</dt>
          <dd className="ml-auto min-w-0 text-right font-medium text-hv-ink [overflow-wrap:anywhere]">{row.v}</dd>
        </div>
      ))}
    </dl>
  );

  /* ---------------------------------- Tabs --------------------------------- */
  const overviewTab = (
    <section className="grid gap-8 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-1">
      <div className="min-w-0">
      <h2 className={heading}>Summary</h2>
      <p className="mt-3 max-w-4xl whitespace-pre-line text-[15px] leading-relaxed text-hv-body">{data.summary || "No summary yet."}</p>

      {keypoints.length > 0 && (
        <>
          <h2 className={`${heading} mt-8`}>Key points</h2>
          <ul className="mt-3 grid gap-2 xl:grid-cols-2">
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
      </div>
      {/* On xl the right column shows parties and dates instead. */}
      <div className="min-w-0 xl:hidden">
        <h2 className={heading}>Parties and dates</h2>
        {partiesSection}
      </div>
    </section>
  );

  const paymentsEditor = (
    <section className="p-4 sm:p-6">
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


  const paidPercent =
    activeFinance && activeFinance.totalAmount > 0
      ? Math.min(100, Math.round((paidTotal / activeFinance.totalAmount) * 100))
      : 0;

  // The latest paid transaction recorded for a payment phase (older data has none).
  const paymentFor = (idx: number) =>
    [...(activeFinance?.transactions ?? [])].reverse().find((t) => t.milestoneIndex === idx && t.status === "paid") ?? null;
  const methodLabel = (m?: string) => PAYMENT_METHODS.find((x) => x.key === m)?.label ?? "Other";

  const milestoneStatus = (milestone: FinanceMilestone, idx: number) =>
    milestone.isPaid ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-hv-green-soft px-2.5 py-0.5 text-xs font-medium text-hv-green">
        <CheckCircle2 className="size-3.5" /> Paid
      </span>
    ) : data.contractStatus === "active" ? (
      userRoles?.isContractor ? (
        <button
          type="button"
          onClick={() => setPayTarget(idx)}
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
    <div className="space-y-6 p-4 sm:space-y-8 sm:p-6">
      {/* Summary: one card, so long or converted amounts have the full width */}
      <section aria-label="Payment summary" className="rounded-2xl bg-hv-chip p-4 sm:p-6">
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
              <Money amount={paidTotal} currency={activeFinance.currency} digits={cents(paidTotal)} stacked />
            </dd>
          </div>
          <div className="min-w-0 text-right">
            <dt className="flex items-center justify-end gap-2 text-sm text-hv-sub">
              <span className="size-2 rounded-full bg-hv-line-strong" /> Remaining
            </dt>
            <dd className="mt-1 break-words text-lg font-medium tracking-[-0.02em] tabular-nums text-hv-ink">
              <Money amount={dueTotal} currency={activeFinance.currency} digits={cents(dueTotal)} stacked />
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
                      {/* The recorded transaction: when, how, and the reference */}
                      {(() => {
                        const tx = milestone.isPaid ? paymentFor(idx) : null;
                        if (!tx) return null;
                        return (
                          <p className="mt-1 break-words text-sm text-hv-body">
                            Paid {formatDate(tx.date)} · {methodLabel(tx.paymentMethod)}
                            {tx.reference && <span className="text-hv-sub"> · Ref {tx.reference}</span>}
                            {tx.description && tx.description !== (milestone.title || `Installment ${idx + 1}`) && (
                              <span className="block text-hv-sub">“{tx.description}”</span>
                            )}
                          </p>
                        );
                      })()}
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
    <section className="p-4 sm:p-6">{emptyState(CreditCard, "No payment terms yet", "Totals and milestones will appear here once they are set.")}</section>
  );

  // Only the negotiation editor has a Document tab (to edit the text); otherwise the document has its own page.
  const documentTab = (
    <section className="flex flex-col p-4 sm:p-6">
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
    <section className="p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={heading}>Clauses</h2>
        {structuredDoc && <p className="text-sm text-hv-sub">Open any clause to read it in the document.</p>}
      </div>
      {structuredDoc ? (
        <ol className="-mx-2 mt-4">
          {sectionRows.map((row) => (
            <li key={row.slug}>
              <Link
                href={`${basePath}/document?section=${encodeURIComponent(row.slug)}`}
                className={`group flex items-start gap-3 rounded-2xl px-2 py-3 transition-colors hover:bg-hv-chip sm:gap-4 ${focusRing}`}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-hv-chip text-xs font-medium tabular-nums text-hv-sub group-hover:bg-hv-card">
                  {row.n !== null ? String(row.n).padStart(2, "0") : <FileText className="size-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-medium text-hv-ink">{row.title}</span>
                    {row.added && (
                      <span className="rounded-full bg-hv-brand-soft px-2 py-0.5 text-xs font-medium text-hv-brand">Added protection</span>
                    )}
                  </span>
                  {row.summary && <span className="mt-0.5 line-clamp-2 block text-sm leading-relaxed text-hv-sub">{row.summary}</span>}
                </span>
                <ArrowRight className="mt-1.5 size-4 shrink-0 text-hv-muted transition-transform group-hover:translate-x-0.5 group-hover:text-hv-ink" />
              </Link>
            </li>
          ))}
        </ol>
      ) : clauses.length === 0 ? (
        <div className="mt-4">{emptyState(ListChecks, "No clauses", "Clauses extracted from the contract will be listed here.")}</div>
      ) : (
        <ol className="mt-4 divide-y divide-hv-line">
          {clauses.map((c, idx) => (
            <li key={idx} className="flex gap-3 py-4 first:pt-0 last:pb-0 sm:gap-4">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-hv-chip text-xs font-medium tabular-nums text-hv-sub">
                {idx + 1}
              </span>
              <p className="max-w-4xl text-[15px] leading-relaxed text-hv-body">{c}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );

  /* ------------------------------ Right column ----------------------------- */
  // Wide screens only. The key numbers, the people and the tools live here; the left column keeps what to
  // do now and the details in tabs. Below xl the same information shows inline instead (numbers row,
  // tool chips, "Parties and dates" in Overview), never both at once.
  const lateDeadline = daysLeft !== null && daysLeft < 0 && !closed;
  const person = (name: string, sub: string, email?: string, me = false) => (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${me ? "bg-hv-brand-soft text-hv-brand" : "bg-hv-chip text-hv-sub"}`}
      >
        {me ? <UserRound className="size-4" /> : initials(name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[15px] font-medium text-hv-ink">{name}</span>
        <span className="block text-sm text-hv-sub [overflow-wrap:anywhere]">{email ? `${sub} · ${email}` : sub}</span>
      </span>
    </li>
  );

  const rail = (
    <StickySide className="hidden flex-col gap-4 xl:sticky xl:flex">
      {/* At a glance: value, payments by phase, dates */}
      <section aria-label="At a glance" className="rounded-[1.75rem] bg-hv-ink p-4 sm:p-6 text-white">
        <p className="text-sm text-white/60">Contract value</p>
        <p className="mt-1 break-words text-[2rem] font-normal leading-tight tracking-[-0.045em] tabular-nums">
          {activeFinance ? <Money amount={activeFinance.totalAmount || 0} currency={activeFinance.currency} digits={0} stacked /> : "Not set"}
        </p>

        {phases.length > 0 && (
          <div className="mt-5">
            <div className="flex gap-1" aria-hidden>
              {phases.map((m, idx) => (
                <span key={idx} className={`h-1.5 flex-1 rounded-full ${m.isPaid ? "bg-hv-green" : isStarted && idx === nextDueIdx ? "bg-white/60" : "bg-white/15"}`} />
              ))}
            </div>
            <p className="mt-2 flex flex-wrap justify-between gap-x-3 text-sm text-white/70">
              <span>{isStarted ? `${paidMilestonesCount} of ${totalMilestones} paid` : `${totalMilestones} payments planned`}</span>
              {isStarted && (
                <span className="tabular-nums text-white">
                  <Money amount={paidTotal} currency={activeFinance?.currency} digits={0} />
                </span>
              )}
            </p>
          </div>
        )}

        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-5">
          <div className="min-w-0">
            <dt className="text-xs text-white/50">Starts</dt>
            <dd className="mt-0.5 text-[15px] font-medium">{start ?? "Not set"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-white/50">Deadline</dt>
            <dd className="mt-0.5 text-[15px] font-medium">{end ?? "Not set"}</dd>
            {deadlineNote && <dd className={`text-xs ${lateDeadline ? "text-red-300" : "text-white/60"}`}>{deadlineNote}</dd>}
          </div>
        </dl>
      </section>

      {/* Parties */}
      <section aria-labelledby="rail-parties" className={tile}>
        <h2 id="rail-parties" className={`${heading} mb-3`}>
          Parties
        </h2>
        <ul className="divide-y divide-hv-line">
          {person(isOwner ? "You" : otherName, "Created it", data.ownerEmail || undefined, !!isOwner)}
          {person(
            isOwner ? (data.partyB_Email || data.counterpartyName ? otherName : "Not invited yet") : "You",
            "Counterparty",
            data.partyB_Email || undefined,
            !isOwner,
          )}
        </ul>
      </section>

      {/* Tools */}
      <nav className="rounded-[1.75rem] bg-hv-card p-2" aria-label="Contract tools">
        {tools.map(({ key, icon: Icon, title, href }) => (
          <Link
            key={key}
            href={href}
            className={`group flex items-center gap-3 rounded-2xl px-4 py-3.5 transition-colors hover:bg-hv-chip ${focusRing}`}
          >
            <Icon className="size-[18px] shrink-0 text-hv-sub" />
            <span className="flex-1 text-[15px] font-medium text-hv-ink">{title}</span>
            <ArrowUpRight className="size-4 text-hv-muted transition-colors group-hover:text-hv-ink" />
          </Link>
        ))}
      </nav>
    </StickySide>
  );

  /* --------------------------------- Render -------------------------------- */
  return (
    <PageShell>
      {/* Header across the top; below it the main column (what to do now, then the details in tabs) and,
          on wide screens, the right column (numbers, parties, tools). Same page width as the other pages. */}
      {header}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          {notice}
          {topContent}
          {nextStep}
          <div className="xl:hidden">{factsStrip}</div>

          {/* Pinned strip in the page colour, so scrolled content never shows beside the tabs. */}
          <div className="md:sticky md:-top-8 md:z-20 md:-my-3 md:py-3" style={{ backgroundColor: "var(--hv-chip)" }}>
          <div
            ref={tabListRef}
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
            {activeTab === "closeout" && closeOutTab}
            {activeTab === "document" && (documentTabContent ?? documentTab)}
            {activeTab === "clauses" && clausesTab}
            {activeTab === "history" && <LifecycleTimeline contract={data} className="bg-transparent!" />}
          </div>
        </div>

        {rail}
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

      {/* ---------- End early ---------- */}
      {endOpen && onRequestTerminate && (
        <EndEarlyDialog
          agreeing={theyAskedToEnd}
          otherName={otherName}
          theirReason={theirEndRequest?.note}
          paidCount={paidMilestonesCount}
          totalCount={totalMilestones}
          paidAmount={paidTotal}
          dueAmount={dueTotal}
          currency={activeFinance?.currency}
          onClose={() => setEndOpen(false)}
          onSubmit={async (note) => {
            await onRequestTerminate({ note });
            setEndOpen(false);
          }}
        />
      )}

      {/* ---------- Record payment ---------- */}
      {payTarget !== null && activeFinance?.milestones?.[payTarget] && onPayMilestone && (
        <PayDialog
          milestone={activeFinance.milestones[payTarget]}
          index={payTarget}
          currency={activeFinance.currency}
          onClose={() => setPayTarget(null)}
          onSubmit={async (details) => {
            await onPayMilestone(payTarget, details);
            setPayTarget(null);
          }}
        />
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

/** Local date as yyyy-mm-dd (for <input type="date">). */
const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * "Record payment": shown before a payment phase is marked as paid. The phase is paid in full; the
 * contractor says when, how, and (optionally) the bank/UPI reference and a note.
 */
function PayDialog({
  milestone,
  index,
  currency,
  onClose,
  onSubmit,
}: {
  milestone: FinanceMilestone;
  index: number;
  currency?: string;
  onClose: () => void;
  onSubmit: (details: PaymentDetails) => Promise<void>;
}) {
  const today = isoDay();
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const needsRef = method !== null && method !== "cash";
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!method) return setError("Choose how it was paid.");
    if (!paidOn || paidOn > today) return setError("Enter a payment date that isn't in the future.");
    setBusy(true);
    setError("");
    try {
      await onSubmit({ method, paidOn, reference: reference.trim() || undefined, note: note.trim() || undefined });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't record the payment.");
      setBusy(false);
    }
  };

  const field = "mt-1.5 w-full rounded-xl bg-hv-chip px-3.5 py-3 text-[15px] text-hv-ink outline-none transition focus:bg-white focus:outline-2 focus:outline-hv-brand";

  return (
    <Sheet label="Record payment" onClose={busy ? () => {} : onClose}>
      <form onSubmit={submit} className="max-h-[80dvh] overflow-y-auto px-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-medium tracking-[-0.03em] text-hv-ink">Record payment</h2>
            <p className="mt-0.5 break-words text-sm text-hv-sub">
              {milestone.title || `Installment ${index + 1}`}
              {formatDate(milestone.dueDate) ? ` · due ${formatDate(milestone.dueDate)}` : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className={`grid size-9 shrink-0 place-items-center rounded-full text-hv-sub hover:bg-hv-chip ${focusRing}`}>
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 rounded-2xl bg-hv-brand-soft px-4 py-3">
          <p className="text-sm text-hv-sub">Amount received</p>
          <p className="mt-0.5 text-2xl font-normal tracking-[-0.04em] tabular-nums text-hv-ink">
            <Money amount={milestone.amount} currency={currency} digits={Number.isInteger(milestone.amount) ? 0 : 2} />
          </p>
          <p className="mt-0.5 text-xs text-hv-sub">This phase is recorded as paid in full.</p>
        </div>

        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-hv-ink">How was it paid?</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PAYMENT_METHODS.map((m) => {
              const on = method === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setMethod(m.key);
                    setError("");
                  }}
                  className={`h-11 rounded-xl px-3 text-sm font-medium transition-colors ${focusRing} ${
                    on ? "bg-hv-ink text-white" : "bg-hv-chip text-hv-ink hover:bg-hv-line"
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium text-hv-ink">Paid on</span>
            <input type="date" required max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={field} />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-hv-ink">
              Reference <span className="font-normal text-hv-muted">(optional)</span>
            </span>
            <input
              type="text"
              maxLength={100}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={method === "upi" ? "UPI transaction ID" : method === "bank_transfer" ? "UTR / reference no." : method === "card" ? "Card transaction ID" : "Receipt or reference no."}
              className={field}
            />
          </label>
        </div>
        {needsRef && !reference.trim() && <p className="mt-1.5 text-xs text-hv-muted">Adding the reference makes the payment easy to trace later.</p>}

        <label className="mt-4 block">
          <span className="text-sm font-medium text-hv-ink">
            Note <span className="font-normal text-hv-muted">(optional)</span>
          </span>
          <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything worth remembering about this payment" className={`${field} resize-none`} />
        </label>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-hv-red-soft px-3.5 py-2.5 text-sm text-hv-red">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className={btnLine}>
            Cancel
          </button>
          <button type="submit" disabled={busy || !method} className={btnInk}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy ? "Saving" : "Confirm payment"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/**
 * "End early": asking to end an active contract (with a reason the other side sees), or agreeing to
 * their request. Says plainly what happens to the payments and that it can't be undone.
 */
function EndEarlyDialog({
  agreeing,
  otherName,
  theirReason,
  paidCount,
  totalCount,
  paidAmount,
  dueAmount,
  currency,
  onClose,
  onSubmit,
}: {
  agreeing: boolean;
  otherName: string;
  theirReason?: string;
  paidCount: number;
  totalCount: number;
  paidAmount: number;
  dueAmount: number;
  currency?: string;
  onClose: () => void;
  onSubmit: (note?: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dueCount = totalCount - paidCount;
  const money = (n: number) => <Money amount={n} currency={currency} digits={Number.isInteger(n) ? 0 : 2} />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreeing && reason.trim().length < 5) return setError(`Tell ${otherName} why, in a few words.`);
    setBusy(true);
    setError("");
    try {
      await onSubmit(reason.trim() || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  };

  const points: React.ReactNode[] = [
    agreeing ? "The contract is terminated as soon as you agree." : `${otherName} is asked to agree. Until they do, nothing changes and you can take it back.`,
    totalCount > 0 ? (
      <>
        {paidCount} of {totalCount} payments ({money(paidAmount)}) stay on record.
        {dueCount > 0 && <> The {dueCount === 1 ? "unpaid one" : `${dueCount} unpaid ones`} ({money(dueAmount)}) will no longer be due, so settle anything owed for work already done first.</>}
      </>
    ) : (
      "There's no payment schedule to settle."
    ),
    "Once both of you agree it can't be undone. The contract stays as a record and can be renewed later.",
  ];

  return (
    <Sheet label={agreeing ? "Agree to end early" : "Ask to end early"} onClose={busy ? () => {} : onClose}>
      <form onSubmit={submit} className="max-h-[80dvh] overflow-y-auto px-2">
        <div className="flex items-start justify-between gap-3">
          <span className="grid size-12 place-items-center rounded-full bg-hv-red-soft text-hv-red">
            <ShieldAlert className="size-5" />
          </span>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className={`grid size-9 shrink-0 place-items-center rounded-full text-hv-sub hover:bg-hv-chip ${focusRing}`}>
            <X className="size-4" />
          </button>
        </div>
        <h2 className="mt-4 text-xl font-medium tracking-[-0.03em] text-hv-ink">{agreeing ? "End this contract now?" : "Ask to end this contract early?"}</h2>

        {agreeing && (
          <div className="mt-3 rounded-2xl bg-hv-chip px-4 py-3 text-sm">
            <p className="text-hv-sub">{otherName}&apos;s reason</p>
            <p className="mt-0.5 break-words text-hv-ink">{theirReason ? `“${theirReason}”` : "No reason given."}</p>
          </div>
        )}

        <ul className="mt-4 space-y-2.5 text-[15px] leading-relaxed text-hv-body">
          {points.map((p, i) => (
            <li key={i} className="flex gap-2.5">
              <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-hv-line-strong" aria-hidden />
              <span className="min-w-0">{p}</span>
            </li>
          ))}
        </ul>

        <label className="mt-5 block">
          <span className="text-sm font-medium text-hv-ink">
            {agreeing ? "Note" : "Reason"} {agreeing && <span className="font-normal text-hv-muted">(optional)</span>}
          </span>
          <textarea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError("");
            }}
            placeholder={agreeing ? "Anything to add for the record" : `Why you want to stop. ${otherName} sees this.`}
            className="mt-1.5 w-full resize-none rounded-xl bg-hv-chip px-3.5 py-3 text-[15px] text-hv-ink outline-none transition focus:bg-white focus:outline-2 focus:outline-hv-brand"
          />
        </label>

        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-hv-red-soft px-3.5 py-2.5 text-sm text-hv-red">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className={btnLine}>
            {agreeing ? "Not now" : "Cancel"}
          </button>
          <button type="submit" disabled={busy} className={`${btnInk} bg-hv-red! hover:bg-hv-red! hover:opacity-90`}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy ? "Sending" : agreeing ? "End contract" : "Send request"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
