// app/(landing)/_components/AskDemo.tsx
// "Ask it": pick a question and watch the answer type out against a sample
// agreement, with the clause it came from. Plays canned answers (clearly
// labelled as a sample); the real thing lives in the dashboard chatbot.
// Sizes come from the type scale; nothing below 14px.
"use client";

import { useEffect, useState } from "react";
import { ArrowUp, FileText } from "lucide-react";
import { chatSamples } from "./content";
import SectionTitle from "../_site/SectionTitle";

export default function AskDemo() {
  const [picked, setPicked] = useState(0);
  const [shown, setShown] = useState(0);
  const sample = chatSamples[picked];
  const done = shown >= sample.a.length;

  // Types the answer out; `shown` is reset by the click handler.
  useEffect(() => {
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setInterval(() => {
      setShown((n) => {
        if (instant || n >= sample.a.length) {
          window.clearInterval(t);
          return sample.a.length;
        }
        return n + 2;
      });
    }, 22);
    return () => window.clearInterval(t);
  }, [sample.a]);

  const pick = (i: number) => {
    if (i === picked) return;
    setShown(0);
    setPicked(i);
  };

  return (
    <section id="ask" aria-labelledby="ask-title" className="hv-section scroll-mt-18">
      <div className="hv-container grid items-center gap-10 sm:gap-16 lg:grid-cols-2 lg:gap-24">
        <div>
          <SectionTitle
            id="ask-title"
            label="Ask it"
            title="Stop skimming."
            rest="Start asking."
            lead="Every contract is indexed clause by clause, so you can ask in plain words and get an answer that points to the exact section."
          />
          <div className="hv-reveal mt-8 flex flex-col gap-3 sm:mt-12">
            {chatSamples.map((s, i) => (
              <button
                key={s.q}
                type="button"
                onClick={() => pick(i)}
                aria-pressed={i === picked}
                className={`hv-body flex cursor-pointer items-center gap-4 rounded-2xl border px-4 py-4 sm:px-6 text-left font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-ink ${
                  i === picked ? "border-hv-ink bg-hv-ink text-white" : "border-hv-line-strong text-hv-ink hover:border-hv-ink"
                }`}
              >
                <span className={`hv-eyebrow ${i === picked ? "text-hv-sky" : "text-hv-muted"}`}>Q{i + 1}</span>
                {s.q}
              </button>
            ))}
          </div>
        </div>

        <div className="hv-reveal overflow-hidden rounded-3xl border border-hv-line-strong bg-hv-card">
          <div className="flex items-center justify-between gap-4 border-b border-hv-line px-4 py-4 sm:px-8 sm:py-5">
            <p className="hv-small flex items-center gap-2.5 font-semibold text-hv-ink">
              <FileText className="size-5" /> Website Redesign Agreement
            </p>
            <span className="hv-eyebrow rounded-full bg-hv-chip px-3 py-1 text-hv-sub">Sample</span>
          </div>

          <div className="flex min-h-[24rem] flex-col gap-5 p-4 sm:p-8" aria-live="polite">
            <p key={`q-${picked}`} className="hv-fade hv-body ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-hv-ink px-5 py-3.5 text-white">
              {sample.q}
            </p>
            <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-hv-line bg-hv-paper px-5 py-4">
              <p className="hv-eyebrow text-hv-brand">The Hive</p>
              <p className="hv-body mt-2 text-hv-body">
                {sample.a.slice(0, shown)}
                {!done && <span aria-hidden="true" className="hv-caret ml-0.5 inline-block h-5 w-0.5 translate-y-1 bg-hv-ink" />}
              </p>
              {done && (
                <p className="hv-fade hv-small mt-4 inline-flex items-center gap-2 rounded-full bg-hv-brand-soft px-3.5 py-1.5 font-medium text-hv-brand">
                  <FileText className="size-4" /> {sample.cite}
                </p>
              )}
            </div>
          </div>

          <div className="mx-4 mb-4 flex items-center gap-3 rounded-2xl border border-hv-line-strong px-5 py-3.5 sm:mx-8 sm:mb-8">
            <span className="hv-small flex-1 text-hv-muted">Ask about payment, liability, termination…</span>
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-hv-brand text-white">
              <ArrowUp className="size-5" />
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
