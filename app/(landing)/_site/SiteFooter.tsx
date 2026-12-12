// app/(landing)/_site/SiteFooter.tsx
// Landing-only footer: contact and link columns over a giant "The Hive"
// wordmark that runs edge to edge. Server component; sizes come from the
// type scale.
const cols = [
  {
    title: "Product",
    links: [
      { name: "Features", href: "#features" },
      { name: "Lifecycle", href: "#lifecycle" },
      { name: "Ask your contract", href: "#ask" },
      { name: "How it works", href: "#how-it-works" },
    ],
  },
  {
    title: "Workspace",
    links: [
      { name: "Dashboard", href: "/dashboard" },
      { name: "My contracts", href: "/dashboard/mycontracts" },
      { name: "Notifications", href: "/dashboard/notifications" },
    ],
  },
];

export default function SiteFooter() {
  return (
    <footer id="contact" className="overflow-hidden pt-16 sm:pt-24 lg:pt-32">
      <div className="hv-container">
        <div className="grid gap-10 sm:gap-14 md:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <p className="hv-label">Contact</p>
            <a
              href="mailto:shibin24666@gmail.com"
              className="hv-h3 mt-6 inline-block break-all text-hv-ink underline decoration-hv-brand decoration-2 underline-offset-8 transition-colors hover:text-hv-brand"
            >
              shibin24666@gmail.com
            </a>
            <p className="hv-body mt-5 max-w-sm text-hv-sub">
              Questions, partnerships or a contract that keeps you up at night — write to us.
            </p>
          </div>
          {cols.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <p className="hv-eyebrow text-hv-muted">{c.title}</p>
              <ul className="mt-6 space-y-3">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <a href={l.href} className="hv-body font-medium text-hv-ink transition-colors hover:text-hv-brand">
                      {l.name}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <p
          aria-hidden="true"
          className="mt-14 select-none sm:mt-24 whitespace-nowrap text-[clamp(4rem,19.5vw,18rem)] font-bold leading-[0.8] tracking-[-0.07em] text-hv-ink"
        >
          The Hive<span className="text-hv-brand">.</span>
        </p>

        <div className="hv-small mt-10 flex flex-col justify-between gap-2 border-t border-hv-line py-8 text-hv-sub sm:flex-row">
          <p>© {new Date().getFullYear()} The Hive. All rights reserved.</p>
          <p>thehive.plannow.in</p>
        </div>
      </div>
    </footer>
  );
}
