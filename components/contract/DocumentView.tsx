// components/contract/DocumentView.tsx
// A contract's document page (.../[contractname]/document for every stage).
// Three ways to look at it, kept in the URL (?view=):
//   pages   - the contract as A4 pages in a PDF viewer (thumbnails, zoom, download = these pages)
//   text    - one continuous, readable column (best on phones)
//   changes - what changed since an earlier version
// Side panel: version timeline and payments.
"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  AlignLeft,
  ListOrdered,
  ListChecks,
  Check,
  ChevronDown,
  Clock,
  Download,
  FileText,
  GitCompare,
  History,
  Loader2,
  Pencil,
  Send,
  X,
} from "lucide-react";
import { diffText } from "@/lib/contractVersions";
import DocumentEditor from "./DocumentEditor";
import HighlightEditor from "./HighlightEditor";
import { Money } from "@/components/preferences/PreferencesProvider";
import { formatDate, getStage, getStatusLabel } from "@/components/dashboard/contractStatus";
import { getContractTemplate, isValidContractType } from "@/lib/contract-templates/registry";
import type { Contract, Financial } from "@/types/contract";
import { useUrlChoice } from "@/lib/useUrlState";
import { ContractPaper, sentenceCase } from "./ContractPaper";
import { ContractOutline } from "./ContractOutline";
import { ContractPdfViewer, DEFAULT_EXPORT_OPTIONS, type PdfExportOptions } from "./ContractPdfViewer";
import DownloadDialog from "./DownloadDialog";
import { findSection, parseContract } from "./parseContract";
import DiffView from "./DiffView";
import { describeVersion, versionsOf } from "./versionLabels";
import { PageShell, chip, focusRing, tile, useToast, BackLink } from "./ui";

// useSearchParams (Document/Changes in the URL) needs a Suspense boundary in the App Router.
export default function DocumentView() {
  return (
    <Suspense fallback={null}>
      <DocumentPage />
    </Suspense>
  );
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Markdown, for documents that aren't in the template format (e.g. uploaded contracts).
const md: Components = {
  h1: (p) => <h1 className="mb-6 border-b border-hv-line pb-5 text-[1.85rem] font-medium leading-tight tracking-[-0.03em] text-hv-ink" {...p} />,
  h2: (p) => <h2 className="mb-2.5 mt-8 text-[1.08em] font-semibold tracking-[-0.01em] text-hv-ink" {...p} />,
  h3: (p) => <h3 className="mb-2 mt-6 font-semibold text-hv-ink" {...p} />,
  p: (p) => <p className="mb-3" {...p} />,
  ul: (p) => <ul className="mb-3 list-disc space-y-1 pl-6" {...p} />,
  ol: (p) => <ol className="mb-3 list-decimal space-y-1 pl-6" {...p} />,
  strong: (p) => <strong className="font-semibold text-hv-ink" {...p} />,
  hr: () => <hr className="my-8 border-hv-line" />,
  table: (p) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full overflow-hidden rounded-lg text-[0.9em] ring-1 ring-hv-line" {...p} />
    </div>
  ),
  th: (p) => <th className="bg-hv-chip px-3 py-1.5 text-left font-medium text-hv-sub" {...p} />,
  td: (p) => <td className="border-t border-hv-line px-3 py-1.5" {...p} />,
};

function DocumentPage() {
  const { contractname } = useParams();
  const contractId = decodeURIComponent(contractname as string);
  const pathname = usePathname();
  const backHref = pathname.replace(/\/document\/?$/, "");
  const { toast, showToast } = useToast();

  const [contract, setContract] = useState<Contract | null>(null);
  const [finance, setFinance] = useState<Financial | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false); // text-only documents
  const [exporting, setExporting] = useState(false); // laid-out pages
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [exportOptions, setExportOptions] = useState<PdfExportOptions>(DEFAULT_EXPORT_OPTIONS);
  const [contentsOpen, setContentsOpen] = useState(false); // phones/tablets, text view

  useEffect(() => {
    if (!contentsOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setContentsOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [contentsOpen]);
  // Which earlier version "Changes" compares with the current text (index into versions); null = the one before current.
  const [baseIndex, setBaseIndex] = useState<number | null>(null);
    const [view, setView] = useUrlChoice("view", "pages", ["pages", "text", "changes"] as const);

  // `quiet` reloads (after sending changes) keep the page on screen instead of showing the skeleton.
  const load = useCallback(
    async (quiet = false) => {
      try {
        if (!quiet) setLoading(true);
        const res = await fetch(`/api/contracts/${contractId}`, { cache: "no-store" });
        if (!res.ok) throw new Error("We couldn't load this contract.");
        const data = await res.json();
        setContract(data.contract);
        setFinance(data.finance ?? null);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoading(false);
      }
    },
    [contractId]
  );
  useEffect(() => {
    load();
  }, [load]);

  const content = contract?.contractContent ?? "";

  // ---------- editing ----------
  // Drafts are edited in the draft editor (owner only). In negotiation, whoever's turn it is edits right
  // here and sends the result as a proposal, which hands the turn to the other side (PATCH /api/contracts/[id]).
  const status = contract?.contractStatus ?? "";
  const side = contract?.viewerRole === "owner" ? "owner" : "partyB";
  const other = contract?.counterpartyName || "The other party";
  const canEditDraft = status === "draft" && contract?.viewerRole === "owner";
  const negotiating = status === "sent_for_review" || status === "in_negotiation";
  const myTurn = negotiating && (!contract?.currentTurn || contract.currentTurn === side);
  const draftEditHref = `/dashboard/mycontracts/draft/${encodeURIComponent(contractId)}/edit`;

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const [editView, setEditView] = useState<"edit" | "changes">("edit");
  const [sending, setSending] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const dirty = editing && draft !== content;
  const draftStat = useMemo(() => (dirty ? diffText(content, draft) : null), [dirty, content, draft]);

  const startEditing = () => {
    setDraft(content);
    setNote("");
    setEditView("edit");
    setConfirmDiscard(false);
    setEditing(true);
    document.getElementById("doc-main")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const stopEditing = () => {
    setEditing(false);
    setConfirmDiscard(false);
  };

  // Links like .../document?edit=1 open straight into editing when it's your turn.
  const wantsEdit = useSearchParams().get("edit") === "1";
  useEffect(() => {
    if (wantsEdit && myTurn && !editing && contract) startEditing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsEdit, myTurn, contract?.contractId]);

  // .../document?download=1 (the download button on My contracts) opens the download dialog once the
  // contract is here. The flag is then dropped from the URL, so a reload or Back doesn't open it again.
  const wantsDownload = useSearchParams().get("download") === "1";
  const contractLoaded = !!contract;
  useEffect(() => {
    if (!wantsDownload || !contractLoaded) return;
    setDownloadOpen(true);
    const params = new URLSearchParams(window.location.search);
    params.delete("download");
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
  }, [wantsDownload, contractLoaded, pathname]);

  // Warn before leaving with unsent changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const sendProposal = async () => {
    if (!dirty) return;
    setSending(true);
    try {
      const res = await fetch(`/api/contracts/${contractId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contractContent: draft, message: note.trim() || undefined }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn't send your changes.");
      // Keep the AI search index in step with the new text; nothing waits on it.
      fetch(`/api/contracts/${contractId}/reembed`, { method: "POST" }).catch(() => {});
      stopEditing();
      await load(true);
      showToast("success", `Changes sent. It's now ${other}'s turn.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Couldn't send your changes.");
    } finally {
      setSending(false);
    }
  };
  const doc = useMemo(() => parseContract(content), [content]);
  // Template-made contracts have CAPS section headings; anything else is shown as markdown.
  const structured = doc.sections.filter((s) => s.heading).length >= 2;

  // ?section=payment-terms (from the contract's Clauses tab): open the document at that section.
  const router = useRouter();
  const searchParams = useSearchParams();
  const sectionParam = searchParams.get("section");
  const focused = sectionParam && structured ? findSection(doc, sectionParam) : undefined;
  const focusedId = focused?.id ?? null;
  const [textTint, setTextTint] = useState<string | null>(null);
  const textMode = view === "text" || !structured;
  useEffect(() => {
    if (!focusedId || !textMode) return;
    const go = setTimeout(() => {
      document.getElementById(focusedId)?.scrollIntoView({ behavior: "smooth", block: "start" });
      setTextTint(focusedId);
    }, 150);
    const fade = setTimeout(() => setTextTint(null), 3300);
    return () => {
      clearTimeout(go);
      clearTimeout(fade);
    };
  }, [focusedId, textMode]);
  const clearSection = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("section");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleDownload = async (brandLabel = true) => {
    setDownloading(true);
    try {
      const res = await fetch(`/api/contract/generate-pdf?contractId=${encodeURIComponent(contractId)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Couldn't prepare the PDF.");
      const { fullText, title } = await res.json();
      const element = document.createElement("div");
      element.innerHTML = `
        <div style="font-family: 'Times New Roman', serif; padding: 60px; line-height: 1.6; color: black; background: white;">
          <h1 style="text-align: center; text-transform: uppercase; margin-bottom: 40px; font-size: 24px;">${escapeHtml(title)}</h1>
          <div style="white-space: pre-wrap; font-size: 14px;">${escapeHtml(fullText)}</div>
          ${brandLabel ? '<p style="margin-top: 48px; text-align: center; font-size: 10px; color: #8a8a8a;">Created using <b>The Hive</b></p>' : ""}
        </div>`;
      const html2pdf = (await import("html2pdf.js")).default;
      await html2pdf()
        .set({
          margin: 0,
          filename: `${String(title).replace(/\s+/g, "_")}.pdf`,
          image: { type: "jpeg" as const, quality: 0.98 },
          html2canvas: { scale: 2, letterRendering: true },
          jsPDF: { unit: "in", format: "letter", orientation: "portrait" as const },
        })
        .from(element)
        .save();
      showToast("success", "PDF downloaded.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Couldn't make the PDF.");
    } finally {
      setDownloading(false);
    }
  };

  const onExportEnd = useCallback(
    (ok: boolean) => {
      setExporting(false);
      showToast(ok ? "success" : "error", ok ? "PDF downloaded." : "Couldn't make the PDF. Please try again.");
    },
    [showToast]
  );

  const backLink = <BackLink href={backHref} label="Back to contract" />;

  if (loading)
    return (
      <PageShell>
        {backLink}
        <div className="animate-pulse space-y-3" aria-busy="true" aria-label="Loading document">
          <div className="h-16 rounded-[1.75rem] bg-hv-card" />
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="h-[70vh] rounded-[1.75rem] bg-hv-card" />
            <div className="hidden h-72 rounded-[1.75rem] bg-hv-card xl:block" />
          </div>
        </div>
      </PageShell>
    );

  if (error || !contract)
    return (
      <PageShell>
        {backLink}
        <div className={`${tile} flex items-center gap-3 text-hv-red`}>
          <AlertTriangle className="size-5 shrink-0" />
          <p className="text-[15px]">{error || "Contract not found."}</p>
        </div>
      </PageShell>
    );

  // Every version of the text, oldest first; the last one is the current text.
  const versions = versionsOf(contract);
  const latest = versions[versions.length - 1];
  const history = versions.slice(0, -1); // earlier versions, the ones you can compare with
  const hasHistory = history.length > 0;
  const base = hasHistory ? history[baseIndex ?? history.length - 1] : null;
  const baseNumber = base?.revision ?? 1;
  const showChanges = view === "changes" && !!base;
  // Pages need the template layout; other documents (e.g. uploads) are shown as text.
  const mode: "pages" | "text" | "changes" = showChanges ? "changes" : view === "pages" && structured ? "pages" : "text";
  const lastChange = hasHistory ? formatDate(latest.updatedAt) : null;
  const milestones = finance?.milestones ?? [];
  const stage = getStage(contract.contractStatus);
  const refId = contract.contractId ? String(contract.contractId).slice(0, 8).toUpperCase() : undefined;
  const title = contract.contractTitle || doc.title || "Contract";
  const fileName = title.replace(/[^\w\s-]+/g, "").trim().replace(/\s+/g, "_") || "contract";
  const placeholders = isValidContractType(contract.contractType ?? "")
    ? (getContractTemplate(contract.contractType!).contractPlaceholders as Record<string, { label?: string }>)
    : {};
  const fieldLabel = (key: string) =>
    (placeholders[key]?.label ?? key.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())).replace(/\s*\(optional\)\s*$/i, "");

  const compare = (i: number) => {
    setBaseIndex(i);
    setView("changes");
    (document.getElementById("doc-top")?.offsetParent ? document.getElementById("doc-top") : document.getElementById("doc-main"))?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const segBtn = (on: boolean) =>
    `inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-medium transition-colors ${focusRing} ${
      on ? "bg-hv-card text-hv-ink shadow-sm" : "text-hv-sub hover:text-hv-ink"
    }`;
  const views = [
    ...(structured ? [{ key: "pages" as const, label: "Pages", icon: FileText }] : []),
    { key: "text" as const, label: structured ? "Text" : "Document", icon: AlignLeft },
    ...(hasHistory ? [{ key: "changes" as const, label: "Changes", icon: GitCompare }] : []),
  ];

  const busy = exporting || downloading;
  const download = () => setDownloadOpen(true);
  const startDownload = (opts: PdfExportOptions) => {
    setDownloadOpen(false);
    if (structured) {
      setExportOptions(opts);
      setExporting(true);
    } else handleDownload(opts.brandLabel);
  };

  const infoCard = (
    <section className="rounded-[1.75rem] bg-hv-card p-4 sm:p-5">
      <p className="flex items-center gap-1.5 text-sm text-hv-sub">
        <span className={`size-1.5 rounded-full ${stage.dot}`} />
        {getStatusLabel(contract.contractStatus)}
        {(pageCount ?? 0) > 0 && structured && (
          <>
            <span aria-hidden="true">·</span> {pageCount} {pageCount === 1 ? "page" : "pages"}
          </>
        )}
      </p>
      <h1 className="mt-2 break-words text-xl font-medium leading-snug tracking-[-0.02em] text-hv-ink">{title}</h1>
      <p className="mt-1 text-sm text-hv-sub">
        {refId && <>Ref {refId} · </>}
        {hasHistory ? `Changed ${lastChange ?? "—"}` : "Original version"}
      </p>

      {views.length > 1 && (
        <div role="group" aria-label="View" className="mt-4 flex rounded-full bg-hv-chip p-1">
          {views.map((v) => (
            <button key={v.key} type="button" aria-pressed={mode === v.key} onClick={() => setView(v.key)} className={segBtn(mode === v.key)}>
              <v.icon className="size-4" /> {v.label}
            </button>
          ))}
        </div>
      )}

      {(canEditDraft || negotiating) && (
        <>
          {canEditDraft ? (
            <Link href={draftEditHref} className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-hv-brand px-4 text-sm font-medium text-white transition-colors hover:bg-hv-brand-deep ${focusRing}`}>
              <Pencil className="size-4" /> Edit draft
            </Link>
          ) : (
            <button
              type="button"
              onClick={startEditing}
              disabled={!myTurn}
              className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-hv-brand px-4 text-sm font-medium text-white transition-colors hover:bg-hv-brand-deep disabled:cursor-not-allowed disabled:bg-hv-chip disabled:text-hv-muted ${focusRing}`}
            >
              <Pencil className="size-4" /> Edit &amp; propose changes
            </button>
          )}
          {negotiating && !myTurn && (
            <p className="mt-2 flex items-start gap-1.5 text-sm text-hv-sub">
              <Clock className="mt-0.5 size-3.5 shrink-0" />
              {other} is reviewing it. You can edit when they send it back.
            </p>
          )}
        </>
      )}

      <button
        type="button"
        onClick={download}
        disabled={busy || !content}
        className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-hv-ink px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 ${focusRing}`}
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
        {busy ? "Preparing PDF…" : "Download PDF"}
      </button>
    </section>
  );

  // ---------- while editing (negotiation, your turn) ----------
  const segBtnSmall = (on: boolean) =>
    `inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors disabled:opacity-40 ${focusRing} ${
      on ? "bg-hv-card text-hv-ink shadow-sm" : "text-hv-sub hover:text-hv-ink"
    }`;

  const editCard = (
    <section className="rounded-[1.75rem] bg-hv-card p-4 sm:p-5">
      <p className="flex items-center gap-1.5 text-sm font-medium text-hv-brand">
        <Pencil className="size-3.5" /> Proposing changes
      </p>
      <h1 className="mt-2 break-words text-xl font-medium leading-snug tracking-[-0.02em] text-hv-ink">{title}</h1>
      <p className="mt-1 text-sm tabular-nums text-hv-sub">
        {draftStat ? (
          <>
            <span className="text-hv-green">+{draftStat.additions}</span> <span className="text-hv-red">−{draftStat.deletions}</span> lines changed
            from version {latest.revision}
          </>
        ) : (
          "No changes yet. Click any section of the document to edit it."
        )}
      </p>

      <label className="mt-4 block">
        <span className="mb-1.5 block text-sm font-medium text-hv-ink">
          Message to {other} <span className="font-normal text-hv-sub">(optional)</span>
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="e.g. Moved the second payment to February and capped revisions at two rounds."
          className="w-full resize-y rounded-xl bg-hv-chip px-3.5 py-2.5 text-sm text-hv-ink outline-none transition focus:bg-white focus:outline-2 focus:outline-hv-brand"
        />
      </label>

      <button
        type="button"
        onClick={sendProposal}
        disabled={!dirty || sending}
        className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-hv-brand px-4 text-sm font-medium text-white transition-colors hover:bg-hv-brand-deep disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
      >
        {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        {sending ? "Sending…" : `Send to ${other}`}
      </button>

      {confirmDiscard ? (
        <div role="alertdialog" aria-label="Discard your changes?" className="mt-2 flex items-center gap-2 rounded-full bg-hv-red-soft p-1.5 pl-4 text-sm">
          <span className="flex-1 text-hv-ink">Discard your changes?</span>
          <button type="button" onClick={stopEditing} className={`h-8 rounded-full bg-hv-red px-3.5 font-medium text-white hover:opacity-90 ${focusRing}`}>
            Discard
          </button>
          <button type="button" onClick={() => setConfirmDiscard(false)} className={`h-8 rounded-full px-3 font-medium text-hv-sub hover:bg-hv-card ${focusRing}`}>
            Keep
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => (dirty ? setConfirmDiscard(true) : stopEditing())}
          disabled={sending}
          className={`mt-2 flex h-11 w-full items-center justify-center rounded-full px-4 text-sm font-medium text-hv-sub transition-colors hover:bg-hv-chip hover:text-hv-ink ${focusRing}`}
        >
          {dirty ? "Discard changes" : "Stop editing"}
        </button>
      )}

      <p className="mt-3 text-xs leading-relaxed text-hv-muted">
        Sending creates version {latest.revision + 1} and gives {other} the turn. Any approvals of the current version are reset.
      </p>
    </section>
  );

  const editPanel = (
    <section className="rounded-[1.75rem] bg-hv-card p-3 sm:p-4" aria-labelledby="edit-title">
      <div className="flex flex-wrap items-center gap-2 px-2 pb-2 pt-2 sm:px-3">
        <h2 id="edit-title" className="mr-auto text-xl font-medium tracking-[-0.03em] text-hv-ink">
          Edit contract
        </h2>
        <div role="tablist" aria-label="Editing view" className="flex gap-1 rounded-full bg-hv-chip p-1">
          <button type="button" role="tab" aria-selected={editView === "edit"} onClick={() => setEditView("edit")} className={segBtnSmall(editView === "edit")}>
            <Pencil className="size-3.5" /> Edit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={editView === "changes"}
            onClick={() => setEditView("changes")}
            disabled={!dirty}
            className={segBtnSmall(editView === "changes")}
          >
            <GitCompare className="size-3.5" /> Review changes
            {draftStat && <span className="tabular-nums text-hv-muted">{draftStat.additions + draftStat.deletions}</span>}
          </button>
        </div>
      </div>
      {editView === "changes" && dirty ? (
        <div className="px-1 pb-1 pt-2">
          <DiffView
            oldText={content}
            newText={draft}
            oldLabel={`version ${latest.revision}`}
            newLabel="your changes"
            emptyMessage="You haven't changed anything yet."
          />
        </div>
      ) : structured ? (
        <DocumentEditor
          value={draft}
          onChange={setDraft}
          fieldLabel={fieldLabel}
          kicker={contract.companyName || undefined}
          logo={contract.companyLogoUrl || undefined}
          fallbackTitle={title}
        />
      ) : (
        <div className="pt-2">
          <HighlightEditor value={draft} onChange={setDraft} base={content} />
        </div>
      )}
    </section>
  );

  return (
    <PageShell>
      {backLink}
      <div id="doc-top" className="scroll-mt-24 xl:hidden">{editing ? editCard : infoCard}</div>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {/* ---------- PAGES / TEXT / CHANGES ---------- */}
        <div id="doc-main" className="min-w-0 scroll-mt-24">
          {focused && mode !== "changes" && !editing && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-full bg-hv-brand-soft py-1.5 pl-4 pr-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate text-hv-ink">
                <span className="text-hv-sub">Showing </span>
                <span className="font-medium">{focused.heading ? sentenceCase(focused.heading.replace(/\s*\(.*\)$/, "")) : focused.label}</span>
              </span>
              <Link
                href={`${backHref}?tab=clauses`}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full bg-hv-card px-3 font-medium text-hv-ink hover:bg-hv-chip ${focusRing}`}
              >
                <ListChecks className="size-4" /> All clauses
              </Link>
              <button
                type="button"
                onClick={clearSection}
                aria-label="Stop highlighting this clause"
                className={`grid size-8 place-items-center rounded-full text-hv-sub hover:bg-hv-card hover:text-hv-ink ${focusRing}`}
              >
                <X className="size-4" />
              </button>
            </div>
          )}
          {/* The page viewer stays mounted (off-screen) in the other views so Download PDF always gives the laid-out pages. */}
          {structured && (
            <div
              aria-hidden={mode !== "pages" || editing || undefined}
              inert={mode !== "pages" || editing}
              className={mode === "pages" && !editing ? "" : "pointer-events-none fixed top-0 h-[40rem] w-[60rem]"}
              style={mode === "pages" && !editing ? undefined : { left: -10000 }}
            >
              <ContractPdfViewer
                doc={doc}
                fieldLabel={fieldLabel}
                title={title}
                kicker={contract.companyName || undefined}
                logo={contract.companyLogoUrl || undefined}
                refId={refId}
                footer={[contract.clientName, contract.contractorName].filter(Boolean).join(" · ") || undefined}
                fileName={fileName}
                exporting={exporting}
                onExportEnd={onExportEnd}
                onPageCount={setPageCount}
                focusSection={mode === "pages" ? focusedId : null}
                exportOptions={exportOptions}
                className="h-[calc(100dvh-11rem)] min-h-[28rem] md:h-[calc(100dvh-8.5rem)]"
              />
            </div>
          )}
          {editing ? (
            editPanel
          ) : showChanges && base ? (
            <section className="overflow-hidden rounded-[1.75rem] bg-hv-card">
              <div className="flex flex-wrap items-center gap-3 border-b border-hv-line px-4 py-3 sm:px-5 sm:py-4">
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] font-medium text-hv-ink">
                    Version {baseNumber} → version {latest.revision} (current)
                  </h2>
                  <p className="text-sm text-hv-sub">
                    Latest: {describeVersion(latest, contract)} · {formatDate(latest.updatedAt) ?? "—"}
                  </p>
                </div>
                {history.length > 1 && (
                  <label className="relative">
                    <span className="sr-only">Compare with</span>
                    <select
                      value={baseIndex ?? history.length - 1}
                      onChange={(e) => setBaseIndex(Number(e.target.value))}
                      className={`h-9 appearance-none rounded-full bg-hv-chip pl-3.5 pr-9 text-sm font-medium text-hv-ink ${focusRing}`}
                    >
                      {history.map((h, i) => (
                        <option key={h.revision} value={i}>
                          Compare with version {h.revision} · {formatDate(h.updatedAt) ?? "—"}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-hv-sub" />
                  </label>
                )}
              </div>
              <div className="p-2 sm:p-4">
                <DiffView
                  oldText={base.content}
                  newText={content}
                  oldLabel={`version ${baseNumber}`}
                  newLabel={`version ${latest.revision}`}
                  emptyMessage={`The current text is the same as version ${baseNumber}.`}
                />
              </div>
            </section>
          ) : mode === "pages" ? null : content ? (
            <div className="relative">
            <div className="mx-auto max-w-[52rem] rounded-[1.75rem] bg-white px-4 py-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_40px_rgba(0,0,0,0.06)] sm:px-14 sm:py-16 lg:px-20">
              {structured ? (
                <ContractPaper
                  doc={doc}
                  highlightSection={textTint}
                  kicker={contract.companyName || undefined}
                  logo={contract.companyLogoUrl || undefined}
                  meta={refId ? `Ref ${refId}` : undefined}
                  fieldLabel={fieldLabel}
                />
              ) : (
                <article className="text-[15px] leading-[1.75] text-hv-body">
                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={md}>
                    {content}
                  </ReactMarkdown>
                </article>
              )}
            </div>
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-[1.75rem] bg-hv-card px-4 py-10 text-center sm:px-6 sm:py-20">
              <FileText className="size-7 text-hv-muted" />
              <p className="mt-3 text-[15px] font-medium text-hv-ink">No document text yet</p>
              <p className="mt-1 max-w-sm text-sm text-hv-sub">The contract body hasn&apos;t been written.</p>
            </div>
          )}
        </div>

        {/* ---------- SIDE PANEL ---------- */}
        <aside className="hv-scroll-thin flex flex-col gap-3 xl:sticky xl:top-3 xl:max-h-[calc(100dvh-1.5rem)] xl:overflow-y-auto xl:pr-1">
          <div className="hidden xl:block">{editing ? editCard : infoCard}</div>

          {mode === "text" && structured && !editing && (
            <section className="hidden rounded-[1.75rem] bg-hv-card p-2 pt-4 xl:block">
              <ContractOutline sections={doc.sections} />
            </section>
          )}

          {/* Versions */}
          <section className="rounded-[1.75rem] bg-hv-card p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <History className="size-4 text-hv-sub" />
              <h2 className="text-[15px] font-medium text-hv-ink">Versions</h2>
              {hasHistory && <span className={`${chip} ml-auto !bg-hv-chip !py-0.5 text-xs`}>{history.length + 1}</span>}
            </div>
            <ol className="mt-4">
              <TimelineItem
                first
                last={!hasHistory}
                title={`Version ${latest.revision} · current`}
                sub={`${describeVersion(latest, contract)}${lastChange ? ` · ${lastChange}` : ""}`}
                active={!showChanges}
                onClick={() => setView(structured ? "pages" : "text")}
              />
              {[...history].reverse().map((h, r) => {
                const i = history.length - 1 - r;
                return (
                  <TimelineItem
                    key={h.revision}
                    last={i === 0}
                    title={`Version ${h.revision}`}
                    sub={`${describeVersion(h, contract)} · ${formatDate(h.updatedAt) ?? "—"}`}
                    active={showChanges && (baseIndex ?? history.length - 1) === i}
                    actionLabel="Compare"
                    onClick={() => compare(i)}
                  />
                );
              })}
            </ol>
            {!hasHistory && <p className="mt-1 text-sm text-hv-sub">Earlier versions appear here once someone edits the text.</p>}
          </section>

          {/* Payments */}
          <section className="rounded-[1.75rem] bg-hv-card p-4 sm:p-5">
            <h2 className="text-[15px] font-medium text-hv-ink">Payments</h2>
            {finance ? (
              <>
                <p className="mt-2 text-2xl font-medium tracking-[-0.03em] tabular-nums text-hv-ink">
                  <Money amount={finance.totalAmount || 0} currency={finance.currency} digits={0} />
                </p>
                <div className="mt-1 flex gap-4 text-sm tabular-nums">
                  <span className="text-hv-green">
                    <Money amount={finance.paidAmount || 0} currency={finance.currency} digits={0} /> paid
                  </span>
                  <span className="text-hv-sub">
                    <Money amount={finance.dueAmount || 0} currency={finance.currency} digits={0} /> left
                  </span>
                </div>
                {milestones.length > 0 && (
                  <ol className="mt-4 divide-y divide-hv-line">
                    {milestones.map((m, idx) => (
                      <li key={idx} className="flex items-center gap-3 py-2.5">
                        <span
                          className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-medium tabular-nums ${
                            m.isPaid ? "bg-hv-green-soft text-hv-green" : "bg-hv-chip text-hv-sub"
                          }`}
                        >
                          {m.isPaid ? <Check className="size-3.5" /> : idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-medium text-hv-ink">{m.title || `Installment ${idx + 1}`}</p>
                          <p className="text-xs text-hv-sub">{m.isPaid ? "Paid" : `Due ${formatDate(m.dueDate) ?? "—"}`}</p>
                        </div>
                        <span className="shrink-0 text-sm font-medium tabular-nums text-hv-ink">
                          <Money amount={m.amount} currency={finance.currency} digits={0} />
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            ) : (
              <p className="mt-2 text-sm text-hv-sub">No payment terms set yet.</p>
            )}
          </section>
        </aside>
      </div>

      {/* ---------- CONTENTS (below xl, text view) ---------- */}
      {mode === "text" && structured && !editing && (
        <>
          <button
            type="button"
            onClick={() => setContentsOpen(true)}
            aria-haspopup="dialog"
            className={`fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-30 inline-flex h-12 items-center gap-2 rounded-full bg-hv-ink pl-4 pr-5 text-sm font-medium text-white shadow-[0_8px_24px_rgba(0,0,0,0.25)] xl:hidden ${focusRing}`}
          >
            <ListOrdered className="size-4" /> Contents
          </button>
          {/* Keeps the last lines of the document clear of the button. */}
          <div className="h-16 xl:hidden" aria-hidden="true" />
          {contentsOpen && (
            <div className="fixed inset-0 z-40 xl:hidden" role="dialog" aria-modal="true" aria-label="Contents">
              <button type="button" aria-label="Close contents" onClick={() => setContentsOpen(false)} className="absolute inset-0 bg-hv-ink/30 motion-safe:animate-[hv-in_0.2s_ease-out]" />
              <div className="absolute inset-x-0 bottom-0 flex max-h-[75dvh] flex-col rounded-t-[1.75rem] bg-hv-card pb-[env(safe-area-inset-bottom)] shadow-2xl motion-safe:animate-[hv-up_0.3s_ease-out] sm:inset-x-auto sm:left-1/2 sm:w-[28rem] sm:-translate-x-1/2">
                <span className="mx-auto mb-1 mt-3 block h-1 w-10 shrink-0 rounded-full bg-hv-line-strong" aria-hidden="true" />
                <div className="min-h-0 overflow-y-auto px-2 pb-4 [&_button]:py-2.5 [&_button]:text-[15px]">
                  <ContractOutline sections={doc.sections} onNavigate={() => setContentsOpen(false)} />
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {downloadOpen && (
        <DownloadDialog
          pageCount={structured ? pageCount : null}
          canSign={structured}
          onClose={() => setDownloadOpen(false)}
          onDownload={startDownload}
        />
      )}

      {toast}
    </PageShell>
  );
}

function TimelineItem({
  title,
  sub,
  active,
  first,
  last,
  actionLabel,
  onClick,
}: {
  title: string;
  sub: string;
  active: boolean;
  first?: boolean;
  last?: boolean;
  actionLabel?: string;
  onClick: () => void;
}) {
  return (
    <li className="relative flex gap-3 pb-1">
      {!last && <span aria-hidden="true" className="absolute left-[0.6875rem] top-6 bottom-0 w-px bg-hv-line" />}
      <span
        className={`relative mt-1.5 grid size-[1.375rem] shrink-0 place-items-center rounded-full ${
          first ? "bg-hv-brand" : active ? "bg-hv-brand-soft ring-2 ring-hv-brand" : "bg-hv-chip ring-1 ring-hv-line-strong"
        }`}
      >
        {first && <span className="size-1.5 rounded-full bg-white" />}
      </span>
      <button
        type="button"
        onClick={onClick}
        className={`group -mr-2 mb-1 flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors ${focusRing} ${
          active ? "bg-hv-brand-soft" : "hover:bg-hv-chip"
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-hv-ink">{title}</span>
          <span className="block break-words text-xs text-hv-sub">{sub}</span>
        </span>
        {actionLabel && !active && (
          <span className="shrink-0 text-xs font-medium text-hv-brand opacity-70 group-hover:opacity-100">{actionLabel}</span>
        )}
      </button>
    </li>
  );
}
