// app/(landing)/_components/Features.tsx
// "The honeycomb": six features as hexagon cells (a 3 + 3 offset comb). The
// selected cell fills with the logo blue and the panel beside it shows the
// feature with a small drawn scene. It only changes when the visitor picks a
// cell (click, or arrow keys like any tab list). The panel has a fixed size
// so switching never shifts the page. Hex borders are two stacked clip-paths —
// flat, no shadows. Sizes follow the type scale in globals.css.
"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { features } from "./content";
import { FeatureScene } from "./FeatureScenes";
import SectionTitle from "../_site/SectionTitle";

const rows = [features.slice(0, 3), features.slice(3, 6)];

export default function Features() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = features[active];
  const CurrentIcon = current.icon;

  // Standard tab-list keys: arrows move, Home/End jump; focus follows.
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = features.length;
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? (active + 1) % n
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? (active - 1 + n) % n
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? n - 1
              : -1;
    if (next < 0) return;
    e.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };

  return (
    <section id="features" aria-labelledby="features-title" className="hv-section scroll-mt-18 bg-hv-card">
      <div className="hv-container">
        <SectionTitle
          id="features-title"
          label="Features"
          title="Everything a contract needs."
          rest="Nothing it doesn’t."
          lead="From the first draft to the renewal notice, every step of an agreement lives in one workspace."
        />

        <div className="mt-10 grid items-center gap-8 sm:mt-16 sm:gap-14 lg:mt-20 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-20">
          {/* the comb */}
          <div
            role="tablist"
            aria-label="Features"
            onKeyDown={onKey}
            className="mx-auto [--g:0.5rem] [--w:5.75rem] sm:[--w:7.5rem] xl:[--w:9rem]"
          >
            {rows.map((row, r) => (
              <div
                key={r}
                className="flex gap-(--g)"
                style={
                  r === 1
                    ? ({
                        marginTop: "calc(var(--w) * -0.2887 + var(--g))",
                        marginLeft: "calc(var(--w) / 2 + var(--g) / 2)",
                      } as CSSProperties)
                    : undefined
                }
              >
                {row.map((f) => {
                  const i = features.indexOf(f);
                  const on = i === active;
                  const Icon = f.icon;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      role="tab"
                      id={`tab-${f.key}`}
                      aria-selected={on}
                      aria-controls="feature-panel"
                      tabIndex={on ? 0 : -1}
                      ref={(el) => {
                        tabs.current[i] = el;
                      }}
                      onClick={() => setActive(i)}
                      className="group relative h-[calc(var(--w)*1.1547)] w-(--w) cursor-pointer outline-none focus-visible:[&>span:first-child]:bg-hv-ink"
                    >
                      <span
                        className={`hv-hex absolute inset-0 transition-colors duration-300 ${
                          on ? "bg-hv-brand" : "bg-hv-line-strong group-hover:bg-hv-ink"
                        }`}
                      />
                      <span
                        className={`hv-hex absolute inset-[2px] flex flex-col items-center justify-center gap-2 transition-colors duration-300 ${
                          on ? "bg-hv-brand text-white" : "bg-hv-card text-hv-sub group-hover:bg-hv-brand-soft group-hover:text-hv-ink"
                        }`}
                      >
                        <Icon className="size-6 sm:size-7" strokeWidth={1.75} />
                        <span className="text-[0.875rem] font-semibold sm:text-base">{f.short}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* the panel */}
          <div
            id="feature-panel"
            role="tabpanel"
            aria-labelledby={`tab-${current.key}`}
            className="grid overflow-hidden rounded-3xl border border-hv-line-strong bg-hv-card md:min-h-[34rem] md:grid-cols-2"
          >
            <div key={current.key} className="hv-fade flex flex-col justify-between gap-8 p-5 sm:min-h-[22rem] sm:gap-10 sm:p-10">
              <div className="flex items-center justify-between">
                <span className="hv-hex grid size-14 place-items-center bg-hv-brand text-white">
                  <CurrentIcon className="size-6" />
                </span>
                <span className="hv-eyebrow text-hv-muted">
                  {String(active + 1).padStart(2, "0")} / {String(features.length).padStart(2, "0")}
                </span>
              </div>
              <div>
                <h3 className="hv-h3 text-hv-ink">{current.name}</h3>
                <p className="hv-body mt-4 max-w-md text-hv-sub">{current.body}</p>
              </div>
              <div className="flex gap-1.5" aria-hidden="true">
                {features.map((f, i) => (
                  <span
                    key={f.key}
                    className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                      i === active ? "bg-hv-brand" : i < active ? "bg-hv-ink" : "bg-hv-chip"
                    }`}
                  />
                ))}
              </div>
            </div>
            <div
              aria-hidden="true"
              className="flex min-h-[27rem] items-center border-t border-hv-line bg-hv-paper p-4 sm:p-8 md:min-h-0 md:border-l md:border-t-0"
            >
              <div key={current.key} className="hv-fade w-full">
                <FeatureScene id={current.key} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
