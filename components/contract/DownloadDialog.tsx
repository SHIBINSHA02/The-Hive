// components/contract/DownloadDialog.tsx
// Asked before a contract PDF is downloaded: where signatures go (initials on every page, a sign-off
// block on the final page) and whether the footer says "Created using The Hive". The choice is
// remembered in this browser for next time.
"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";
import { Download, FileSignature, PenLine, Sparkles, X } from "lucide-react";
import { DEFAULT_EXPORT_OPTIONS, type PdfExportOptions } from "./ContractPdfViewer";
import { btnInk, btnLine, focusRing } from "./ui";

const STORAGE_KEY = "hive_pdf_export_options";

export function loadExportOptions(): PdfExportOptions {
  try {
    return { ...DEFAULT_EXPORT_OPTIONS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
  } catch {
    return DEFAULT_EXPORT_OPTIONS;
  }
}

export default function DownloadDialog({
  pageCount,
  canSign,
  onClose,
  onDownload,
}: {
  pageCount?: number | null;
  /** False for documents shown as plain text (e.g. uploads): only the label option applies. */
  canSign: boolean;
  onClose: () => void;
  onDownload: (options: PdfExportOptions) => void;
}) {
  const [opts, setOpts] = useState<PdfExportOptions>(loadExportOptions);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = canSign ? opts : { ...opts, signEveryPage: false, signFinalPage: false };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(opts));
    } catch {
      /* private mode: just don't remember */
    }
    onDownload(chosen);
  };

  const rows: { key: keyof PdfExportOptions; icon: typeof PenLine; title: string; body: string; show: boolean }[] = [
    {
      key: "signEveryPage",
      icon: PenLine,
      title: "Sign every page",
      body: "Initials boxes for both parties at the foot of each page, so no page can be swapped.",
      show: canSign,
    },
    {
      key: "signFinalPage",
      icon: FileSignature,
      title: "Sign the final page",
      body: "Signature, name, title and date lines for both parties at the bottom of the last page.",
      show: canSign,
    },
    {
      key: "brandLabel",
      icon: Sparkles,
      title: "“Created using The Hive” label",
      body: "A small line at the bottom of every page.",
      show: true,
    },
  ];

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className={`hive-site ${hiveFontVars} fixed inset-0 z-[80] flex items-end justify-center motion-safe:animate-[hv-in_0.2s_ease-out] sm:items-center sm:p-6`}
      style={{ backgroundColor: "rgba(9, 9, 11, 0.45)" }}
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="download-title"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-[1.75rem] bg-hv-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl motion-safe:animate-[hv-up_0.25s_ease-out] sm:max-w-md sm:rounded-[1.75rem] sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-hv-brand-soft text-hv-brand">
            <Download className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="download-title" className="text-xl font-medium tracking-[-0.03em] text-hv-ink">
              Download PDF
            </h2>
            <p className="mt-1 text-[15px] text-hv-sub">
              {pageCount ? `${pageCount} ${pageCount === 1 ? "page" : "pages"} · ` : ""}Choose what to add for printing and signing.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={`grid size-9 shrink-0 place-items-center rounded-full text-hv-sub hover:bg-hv-chip ${focusRing}`}>
            <X className="size-5" />
          </button>
        </div>

        <div className="mt-5 space-y-2">
          {rows
            .filter((r) => r.show)
            .map((r) => {
              const on = opts[r.key];
              return (
                <label
                  key={r.key}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 ring-1 transition-colors ${
                    on ? "bg-hv-brand-soft/60 ring-hv-brand" : "ring-hv-line hover:bg-hv-chip"
                  }`}
                >
                  <r.icon className={`mt-0.5 size-[1.125rem] shrink-0 ${on ? "text-hv-brand" : "text-hv-sub"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium text-hv-ink">{r.title}</span>
                    <span className="block text-sm text-hv-sub">{r.body}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => setOpts((o) => ({ ...o, [r.key]: e.target.checked }))}
                    className="mt-1 size-4 shrink-0 accent-[var(--hv-brand)]"
                  />
                </label>
              );
            })}
          {!canSign && (
            <p className="px-1 text-sm text-hv-muted">Signature options are available for contracts made from a template.</p>
          )}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className={btnLine}>
            Cancel
          </button>
          <button type="submit" className={btnInk}>
            <Download className="size-4" /> Download
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
