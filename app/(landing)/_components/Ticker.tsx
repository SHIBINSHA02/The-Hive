// app/(landing)/_components/Ticker.tsx
// One straight black band of the agreements people write, scrolling slowly.
// The first copy is real content; the loop copy is aria-hidden. Server component.
import { tickerWords } from "./content";

function Row({ copy }: { copy: boolean }) {
  return (
    <ul aria-hidden={copy || undefined} className={`flex shrink-0 items-center ${copy ? "hv-marquee-copy" : ""}`}>
      {tickerWords.map((w) => (
        <li key={w} className="flex items-center">
          <span className="px-8 text-[clamp(1.5rem,2.6vw,2.25rem)] font-semibold tracking-[-0.035em] lg:px-10">{w}</span>
          <span aria-hidden="true" className="size-2 rounded-full bg-hv-sky" />
        </li>
      ))}
    </ul>
  );
}

export default function Ticker() {
  return (
    <section aria-label="Agreements you can write" className="hv-marquee bg-hv-ink py-7 text-white lg:py-9">
      <div className="hv-marquee-track">
        <Row copy={false} />
        <Row copy />
      </div>
    </section>
  );
}
