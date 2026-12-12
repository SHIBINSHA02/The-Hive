// app/(landing)/_components/Lifecycle.tsx
// The life of a contract on a black band: five numbered stages joined by a
// rail with a blue marker moving along it. Horizontal from md, vertical on
// phones. Server component; sizes come from the type scale.
import { stages } from "./content";
import SectionTitle from "../_site/SectionTitle";

export default function Lifecycle() {
  return (
    <section id="lifecycle" aria-labelledby="lifecycle-title" className="scroll-mt-18 bg-hv-ink text-white">
      <div className="hv-container hv-section">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
          <SectionTitle id="lifecycle-title" label="Lifecycle" title="Every contract has a life." rest="We stay for all of it." dark />
          <p className="hv-reveal hv-lead text-white/65">
            Most tools stop at the signature. The Hive keeps going — tracking payments, flagging dates and lining up the
            renewal before anyone has to remember.
          </p>
        </div>

        <ol className="hv-reveal relative mt-12 grid gap-8 pl-16 sm:mt-20 sm:gap-12 md:mt-24 md:grid-cols-5 md:gap-6 md:pl-0">
          <span aria-hidden="true" className="absolute bottom-6 left-6 top-6 w-px bg-white/20 md:hidden">
            <span className="hv-bead-y absolute left-1/2 size-3 -translate-x-1/2 rounded-full bg-hv-sky" />
          </span>
          <span aria-hidden="true" className="absolute left-0 right-0 top-6 hidden h-px bg-white/20 md:block">
            <span className="hv-bead absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-hv-sky" />
          </span>

          {stages.map((s, i) => (
            <li key={s.name} className="relative">
              <span
                className={`absolute -left-16 top-0 grid size-12 place-items-center rounded-full font-hvmono text-base font-medium md:relative md:left-0 ${
                  i === 0 ? "bg-hv-brand text-white" : "border border-white/25 bg-hv-ink text-white"
                }`}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="hv-h3 md:mt-8">{s.name}</h3>
              <p className="hv-body mt-2 text-white/60">{s.note}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
