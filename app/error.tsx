// app/error.tsx
// Shown when a page crashes. Same look as the rest of the app (.hive-site colours and fonts).
"use client";

import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";

const pill =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[0.9375rem] font-medium tracking-[-0.01em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-brand";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className={`hive-site ${hiveFontVars} grid min-h-dvh place-items-center px-4`} style={{ backgroundColor: "var(--hv-chip)" }}>
      <section className="flex w-full max-w-lg flex-col items-center rounded-[1.75rem] bg-hv-card px-4 py-10 text-center sm:px-10 sm:py-14">
        <div className="grid size-14 place-items-center rounded-full bg-hv-red-soft">
          <AlertTriangle className="size-6 text-hv-red" />
        </div>
        <h1 className="mt-5 text-[clamp(1.75rem,4vw,2.25rem)] font-normal leading-[1.1] tracking-[-0.045em] text-hv-ink">
          Something went wrong.
        </h1>
        <p className="mt-2 max-w-sm text-[15px] text-hv-sub">
          This page hit an error. Trying again usually fixes it.
          {error.digest && <span className="mt-2 block font-mono text-xs text-hv-muted">Ref: {error.digest}</span>}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className={`${pill} bg-hv-brand text-white hover:bg-hv-brand-deep`}>
            <RefreshCw className="size-4" /> Try again
          </button>
          <Link
            href="/dashboard"
            className={`${pill} bg-hv-card text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] hover:shadow-[inset_0_0_0_1px_var(--hv-ink)]`}
          >
            Go to dashboard
          </Link>
        </div>
      </section>
    </div>
  );
}
