// app/(landing)/_components/Steps.tsx
// How it works, as an editorial list: large outlined numerals and hairline
// rows; the numeral fills with the logo blue on hover. Server component;
// sizes come from the type scale.
import { steps } from "./content";
import SectionTitle from "../_site/SectionTitle";

export default function Steps() {
  return (
    <section id="how-it-works" aria-labelledby="steps-title" className="hv-section scroll-mt-18 bg-hv-card">
      <div className="hv-container">
        <SectionTitle id="steps-title" label="How it works" title="From blank page to signed." rest="Three steps." />

        <ol className="mt-10 border-t-2 sm:mt-16 border-hv-ink lg:mt-20">
          {steps.map((s, i) => (
            <li
              key={s.title}
              className="hv-reveal group grid items-baseline gap-x-10 gap-y-3 border-b border-hv-line py-7 sm:py-10 md:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] lg:py-12"
            >
              <span
                aria-hidden="true"
                className="text-[clamp(3.5rem,6vw,5.5rem)] font-bold leading-none tracking-[-0.06em] text-transparent transition-colors duration-300 [-webkit-text-stroke:1.5px_var(--hv-ink)] group-hover:text-hv-brand group-hover:[-webkit-text-stroke-color:var(--hv-brand)]"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="hv-h3 text-hv-ink">{s.title}</h3>
              <p className="hv-body max-w-md text-hv-sub">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
