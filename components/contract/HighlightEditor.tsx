// components/contract/HighlightEditor.tsx
// A plain-text editor that marks, as you type, every line that differs from `base`:
//   green bar + tint = new line, blue bar + tint = changed line, red notch = lines removed here.
// How: the textarea has a transparent background and sits on top of a copy of the same text
// (identical font, padding and wrapping) whose lines carry the colours and line numbers. The colour
// layer sets the height and the textarea fills it, so the page scrolls and the two never drift apart.
"use client";

import { useDeferredValue, useMemo } from "react";
import { lineMarks } from "@/lib/contractVersions";

const GUTTER = "3.25rem";
const textStyle: React.CSSProperties = {
  whiteSpace: "pre-wrap",
  overflowWrap: "break-word",
  wordBreak: "normal",
  tabSize: 4,
  fontSize: "14px",
  lineHeight: "1.6rem",
  padding: `0.75rem 1rem 0.75rem calc(${GUTTER} + 0.75rem)`,
  letterSpacing: "normal",
};

export default function HighlightEditor({
  value,
  onChange,
  base,
  readOnly = false,
  label = "Contract text",
}: {
  value: string;
  onChange?: (v: string) => void;
  /** The saved text the marks compare against. */
  base: string;
  readOnly?: boolean;
  label?: string;
}) {
  const deferred = useDeferredValue(value);
  const { marks, removedBefore } = useMemo(() => lineMarks(base, deferred), [base, deferred]);
  const lines = useMemo(() => deferred.replace(/\r\n?/g, "\n").split("\n"), [deferred]);

  return (
    <div className="relative overflow-hidden rounded-2xl bg-white ring-1 ring-hv-line focus-within:ring-2 focus-within:ring-hv-brand">
      {/* Gutter background */}
      <div aria-hidden="true" className="absolute inset-y-0 left-0 border-r border-hv-line bg-[#fafafa]" style={{ width: GUTTER }} />

      {/* Colour layer (same text, invisible) */}
      <div aria-hidden="true" className="pointer-events-none relative font-[inherit] text-transparent" style={textStyle}>
        {lines.map((line, i) => {
          const m = marks[i] ?? "same";
          const removed = removedBefore[i] ?? 0;
          return (
            <div
              key={i}
              className={`relative ${m === "added" ? "bg-[#ecfdf0]" : m === "modified" ? "bg-[#eef4ff]" : ""}`}
              style={{ marginLeft: `calc(-${GUTTER} - 0.75rem)`, paddingLeft: `calc(${GUTTER} + 0.75rem)`, marginRight: "-1rem", paddingRight: "1rem" }}
            >
              <span
                className={`absolute left-0 top-0 select-none pr-2 text-right text-xs tabular-nums ${m === "same" ? "text-hv-muted" : "font-medium text-hv-ink"}`}
                style={{ width: `calc(${GUTTER} - 0.375rem)`, lineHeight: "1.6rem" }}
              >
                {i + 1}
              </span>
              {m !== "same" && (
                <span className={`absolute inset-y-0 w-[3px] ${m === "added" ? "bg-hv-green" : "bg-hv-brand"}`} style={{ left: `calc(${GUTTER} - 3px)` }} />
              )}
              {removed > 0 && <RemovedMark count={removed} />}
              {line || "​"}
            </div>
          );
        })}
        {(removedBefore[lines.length] ?? 0) > 0 && (
          <div className="relative h-0">
            <RemovedMark count={removedBefore[lines.length]} />
          </div>
        )}
      </div>

      {/* The real editor, on top */}
      <textarea
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange?.(e.target.value)}
        // The textarea is as tall as its text; never let it scroll on its own and drift off the colours.
        onScroll={(e) => {
          e.currentTarget.scrollTop = 0;
        }}
        aria-label={label}
        spellCheck
        className="absolute inset-0 block h-full w-full resize-none overflow-hidden bg-transparent font-[inherit] text-hv-ink caret-hv-ink outline-none selection:bg-hv-brand/20"
        style={textStyle}
      />
    </div>
  );
}

/** Red line across the boundary where lines were deleted, with a count in the gutter. */
function RemovedMark({ count }: { count: number }) {
  return (
    <>
      <span className="absolute inset-x-0 -top-px h-0.5 bg-hv-red/70" />
      <span
        className="absolute -top-2 left-1 z-10 rounded-full bg-hv-red px-1.5 text-[10px] font-semibold leading-4 text-white"
        title={`${count} ${count === 1 ? "line" : "lines"} removed here`}
      >
        −{count}
      </span>
    </>
  );
}
