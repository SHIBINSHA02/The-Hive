// app/not-found.tsx
// 404 page. Same look as the rest of the app (.hive-site colours and fonts).
import Link from "next/link";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";

const pill =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[0.9375rem] font-medium tracking-[-0.01em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-brand";

export default function NotFound() {
  return (
    <div className={`hive-site ${hiveFontVars} grid min-h-dvh place-items-center px-4`} style={{ backgroundColor: "var(--hv-chip)" }}>
      <section className="flex w-full max-w-lg flex-col items-center rounded-[1.75rem] bg-hv-card px-4 py-10 text-center sm:px-10 sm:py-14">
        <p className="font-mono text-sm text-hv-muted">404</p>
        <h1 className="mt-3 text-[clamp(1.75rem,4vw,2.25rem)] font-normal leading-[1.1] tracking-[-0.045em] text-hv-ink">
          Page not found.
        </h1>
        <p className="mt-2 max-w-sm text-[15px] text-hv-sub">The link may be old, or the page may have moved.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <Link href="/dashboard" className={`${pill} bg-hv-brand text-white hover:bg-hv-brand-deep`}>
            Go to dashboard
          </Link>
          <Link
            href="/"
            className={`${pill} bg-hv-card text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] hover:shadow-[inset_0_0_0_1px_var(--hv-ink)]`}
          >
            Home
          </Link>
        </div>
      </section>
    </div>
  );
}
