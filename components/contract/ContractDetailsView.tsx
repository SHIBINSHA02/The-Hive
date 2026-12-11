// components/contract/ContractDetailsView.tsx
// Shared contract view (draft, negotiation, in progress, other), laid out like the other dashboard pages:
// page header (stage chip, title, company, actions), then a wide main column with tabs
// (Overview · Payments · Document · Clauses) and a details sidebar. Hive AI opens in a drawer.
"use client";

import { Suspense, useEffect, useState, useRef } from "react";
import { usePathname } from "next/navigation";
import { useUrlChoice } from "@/lib/useUrlState";
import Image from "next/image";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Contract, Financial, FinanceMilestone } from "@/types/contract";
import type { ConversationType } from "@/types/conversation";
import {
  ArrowLeft,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  CreditCard,
  FileText,
  ListChecks,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import { Money } from "@/components/preferences/PreferencesProvider";
import { getStage, formatDate, initials } from "@/components/dashboard/contractStatus";
import { PageShell, btnLine, chip, fillMin, focusRing, pageTitle, tile } from "./ui";

interface ContractDetailsViewProps {
  contractId: string;
  data: Contract | null;
  finance?: Financial | null;
  userRoles?: { isClient: boolean; isContractor: boolean; isOwner: boolean; isPartyB: boolean } | null;
  loading?: boolean;
  error?: string;
  headerActions?: React.ReactNode;
  logoOverlay?: React.ReactNode;
  isEditing?: boolean;
  editContent?: string;
  setEditContent?: (content: string) => void;
  onPayMilestone?: (index: number) => Promise<void>;
  isPaying?: number | null;
  onFinanceChange?: (finance: Financial) => void;
  tempFinance?: Financial | null;
  onRequestTerminate?: () => Promise<void>;
  /** Where "Back" goes; defaults to the contracts list. */
  backHref?: string;
  backLabel?: string;
  /** Rendered at the top of the main column, above the tabs (e.g. the negotiation panel). */
  topContent?: React.ReactNode;
}

type TabKey = "overview" | "payments" | "document" | "clauses";

const label = "text-sm text-hv-sub";
const heading = "text-lg font-medium tracking-[-0.02em] text-hv-ink";
const inputCls =
  "w-full rounded-xl bg-hv-chip px-3 py-2.5 text-sm font-medium text-hv-ink outline-none transition focus:bg-white focus:outline-2 focus:outline-hv-brand";

const ROLE_LABELS: Record<string, string> = { owner: "Owner", partyB: "Party B", client: "Client", contractor: "Contractor" };
const currencySymbol = (c?: string) => (c === "INR" ? "₹" : c === "GBP" ? "£" : c === "EUR" ? "€" : "$");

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
  headerActions,
  logoOverlay,
  isEditing = false,
  editContent = "",
  setEditContent,
  onPayMilestone,
  isPaying = null,
  onFinanceChange,
  tempFinance,
  onRequestTerminate,
  backHref = "/dashboard/mycontracts",
  backLabel = "Back to contracts",
  topContent,
}: ContractDetailsViewProps) {
  const pathname = usePathname();
  // Sub-pages (document, conversation, risk check) hang off the contract's page, not the editor at .../negotiate.
  const basePath = pathname.replace(/\/negotiate$/, "");
  const [conversationPreview, setConversationPreview] = useState<ConversationType | null>(null);
  // The open tab lives in the URL (?tab=payments), so it survives reloads, works with Back and can be shared.
  // The default tab (Overview; Document while editing) keeps a clean URL.
  const [activeTab, setActiveTab] = useUrlChoice<TabKey>(
    "tab",
    isEditing ? "document" : "overview",
    isEditing ? ["overview", "payments", "document", "clauses"] : ["overview", "payments", "clauses"],
  );
  const [logoFailed, setLogoFailed] = useState(false);

  // --- AI CHAT STATES ---
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "bot"; text: string }[]>([
    {
      role: "bot",
      text: "Hi! I'm your Hive Assistant. I've analyzed this specific contract. Ask me anything about its clauses, financial terms, or deadlines. I will answer only based on this document.",
    },
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isTyping]);

  useEffect(() => {
    if (!isChatOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIsChatOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isChatOpen]);

  useEffect(() => {
    if (!contractId || !data) return;
    fetch(`/api/contracts/${contractId}/conversation`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((conv) => conv && setConversationPreview(conv))
      .catch(() => {});
  }, [contractId, data]);

  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;

    const userMsg = chatInput;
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

  const backLink = (
    <Link
      href={backHref}
      className={`inline-flex items-center gap-2 rounded-full text-sm font-medium text-hv-sub transition-colors hover:text-hv-ink ${focusRing}`}
    >
      <ArrowLeft className="size-4" />
      {backLabel}
    </Link>
  );

  if (loading)
    return (
      <PageShell fill>
        <div className="animate-pulse space-y-8 xl:flex xl:min-h-0 xl:flex-1 xl:flex-col" aria-busy="true" aria-label="Loading contract">
          <div className="space-y-4">
            <div className="h-7 w-32 rounded-full bg-hv-card" />
            <div className="h-12 w-2/3 rounded-xl bg-hv-card" />
            <div className="h-5 w-48 rounded-full bg-hv-card" />
          </div>
          <div className={`grid gap-6 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_22rem] ${fillMin}`}>
            <div className="space-y-6 xl:flex xl:flex-col">
              <div className="h-13 w-96 max-w-full rounded-full bg-hv-card" />
              <div className="h-80 rounded-3xl bg-hv-card xl:h-auto xl:flex-1" />
            </div>
            <div className="h-96 rounded-3xl bg-hv-card xl:h-auto" />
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

  const isOwner = userRoles?.isOwner;
  const isPartyB = userRoles?.isPartyB;
  const hasUserRequestedTermination = isOwner ? data?.ownerRequestedTermination : isPartyB ? data?.partyBRequestedTermination : false;
  const hasOtherPartyRequestedTermination = isOwner ? data?.partyBRequestedTermination : isPartyB ? data?.ownerRequestedTermination : false;

  const handleTerminationClick = () => {
    if (window.confirm("Are you sure you want to terminate this contract? This action cannot be undone.")) {
      onRequestTerminate?.();
    }
  };

  const activeFinance = tempFinance || finance;
  const isStarted = data?.contractStatus === "active" || data?.contractStatus === "completed";
  const totalMilestones = activeFinance?.milestones?.length || 0;
  const paidMilestonesCount = activeFinance?.milestones?.filter((m) => m.isPaid).length || 0;
  const financialProgress = totalMilestones > 0 ? Math.round((paidMilestonesCount / totalMilestones) * 100) : data?.progress || 0;
  const displayedProgress = isStarted ? (activeFinance && totalMilestones > 0 ? financialProgress : data?.progress || 0) : 0;

  const stage = getStage(data.contractStatus);
  const role = data.viewerRole ? ROLE_LABELS[data.viewerRole] : null;
  const clauses = data.clauses ?? [];
  const keypoints = data.keypoints ?? [];
  const start = formatDate(data.startDate);
  const end = formatDate(data.deadline);

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "overview", label: "Overview" },
    { key: "payments", label: "Payments", count: totalMilestones || undefined },
    ...(isEditing ? [{ key: "document" as const, label: "Document" }] : []),
    { key: "clauses", label: "Clauses", count: clauses.length || undefined },
  ];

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
    <header className="space-y-6">
      {backLink}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className={chip}>{stage.key === "other" ? data.contractStatus?.replace(/_/g, " ") || "Contract" : stage.label}</p>
          <h1 className={`mt-4 ${pageTitle}`}>{data.contractTitle}</h1>
          <div className="mt-4 flex items-center gap-3">
            <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-hv-card">
              {data.companyLogoUrl && !logoFailed ? (
                <Image
                  src={data.companyLogoUrl}
                  alt=""
                  fill
                  className="object-cover"
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                <span className="text-sm font-semibold text-hv-sub">{initials(data.companyName)}</span>
              )}
              {logoOverlay}
            </span>
            <p className="min-w-0 truncate text-[15px] text-hv-sub">
              <span className="font-medium text-hv-ink">{data.companyName}</span>
              {role ? ` · You are ${role}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setIsChatOpen(true)} className={btnLine}>
            Ask Hive AI
          </button>
          {headerActions}
        </div>
      </div>
    </header>
  );

  /* -------------------------------- Notices -------------------------------- */
  const notice =
    data.contractStatus === "terminated" ? (
      <div className="flex items-center gap-3 rounded-3xl bg-hv-red-soft px-6 py-4 text-hv-red">
        <ShieldAlert className="size-5 shrink-0" />
        <p className="text-[15px]">This contract has been terminated. No further changes can be made.</p>
      </div>
    ) : data.contractStatus === "active" && onRequestTerminate ? (
      <div className="flex flex-col gap-4 rounded-3xl bg-hv-card px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[15px] text-hv-body">
          {hasUserRequestedTermination
            ? "You asked to end this contract. Waiting for the other party to agree."
            : hasOtherPartyRequestedTermination
              ? "The other party wants to end this contract."
              : "Either party can ask to end this contract. It ends when both agree."}
        </p>
        {hasUserRequestedTermination ? (
          <span className="text-sm font-medium text-hv-sub">Pending</span>
        ) : (
          <button
            type="button"
            onClick={handleTerminationClick}
            className={`inline-flex h-10 shrink-0 items-center rounded-full px-5 text-sm font-medium transition-colors ${focusRing} ${
              hasOtherPartyRequestedTermination
                ? "bg-hv-red text-white hover:opacity-90"
                : "text-hv-red shadow-[inset_0_0_0_1px_var(--hv-line-strong)] hover:bg-hv-red-soft"
            }`}
          >
            {hasOtherPartyRequestedTermination ? "Agree to end" : "Request to end"}
          </button>
        )}
      </div>
    ) : null;

  /* -------------------------------- Sidebar -------------------------------- */
  const sidebar = (
    <aside className="flex flex-col gap-6 xl:max-h-full xl:self-start xl:overflow-y-auto">
      <section className={tile}>
        <h2 className={heading}>Details</h2>
        <dl className="mt-4 divide-y divide-hv-line text-[15px]">
          {[
            { k: "Start date", v: start ?? "—" },
            { k: "Deadline", v: end ?? "—" },
            {
              k: "Value",
              v: activeFinance ? <Money amount={activeFinance.totalAmount || 0} currency={activeFinance.currency} digits={0} /> : "—",
            },
            { k: "Created by", v: data.ownerEmail || "—" },
            { k: "Counterparty", v: data.partyB_Email || "Not invited yet" },
          ].map((row) => (
            <div key={row.k} className="flex items-baseline justify-between gap-4 py-3 first:pt-0">
              <dt className="shrink-0 text-hv-sub">{row.k}</dt>
              <dd className="min-w-0 truncate text-right font-medium text-hv-ink" title={typeof row.v === "string" ? row.v : undefined}>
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
      </section>

      <nav className="rounded-3xl bg-hv-card p-2" aria-label="Contract tools">
        {[
          { key: "doc", icon: FileText, title: "Document", href: `${basePath}/document` },
          { key: "conv", icon: MessageSquare, title: conversationPreview ? "Conversation" : "Start a conversation", href: `${basePath}/conversation` },
          { key: "risk", icon: ShieldAlert, title: "Risk check", href: `${basePath}/riskdetect` },
        ].map(({ key, icon: Icon, title, href }) => (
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
    </aside>
  );

  /* ---------------------------------- Tabs --------------------------------- */
  const overviewTab = (
    <section className="p-6">
      <h2 className={heading}>Summary</h2>
      <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-hv-body">{data.summary || "No summary yet."}</p>

      {keypoints.length > 0 && (
        <>
          <h2 className={`${heading} mt-8`}>Key points</h2>
          <ul className="mt-3 grid gap-x-8 gap-y-3 md:grid-cols-2">
            {keypoints.map((k, idx) => {
              const isPaymentPoint = k.toLowerCase().trim().startsWith("payment:");
              return (
                <li key={idx} className="flex gap-3 text-[15px] leading-relaxed text-hv-body">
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
    <section className="p-6">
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
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
            <option value="INR">INR (₹)</option>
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
            className="grid grid-cols-1 items-center gap-2 rounded-2xl bg-hv-chip p-2 sm:grid-cols-[minmax(0,1fr)_10rem_11rem_auto]"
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
              className={`${inputCls} bg-white`}
            />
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
              className={`${inputCls} bg-white`}
            />
            <button
              type="button"
              aria-label="Remove milestone"
              onClick={() => updateMilestones((activeFinance?.milestones || []).filter((_, i) => i !== idx))}
              className={`grid size-10 place-items-center justify-self-end rounded-full text-hv-muted transition-colors hover:bg-white hover:text-hv-red ${focusRing}`}
            >
              <X className="size-4" />
            </button>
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

  const paymentsView = activeFinance ? (
    <div className="space-y-8 p-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { k: "Total", amount: activeFinance.totalAmount, tone: "text-hv-ink" },
          { k: "Paid", amount: activeFinance.paidAmount, tone: "text-hv-green" },
          { k: "Remaining", amount: activeFinance.dueAmount, tone: "text-hv-brand" },
        ].map((s) => (
          <div key={s.k} className="rounded-2xl bg-hv-chip px-5 py-4">
            <p className={label}>{s.k}</p>
            <p className={`mt-1 text-[1.75rem] font-medium tracking-[-0.03em] tabular-nums ${s.tone}`}>
              <Money amount={s.amount || 0} currency={activeFinance.currency} digits={2} />
            </p>
          </div>
        ))}
      </div>

      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={heading}>Payment schedule</h2>
          {totalMilestones > 0 && (
            <span className="text-sm text-hv-sub">
              {paidMilestonesCount} of {totalMilestones} paid
            </span>
          )}
        </div>

        {totalMilestones === 0 ? (
          <div className="mt-4">{emptyState(CreditCard, "No milestones", "This contract has a total amount but no payment schedule.")}</div>
        ) : (
          <ol className="mt-4 divide-y divide-hv-line">
            {activeFinance.milestones!.map((milestone, idx) => (
              <li key={idx} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4 first:pt-0 last:pb-0">
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-medium tabular-nums ${
                    milestone.isPaid ? "bg-hv-green-soft text-hv-green" : "bg-hv-chip text-hv-sub"
                  }`}
                >
                  {milestone.isPaid ? <CheckCircle2 className="size-4" /> : idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[15px] font-medium ${milestone.isPaid ? "text-hv-sub" : "text-hv-ink"}`}>
                    {milestone.title || `Installment ${idx + 1}`}
                  </p>
                  <p className="text-sm text-hv-sub">Due {formatDate(milestone.dueDate) ?? "—"}</p>
                </div>
                <span className={`text-[15px] font-medium tabular-nums ${milestone.isPaid ? "text-hv-sub" : "text-hv-ink"}`}>
                  <Money amount={milestone.amount} currency={activeFinance.currency} digits={2} />
                </span>
                <span className="w-full sm:w-40 sm:text-right">
                  {milestone.isPaid ? (
                    <span className="text-sm font-medium text-hv-green">Paid</span>
                  ) : data.contractStatus === "active" ? (
                    userRoles?.isContractor ? (
                      <button
                        type="button"
                        onClick={() => onPayMilestone?.(idx)}
                        disabled={isPaying === idx}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full bg-hv-brand px-4 text-sm font-medium text-white transition-colors hover:bg-hv-brand-deep disabled:opacity-60 ${focusRing}`}
                      >
                        {isPaying === idx && <Loader2 className="size-3.5 animate-spin" />}
                        {isPaying === idx ? "Saving" : "Mark as paid"}
                      </button>
                    ) : (
                      <span className="text-sm text-hv-sub">Awaiting payment</span>
                    )
                  ) : (
                    <span className="text-sm text-hv-sub">After signing</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  ) : (
    <section className="p-6">{emptyState(CreditCard, "No payment terms yet", "Totals and milestones will appear here once they are set.")}</section>
  );

  // Only the negotiation editor has a Document tab (to edit the text); otherwise the document has its own page.
  const documentTab = (
    <section className="flex flex-col p-6 xl:h-full">
      <h2 className={heading}>Edit document</h2>
      <textarea
        value={editContent}
        onChange={(e) => setEditContent?.(e.target.value)}
        className="mt-5 min-h-[60vh] w-full flex-1 rounded-2xl bg-hv-chip p-5 font-mono text-sm leading-relaxed text-hv-ink outline-none transition focus:bg-white focus:outline-2 focus:outline-hv-brand xl:min-h-80"
        placeholder="Type your contract edits here..."
      />
    </section>
  );

  const clausesTab = (
    <section className="p-6">
      <h2 className={heading}>Clauses</h2>
      {clauses.length === 0 ? (
        <div className="mt-4">{emptyState(ListChecks, "No clauses", "Clauses extracted from the contract will be listed here.")}</div>
      ) : (
        <ol className="mt-4 divide-y divide-hv-line">
          {clauses.map((c, idx) => (
            <li key={idx} className="flex gap-4 py-4 first:pt-0 last:pb-0">
              <span className="w-6 shrink-0 text-[15px] tabular-nums text-hv-muted">{idx + 1}.</span>
              <p className="text-[15px] leading-relaxed text-hv-body">{c}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );

  /* --------------------------------- Render -------------------------------- */
  return (
    <PageShell fill>
      {header}

      <div className={`grid gap-6 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[minmax(0,1fr)] ${fillMin}`}>
        <div className="min-w-0 space-y-6 xl:flex xl:min-h-0 xl:flex-col">
          {notice}
          {topContent}

          <div
            role="tablist"
            aria-label="Contract sections"
            className="flex w-full gap-1 overflow-x-auto rounded-full bg-hv-card p-1.5 [scrollbar-width:none] sm:w-fit"
          >
            {tabs.map((t) => {
              const selected = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  role="tab"
                  type="button"
                  id={`tab-${t.key}`}
                  aria-selected={selected}
                  aria-controls={`panel-${t.key}`}
                  onClick={() => setActiveTab(t.key)}
                  className={`inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[15px] font-medium transition-colors ${focusRing} ${
                    selected ? "bg-hv-ink text-white" : "text-hv-sub hover:bg-hv-chip hover:text-hv-ink"
                  }`}
                >
                  {t.label}
                  {t.count !== undefined && <span className={`tabular-nums ${selected ? "text-white/60" : "text-hv-muted"}`}>{t.count}</span>}
                </button>
              );
            })}
          </div>

          {/* One panel for every tab: same size whichever tab is open; long content scrolls inside it. */}
          <div
            role="tabpanel"
            id={`panel-${activeTab}`}
            aria-labelledby={`tab-${activeTab}`}
            className="rounded-3xl bg-hv-card xl:min-h-0 xl:flex-1 xl:overflow-y-auto"
          >
            {activeTab === "overview" && overviewTab}
            {activeTab === "payments" && (isEditing ? paymentsEditor : paymentsView)}
            {activeTab === "document" && documentTab}
            {activeTab === "clauses" && clausesTab}
          </div>
        </div>

        {sidebar}
      </div>

      {/* Hive AI drawer */}
      {isChatOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-hv-ink/20" onClick={() => setIsChatOpen(false)} aria-hidden="true" />
          <aside
            role="dialog"
            aria-label="Hive AI"
            className="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-hv-card shadow-2xl animate-in slide-in-from-right duration-300 sm:w-104"
          >
            <div className="flex items-center justify-between border-b border-hv-line px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-full bg-hv-brand-soft text-hv-brand">
                  <Bot className="size-4" />
                </span>
                <p className="text-[15px] font-medium text-hv-ink">Hive AI</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setIsChatOpen(false)}
                className={`grid size-9 place-items-center rounded-full text-hv-sub hover:bg-hv-chip hover:text-hv-ink ${focusRing}`}
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {chatMessages.map((m, i) => (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`prose prose-sm max-w-[85%] rounded-2xl px-4 py-2.5 ${
                      m.role === "user" ? "bg-hv-brand text-white prose-invert" : "bg-hv-chip text-hv-body"
                    }`}
                  >
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown>
                  </div>
                </div>
              ))}
              {isTyping && (
                <div className="flex items-center gap-2 text-sm text-hv-muted">
                  <Loader2 className="size-3.5 animate-spin" /> Thinking…
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              className="border-t border-hv-line p-4"
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
            >
              <div className="flex items-center gap-2 rounded-full bg-hv-chip p-1.5 pl-4">
                <input
                  type="text"
                  autoFocus
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask about this contract…"
                  className="flex-1 bg-transparent text-[15px] text-hv-ink outline-none placeholder:text-hv-muted"
                />
                <button
                  type="submit"
                  aria-label="Send"
                  disabled={!chatInput.trim() || isTyping}
                  className={`grid size-9 place-items-center rounded-full bg-hv-brand text-white transition-colors hover:bg-hv-brand-deep disabled:opacity-40 ${focusRing}`}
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
