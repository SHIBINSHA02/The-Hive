"use client";

// components/contract/ContractOutline.tsx
// "Contents" list for a contract laid out by ContractPaper: one entry per section, highlights the one
// being read (the dashboard scrolls <main id="app-main">, not the window) and scrolls to a section on click.

import { useEffect, useState } from "react";
import type { Section } from "./parseContract";
import { focusRing } from "./ui";

export function ContractOutline({
  sections,
  marked,
  className = "",
  onNavigate,
}: {
  sections: Section[];
  /** Sections to flag with a blue dot (e.g. ones with blanks). */
  marked?: (id: string) => boolean;
  className?: string;
  /** Called after a section is picked (e.g. to close a sheet). */
  onNavigate?: () => void;
}) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const root = document.getElementById("app-main");
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { root, rootMargin: "-15% 0px -70% 0px" }
    );
    sections.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [sections]);

  return (
    <nav aria-label="Contents" className={className}>
      <p className="px-3 pb-2 text-xs font-medium uppercase tracking-[0.12em] text-hv-muted">Contents</p>
      <ol className="space-y-0.5">
        {sections.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              aria-current={s.id === active ? "location" : undefined}
              onClick={() => {
                onNavigate?.();
                document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className={`flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm transition-colors ${focusRing} ${
                s.id === active ? "bg-hv-card font-medium text-hv-ink" : "text-hv-sub hover:text-hv-ink"
              }`}
            >
              <span className="min-w-0 flex-1 break-words">{s.label}</span>
              {marked?.(s.id) && <span className="size-1.5 shrink-0 rounded-full bg-hv-blue" />}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
