// app/(landing)/_site/SectionTitle.tsx
// The one section heading: label, h2 (ink, with an optional muted
// continuation) and an optional lead paragraph. Uses the type scale in
// globals.css (.hv-label, .hv-h2, .hv-lead) so every section matches.
interface SectionTitleProps {
  id: string;
  label: string;
  title: string;
  /** Continues the title in the muted colour. */
  rest?: string;
  lead?: string;
  /** Dark sections flip the colours. */
  dark?: boolean;
  className?: string;
}

export default function SectionTitle({ id, label, title, rest, lead, dark = false, className = "" }: SectionTitleProps) {
  return (
    <header className={`hv-reveal max-w-4xl ${className}`}>
      <p className={`hv-label ${dark ? "!text-white/60" : ""}`}>{label}</p>
      <h2 id={id} className={`hv-h2 mt-6 ${dark ? "text-white" : "text-hv-ink"}`}>
        {title}
        {rest && <span className={dark ? "text-white/45" : "text-hv-muted"}> {rest}</span>}
      </h2>
      {lead && <p className={`hv-lead mt-6 max-w-2xl ${dark ? "text-white/70" : "text-hv-sub"}`}>{lead}</p>}
    </header>
  );
}
