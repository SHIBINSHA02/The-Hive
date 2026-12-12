// components/dashboard/ContractCard.tsx
// A contract card in the soft-tile style: a white tile with a large radius on a light grey page,
// no borders or shadows, a medium-weight title, and the details in an inset grey panel. No status pills:
// the section a card sits in already says which stage it is at.
// Lifts a little on hover. Must render inside a .hive-site wrapper (hv-* colours and fonts).
"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { Contract } from "@/types/contract";
import { getContractHref, formatDate, initials, escapeHtml } from "./contractStatus";

interface ContractCardProps {
  contract: Contract;
  variant?: "grid" | "row";
  onDownloadError?: (message: string) => void;
}

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  partyB: "Party B",
  client: "Client",
  contractor: "Contractor",
};

function clampProgress(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

function Avatar({ src, name, size }: { src?: string; name?: string; size: "sm" | "md" }) {
  const [failed, setFailed] = useState(false);
  const box = size === "md" ? "size-11" : "size-10";
  const showImg = src && src.trim() !== "" && !failed;
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-hv-chip ${box}`}>
      {showImg ? (
        <img src={src} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <span className="text-sm font-semibold text-hv-sub">{initials(name)}</span>
      )}
    </span>
  );
}

const ContractCard = ({ contract, variant = "grid", onDownloadError }: ContractCardProps) => {
  const [isDownloading, setIsDownloading] = useState(false);

  const href = getContractHref(contract._id, contract.contractStatus);
  const progress = clampProgress(contract.progress);
  const start = formatDate(contract.startDate);
  const end = formatDate(contract.deadline);
  const description = contract.description || contract.summary || "";
  const role = contract.viewerRole ? ROLE_LABELS[contract.viewerRole] ?? contract.viewerRole : null;
  const title = contract.contractTitle || "Untitled contract";
  // Renewals are separate contracts; tag them so the old and new term are easy to tell apart.
  const renewalTag = contract.isRenewal ? (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-hv-brand-soft px-2 py-0.5 text-xs font-medium text-hv-brand">
      <RefreshCw className="size-3" /> Renewal
    </span>
  ) : null;
  const sameName = (a?: string, b?: string) =>
    (a ?? "").replace(/\(.*?\)/g, "").trim().toLowerCase() === (b ?? "").replace(/\(.*?\)/g, "").trim().toLowerCase();
  const otherParty =
    contract.counterpartyName && !sameName(contract.counterpartyName, contract.companyName) ? contract.counterpartyName : null;
  const company = contract.companyName || "Unknown company";

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const response = await fetch(`/api/contract/generate-pdf?contractId=${encodeURIComponent(contract._id)}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Failed to fetch contract data");

      const docTitle: string = data.title || title;
      const fullText: string = data.fullText || "";

      // Contract text is escaped: it is user-supplied and must not be parsed as HTML.
      const element = document.createElement("div");
      element.innerHTML = `
        <div style="font-family: 'Times New Roman', serif; padding: 50px; line-height: 1.6; color: black; background: white;">
          <h1 style="text-align: center; text-transform: uppercase; margin-bottom: 30px;">${escapeHtml(docTitle)}</h1>
          <div style="white-space: pre-wrap;">${escapeHtml(fullText)}</div>
        </div>
      `;

      const opt = {
        margin: 0.75,
        filename: `${docTitle.replace(/[^\w-]+/g, "_")}.pdf`,
        html2canvas: { scale: 2 },
        jsPDF: { unit: "in", format: "letter", orientation: "portrait" as const },
      };

      const html2pdf = (await import("html2pdf.js")).default;
      await html2pdf().set(opt).from(element).save();
    } catch (error) {
      console.error("Download error:", error);
      onDownloadError?.(`Couldn't download "${title}". Please try again.`);
    } finally {
      setIsDownloading(false);
    }
  };

  const downloadButton = (
    <button
      type="button"
      onClick={handleDownload}
      disabled={isDownloading}
      aria-label={`Download ${title} as PDF`}
      title="Download PDF"
      className="relative z-10 grid size-10 shrink-0 place-items-center rounded-full text-hv-sub transition-colors hover:bg-hv-chip hover:text-hv-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-brand disabled:cursor-wait"
    >
      {isDownloading ? <Loader2 className="size-[18px] animate-spin" /> : <Download className="size-[18px]" />}
    </button>
  );

  const bar = (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-white"
      role="progressbar"
      aria-valuenow={progress}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Contract progress"
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${progress === 100 ? "bg-hv-green" : "bg-hv-brand"}`}
        style={{ width: `${progress}%` }}
      />
    </div>
  );

  // The title link covers the whole tile (after:inset-0); the download button sits above it.
  const stretched =
    "outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-hv-brand";
  const lift =
    "transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0";

  /* ---------------------------- ROW (list view) ---------------------------- */
  if (variant === "row") {
    return (
      <div
        className={`group relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-3xl bg-hv-card p-4 md:grid-cols-[auto_minmax(0,1fr)_12rem_auto] ${lift}`}
      >
        <Avatar src={contract.companyLogoUrl} name={company} size="sm" />
        <div className="min-w-0">
          <Link href={href} className={`block break-words text-lg font-medium md:truncate tracking-[-0.02em] text-hv-ink ${stretched}`}>
            {title}
          </Link>
          <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-hv-sub md:flex-nowrap">
            {renewalTag}
            <span className="min-w-0 break-words md:truncate">
              {company}
              {role ? ` · You are ${role}` : ""}
            </span>
          </p>
        </div>
        <div className="hidden md:block">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-hv-sub">{end ? `Due ${end}` : "No deadline"}</span>
            <span className="font-medium tabular-nums text-hv-ink">{progress}%</span>
          </div>
          <div className="mt-2 rounded-full bg-hv-chip p-0.5">{bar}</div>
        </div>
        {downloadButton}
      </div>
    );
  }

  /* ---------------------------- GRID (card view) --------------------------- */
  return (
    <div className={`group relative flex h-full flex-col gap-5 rounded-[1.75rem] bg-hv-card p-4 sm:p-6 ${lift}`}>
      <div className="flex items-start gap-3">
        <Avatar src={contract.companyLogoUrl} name={company} size="md" />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="break-words text-[15px] font-medium text-hv-ink md:truncate">{company}</p>
          {role && <p className="break-words text-sm text-hv-sub md:truncate">You are {role}</p>}
          {renewalTag && <div className="mt-1.5">{renewalTag}</div>}
        </div>
        {downloadButton}
      </div>

      <div>
        <h3 className="break-words text-2xl md:line-clamp-2 font-medium leading-tight tracking-[-0.03em] text-hv-ink">
          <Link href={href} className={stretched}>
            {title}
          </Link>
        </h3>
        {description && <p className="mt-2 line-clamp-4 text-[15px] md:line-clamp-2 leading-[1.55] text-hv-sub">{description}</p>}
      </div>

      <div className="mt-auto rounded-2xl bg-hv-chip px-4 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 break-words text-[15px] font-medium text-hv-ink">
            {start && end ? `${start} – ${end}` : end ? `Due ${end}` : start ? `From ${start}` : "No dates set"}
          </p>
          <p className="shrink-0 text-[15px] font-medium tabular-nums text-hv-ink">{progress}%</p>
        </div>
        {otherParty && <p className="mt-0.5 break-words text-sm text-hv-sub">With {otherParty}</p>}
        <div className="mt-3">{bar}</div>
      </div>
    </div>
  );
};

export default ContractCard;
