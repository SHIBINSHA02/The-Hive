// components/contract/ui.tsx
// Shared look for the contract pages (view, negotiation editor, risk check), matching the other
// dashboard pages (My contracts, Requests): same page shell, width, header, tiles and pill buttons.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronLeft, X } from "lucide-react";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";

export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-brand";

const btnBase = `inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[0.9375rem] font-medium tracking-[-0.01em] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
/** Primary pill button (brand blue). */
export const btnInk = `${btnBase} bg-hv-brand text-white hover:bg-hv-brand-deep`;
/** Secondary pill button (white with a hairline). */
export const btnLine = `${btnBase} bg-hv-card text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] hover:shadow-[inset_0_0_0_1px_var(--hv-ink)]`;

/** White tile on the grey page. */
export const tile = "rounded-[1.75rem] bg-hv-card p-4 sm:p-6";
/** Small white pill above a page title (same as the count pill on My contracts). */
export const chip = "inline-flex items-center rounded-full bg-hv-card px-3.5 py-[0.3125rem] text-sm font-medium text-hv-body";
/** Page title. */
export const pageTitle = "text-[clamp(2rem,4.4vw,3.5rem)] font-normal leading-[1.05] tracking-[-0.05em] text-hv-ink";

/** Hover overlay on the company logo that lets the owner pick a new image. */
export function LogoUpload({ onFile }: { onFile: (dataUrl: string) => void }) {
  return (
    <label
      title="Change logo"
      className="absolute inset-0 grid cursor-pointer place-items-center bg-hv-ink/50 text-white opacity-0 transition-opacity hover:opacity-100 focus-within:opacity-100"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4" aria-hidden="true">
        <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
        <circle cx="12" cy="13" r="3" />
      </svg>
      <span className="sr-only">Change logo</span>
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onloadend = () => onFile(reader.result as string);
          reader.readAsDataURL(file);
        }}
      />
    </label>
  );
}

/** Full-bleed grey page with the same padding and max width as the other dashboard pages. */
/**
 * With `fill`, on xl screens the page is exactly the height of the window: the last child gets the
 * leftover height (give it `xl:min-h-0 xl:flex-1`) and scrolls inside instead of the whole page.
 */
export function PageShell({ children, fill = false }: { children: React.ReactNode; fill?: boolean }) {
  return (
    <div
      className={`hive-site ${hiveFontVars} -mx-6 -mb-6 min-h-[calc(100%+1.5rem)] px-3 py-4 sm:px-6 sm:py-6 md:-mx-8 md:-mb-8 md:-mt-8 md:min-h-[calc(100%+4rem)] lg:px-10 lg:py-10 ${
        fill ? "xl:flex xl:h-[calc(100%+4rem)] xl:flex-col" : ""
      }`}
      style={{ backgroundColor: "var(--hv-chip)" }}
    >
      <div className={`mx-auto w-full max-w-400 space-y-5 sm:space-y-8 ${fill ? "xl:flex xl:min-h-0 xl:flex-1 xl:flex-col" : ""}`}>{children}</div>
    </div>
  );
}

/** Small pill button used inside cards (Next step, Close out). */
export const pillBtn = (tone: "line" | "ink" | "green" | "red") =>
  `inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-5 text-sm font-medium transition-colors disabled:opacity-50 ${focusRing} ${
    tone === "ink"
      ? "bg-hv-brand text-white hover:bg-hv-brand-deep"
      : tone === "green"
        ? "bg-hv-green text-white hover:opacity-90"
        : tone === "red"
          ? "bg-hv-red text-white hover:opacity-90"
          : "bg-hv-card text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] hover:bg-hv-chip"
  }`;

/**
 * The one "where it stands / what to do now" card under a contract's header. Every contract page uses
 * it (active, closed, in negotiation), so the status always looks and reads the same.
 */
export function NextStepCard({
  tone,
  icon: Icon,
  title,
  body,
  action,
}: {
  tone: "brand" | "green" | "red" | "amber" | "plain";
  icon: React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  body?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const bg = { brand: "bg-hv-brand-soft", green: "bg-hv-green-soft", red: "bg-hv-red-soft", amber: "bg-amber-50", plain: "bg-hv-card" }[tone];
  const fg = { brand: "text-hv-brand", green: "text-hv-green", red: "text-hv-red", amber: "text-amber-600", plain: "text-hv-sub" }[tone];
  return (
    <section
      aria-label="Next step"
      className={`flex flex-col gap-4 rounded-[1.75rem] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5 ${bg}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className={`grid size-9 shrink-0 place-items-center rounded-full bg-white ${fg}`}>
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0 pt-0.5">
          <p className="break-words text-[15px] font-medium text-hv-ink">{title}</p>
          {body && <p className="mt-0.5 break-words text-sm text-hv-body">{body}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">{action}</div>}
    </section>
  );
}

/** Height every main panel gets on xl when the window is short, so panels never get squashed. */
export const fillMin = "xl:min-h-[26rem]";

/**
 * Small message pill at the bottom of the screen (above the phone navigation), instead of alert().
 *   const { toast, showToast } = useToast();  ...  showToast("error", "Couldn't save.");  ...  {toast}
 */
export function useToast() {
  const [t, setT] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(() => setT(null), 4000);
    return () => clearTimeout(id);
  }, [t]);

  const toast = t && (
    <div
      role="status"
      className={`hive-site ${hiveFontVars} fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-[70] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full px-5 py-3 text-[0.9375rem] font-medium text-white shadow-lg motion-safe:animate-[hv-up_0.3s_ease-out_both] md:bottom-6 ${
        t.kind === "success" ? "bg-hv-ink" : "bg-hv-red"
      }`}
    >
      {t.kind === "success" ? <CheckCircle2 className="size-5 shrink-0 text-hv-sky" /> : <AlertTriangle className="size-5 shrink-0" />}
      <span className="min-w-0">{t.message}</span>
      <button type="button" onClick={() => setT(null)} aria-label="Dismiss" className="ml-1 opacity-70 hover:opacity-100">
        <X className="size-4" />
      </button>
    </div>
  );

  return { toast, showToast: (kind: "success" | "error", message: string) => setT({ kind, message }) };
}

/* ------------------------------------------------------------------------------------------------
 * Back link. On phones it moves into the fixed top bar (components/Sidebar.tsx, #mobile-back-slot) as a
 * round arrow next to the logo, so it doesn't take a row of its own; from md up it's "← Back to …" above
 * the page.
 * ---------------------------------------------------------------------------------------------- */
const PHONE = "(max-width: 767px)";
function usePhone() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(PHONE);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(PHONE).matches,
    () => false
  );
}

export function BackLink({ href, label = "Back" }: { href: string; label?: string }) {
  const phone = usePhone();
  const slot = phone ? document.getElementById("mobile-back-slot") : null;
  if (slot) {
    // The top bar sits outside .hive-site, so plain zinc colours (same as its menu button).
    return createPortal(
      <>
        <Link
          href={href}
          aria-label={label}
          className="-ml-1.5 grid h-10 w-8 place-items-center text-zinc-800 transition-colors hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-zinc-950"
        >
          <ChevronLeft className="size-6" strokeWidth={2} />
        </Link>
        <span aria-hidden="true" className="mx-1 h-6 w-px bg-zinc-300" />
      </>,
      slot
    );
  }
  return (
    <Link
      href={href}
      className={`hidden h-10 w-fit items-center gap-2 rounded-md pr-1 text-sm font-medium text-hv-sub transition-colors hover:text-hv-ink md:inline-flex ${focusRing}`}
    >
      <ChevronLeft className="size-5" strokeWidth={2} />
      <span aria-hidden="true" className="h-4 w-px bg-hv-line-strong" />
      {label}
    </Link>
  );
}

/**
 * The right-hand column on wide screens. It scrolls with the page; once its own end is in view it
 * stays there (sticky) while the longer left side keeps scrolling. When it fits on screen it simply
 * stays pinned at the top. No inner scrollbar: the sticky offset is worked out from its height.
 */
export function StickySide({ className, children }: { className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    // Sticky offsets are measured inside the scrolling area (the app's <main>), not the window.
    const scroller = (el?.closest("#app-main") as HTMLElement | null) ?? document.documentElement;
    if (!el) return;
    const GAP = 12; // px between the column and the top / bottom edge
    const update = () => {
      const padTop = parseFloat(getComputedStyle(scroller).paddingTop) || 0;
      const visible = scroller === document.documentElement ? window.innerHeight : scroller.clientHeight;
      // Fits: pin to the top. Too tall: pin so its bottom sits GAP above the bottom edge.
      const top = Math.min(GAP, visible - padTop - el.offsetHeight - GAP);
      el.style.top = `${top}px`;
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    ro.observe(scroller);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <aside ref={ref} className={className}>
      {children}
    </aside>
  );
}
