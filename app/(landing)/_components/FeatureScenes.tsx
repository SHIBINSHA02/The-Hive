// app/(landing)/_components/FeatureScenes.tsx
// One small, flat illustration per feature, drawn in HTML with sample data.
// Decorative (the parent marks it aria-hidden). Text follows the type scale:
// .hv-small (16px) for content, .hv-eyebrow (14px) for labels — nothing smaller.
import { Bell, Check, CornerDownRight, FileText } from "lucide-react";
import type { FeatureKey } from "./content";

const card = "rounded-2xl border border-hv-line bg-hv-card p-4";
const label = "hv-eyebrow text-hv-muted";

function Generate() {
  const steps = ["Parties", "Scope", "Payment", "Terms", "Review"];
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        {steps.map((s, i) => (
          <span
            key={s}
            className={`grid h-9 flex-1 place-items-center rounded-lg ${
              i < 2 ? "bg-hv-ink text-white" : i === 2 ? "bg-hv-brand text-white" : "bg-hv-chip text-hv-muted"
            }`}
          >
            {i < 2 ? <Check className="size-4" /> : <span className="hv-eyebrow">{i + 1}</span>}
          </span>
        ))}
      </div>
      <div className={`${card} grid grid-cols-2 gap-4`}>
        {[
          ["Total fee", "$24,000"],
          ["Schedule", "3 milestones"],
          ["Due", "Net 15"],
          ["Late fee", "1.5% / month"],
        ].map(([k, v]) => (
          <div key={k}>
            <p className={label}>{k}</p>
            <p className="hv-small mt-1 font-semibold text-hv-ink">{v}</p>
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-hv-ink p-4 text-white">
        <p className="hv-eyebrow text-hv-sky">Writing clause 7 of 12</p>
        <div className="mt-3 h-2 rounded-full bg-white/15">
          <div className="h-full w-[58%] rounded-full bg-hv-sky" />
        </div>
      </div>
    </div>
  );
}

function Risk() {
  const rows = [
    { c: "§ 9 Liability", t: "Uncapped, one-sided", sev: "High", cls: "bg-hv-red-soft text-hv-red" },
    { c: "§ 6 Termination", t: "No notice period", sev: "Medium", cls: "bg-amber-100 text-amber-700" },
    { c: "§ 11 Jurisdiction", t: "Clear and mutual", sev: "Low", cls: "bg-hv-green-soft text-hv-green" },
  ];
  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between rounded-2xl bg-hv-ink p-4 text-white">
        <div>
          <p className="hv-eyebrow text-white/60">Risk score</p>
          <p className="mt-1 text-4xl font-semibold tracking-[-0.04em]">
            62<span className="text-lg text-white/50"> / 100</span>
          </p>
        </div>
        <div className="flex h-10 items-end gap-1">
          {[30, 55, 40, 80, 62, 45, 70].map((h, i) => (
            <span key={i} className={`w-2 rounded-sm ${i === 3 ? "bg-hv-red" : "bg-hv-sky"}`} style={{ height: `${h}%` }} />
          ))}
        </div>
      </div>
      {rows.map((r) => (
        <div key={r.c} className={`${card} flex items-center justify-between gap-3`}>
          <div>
            <p className="hv-small font-semibold text-hv-ink">{r.c}</p>
            <p className="text-[0.875rem] text-hv-sub">{r.t}</p>
          </div>
          <span className={`hv-eyebrow rounded-full px-3 py-1 ${r.cls}`}>{r.sev}</span>
        </div>
      ))}
    </div>
  );
}

function Chat() {
  return (
    <div className="space-y-3">
      <p className="hv-small ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-hv-ink px-4 py-3 text-white">
        Can they cancel without paying for finished work?
      </p>
      <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-hv-line bg-hv-card px-4 py-3">
        <p className="hv-small text-hv-body">
          No. On termination the client must pay for all milestones delivered up to the notice date.
        </p>
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-hv-brand-soft px-3 py-1 text-[0.875rem] font-medium text-hv-brand">
          <FileText className="size-4" /> § 9.4 Effect of termination
        </p>
      </div>
      <div className="hv-small flex items-center gap-2 rounded-2xl border border-hv-line-strong bg-hv-card px-4 py-3 text-hv-muted">
        Ask anything about this contract…
        <span className="hv-caret ml-auto h-5 w-0.5 bg-hv-ink" />
      </div>
    </div>
  );
}

function Negotiate() {
  return (
    <div className="space-y-3">
      <div className={`${card} space-y-2`}>
        <p className={label}>§ 4.1 Payment</p>
        <p className="hv-small rounded-lg bg-hv-red-soft px-3 py-1.5 text-hv-red line-through decoration-1">
          Payment due within 45 days.
        </p>
        <p className="hv-small rounded-lg bg-hv-green-soft px-3 py-1.5 text-hv-green">Payment due within 15 days.</p>
      </div>
      <div className={`${card} space-y-3`}>
        <div className="flex gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-hv-blue text-[0.875rem] font-semibold text-white">AR</span>
          <p className="hv-small text-hv-body">
            <b className="text-hv-ink">Acme</b> — 15 days is tight. Could we meet at 30?
          </p>
        </div>
        <div className="flex gap-3 pl-4">
          <CornerDownRight className="mt-1 size-4 shrink-0 text-hv-muted" />
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-hv-brand text-[0.875rem] font-semibold text-white">NS</span>
          <p className="hv-small text-hv-body">
            <b className="text-hv-ink">Northwind</b> — 30 works with a 40% deposit.
          </p>
        </div>
      </div>
      <p className={label}>Version 3 · 2 open threads</p>
    </div>
  );
}

function Alerts() {
  const items = [
    { t: "Payment due in 3 days", s: "Milestone 2 · $8,000", tone: "bg-hv-brand" },
    { t: "Awaiting Acme’s signature", s: "Sent 2 days ago", tone: "bg-hv-ink" },
    { t: "Renewal window opens", s: "Retainer ends 30 Jun", tone: "bg-hv-green" },
    { t: "Termination requested", s: "Needs your response", tone: "bg-hv-red" },
  ];
  return (
    <div className="space-y-2.5">
      {items.map((it, i) => (
        <div key={it.t} className={`${card} flex items-center gap-3 ${i === 0 ? "border-hv-ink" : ""}`}>
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl text-white ${it.tone}`}>
            <Bell className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="hv-small break-words font-semibold text-hv-ink">{it.t}</p>
            <p className="text-[0.875rem] text-hv-sub">{it.s}</p>
          </div>
          {i === 0 && <span className="hv-caret ml-auto size-2.5 shrink-0 rounded-full bg-hv-red" />}
        </div>
      ))}
    </div>
  );
}

function Manage() {
  const cols = [
    { n: "Draft", cards: ["NDA", "Lease"], tone: "bg-hv-chip" },
    { n: "Talks", cards: ["Redesign"], tone: "bg-hv-brand-soft" },
    { n: "Active", cards: ["Retainer", "Supply", "Offer"], tone: "bg-hv-green-soft" },
  ];
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {cols.map((c) => (
        <div key={c.n} className={`rounded-2xl p-2.5 ${c.tone}`}>
          <p className="hv-eyebrow flex justify-between px-1 pb-2.5 text-hv-body">
            {c.n} <span>{c.cards.length}</span>
          </p>
          <div className="space-y-2">
            {c.cards.map((name) => (
              <div key={name} className="rounded-xl bg-hv-card p-3">
                <p className="text-[0.875rem] font-semibold leading-tight text-hv-ink">{name}</p>
                <span className="mt-2 block h-1.5 w-2/3 rounded-full bg-hv-chip" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const scenes: Record<FeatureKey, () => React.JSX.Element> = {
  generate: Generate,
  risk: Risk,
  chat: Chat,
  negotiate: Negotiate,
  alerts: Alerts,
  manage: Manage,
};

export function FeatureScene({ id }: { id: FeatureKey }) {
  const Scene = scenes[id];
  return <Scene />;
}
