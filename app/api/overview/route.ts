// app/api/overview/route.ts
// GET: everything the Overview page shows, in one request.
//   attention - what the user has to act on now, most urgent first (short, one-line reasons)
//   upcoming  - deadlines and unpaid milestones in the next 30 days
//   money     - contract value / paid / outstanding, converted to the user's display currency
//               (one combined entry; per original currency only if exchange rates are unavailable)
//   stages    - how many contracts sit in each lifecycle stage
//   recent    - the most recently updated contracts
import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import Financial from "@/db/models/Finance";
import { getUserContracts } from "@/lib/userContracts";
import { getMoneyContext } from "@/lib/preferences";
import { formatCurrencyShort } from "@/lib/currency";
import { STAGES, getStage, getStatusLabel, getContractHref, formatDate } from "@/components/dashboard/contractStatus";

const DAY = 86_400_000;

interface AttentionItem {
  key: string;
  contractId: string;
  title: string;
  company: string;
  reason: string;
  href: string;
  urgency: number; // lower = more urgent
  date: string | null;
}

interface UpcomingItem {
  key: string;
  date: string;
  title: string;
  detail: string;
  href: string;
}

interface Milestone {
  title?: string;
  amount?: number;
  dueDate?: Date;
  isPaid?: boolean;
}

function startOfToday(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function dayDiff(date: Date, today: number): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today) / DAY);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export async function GET() {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const [{ user, contracts }, clerkUser, fx] = await Promise.all([
      getUserContracts(clerkId),
      currentUser(),
      getMoneyContext(clerkId),
    ]);
    const shortDate = (iso: string) => formatDate(iso, fx.prefs.locale)?.replace(/,\s*\d{4}$/, "");
    // Full name for the greeting: Clerk's first + last name, else the name stored in our DB.
    const fullName =
      [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(" ").trim() || user?.name?.trim() || null;

    if (!user) {
      return NextResponse.json({ fullName, attention: [], upcoming: [], money: [], stages: [], recent: [] });
    }

    const ids = contracts.map((c) => c._id);
    const finances = await Financial.find({ contract: { $in: ids } }).lean();
    const financeByContract = new Map(finances.map((f) => [f.contract.toString(), f]));

    const today = startOfToday();
    const attention: AttentionItem[] = [];
    const upcoming: UpcomingItem[] = [];
    const money = new Map<string, { total: number; paid: number; contracts: number }>();
    let converted = false; // true once any total includes an amount converted from another currency

    for (const c of contracts) {
      const href = getContractHref(c._id, c.contractStatus);
      const title = c.contractTitle || "Untitled contract";
      const company = c.companyName || "Unknown company";
      const mine = c.viewerRole === "owner" ? "owner" : "partyB";
      const s = c.state;
      const mySigned = mine === "owner" ? s.ownerSigned : s.partyBSigned;
      const theirSigned = mine === "owner" ? s.partyBSigned : s.ownerSigned;
      const myTermination = mine === "owner" ? s.ownerRequestedTermination : s.partyBRequestedTermination;
      const theirTermination = mine === "owner" ? s.partyBRequestedTermination : s.ownerRequestedTermination;
      const add = (kind: string, reason: string, urgency: number, date: string | null = null) =>
        attention.push({ key: `${c._id}-${kind}`, contractId: c._id, title, company, reason, href, urgency, date });

      // --- Things waiting on the user ---
      if (c.contractStatus === "active" && theirTermination && !myTermination) {
        add("terminate", "Asked to end the contract", 0);
      }
      if (c.contractStatus === "locked" && !mySigned) {
        add("sign", theirSigned ? "They signed, your turn" : "Ready for your signature", 1);
      }
      if (["sent_for_review", "in_negotiation"].includes(c.contractStatus) && s.currentTurn === mine) {
        add("turn", c.contractStatus === "sent_for_review" && mine === "partyB" ? "New, review it" : "Your turn to reply", 2);
      }

      // --- Deadlines on running contracts ---
      const running = c.contractStatus === "active" || ["sent_for_review", "in_negotiation", "locked"].includes(c.contractStatus);
      if (running && s.hasDates.deadline) {
        const days = dayDiff(new Date(c.deadline), today);
        // Missed deadlines only count for 30 days; older ones belong on My contracts, not here.
        if (c.contractStatus === "active" && days < 0 && days >= -30) {
          add("deadline", `Deadline passed ${shortDate(c.deadline)}`, 3, c.deadline);
        } else if (c.contractStatus === "active" && days >= 0 && days <= 7) {
          add("deadline", days === 0 ? "Due today" : `Due in ${plural(days, "day")}`, 2, c.deadline);
        }
        if (days >= 0 && days <= 30) {
          upcoming.push({ key: `${c._id}-deadline`, date: c.deadline, title, detail: `Deadline · ${company}`, href });
        }
      }

      // --- Money ---
      const finance = financeByContract.get(c._id);
      if (!finance) continue;
      const currency = (finance.currency || "INR").toUpperCase();
      // Totals are kept in the display currency when it can be converted, else in the original one.
      const bucket = fx.toDisplay(1, currency) === null ? currency : fx.prefs.currency;
      const inBucket = (n: number) => (bucket === currency ? n : fx.toDisplay(n, currency) ?? 0);

      if (c.contractStatus === "active" || c.contractStatus === "completed") {
        const m = money.get(bucket) ?? { total: 0, paid: 0, contracts: 0 };
        m.total += inBucket(finance.totalAmount || 0);
        m.paid += inBucket(finance.paidAmount || 0);
        m.contracts += 1;
        if (bucket !== currency) converted = true;
        money.set(bucket, m);
      }

      if (c.contractStatus === "active") {
        ((finance.milestones || []) as Milestone[]).forEach((ms, i) => {
          if (ms.isPaid || !ms.dueDate) return;
          const days = dayDiff(ms.dueDate, today);
          const due = new Date(ms.dueDate).toISOString();
          // What is actually owed is in the contract's currency, so show it next to the converted amount.
          const amount = fx.formatWithOriginal(ms.amount || 0, currency);
          if (days < 0) {
            add(`payment-${i}`, `Payment overdue, ${amount}`, 1, due);
          } else if (days <= 30) {
            upcoming.push({
              key: `${c._id}-milestone-${i}`,
              date: due,
              title,
              detail: `${ms.title || "Milestone"} · ${amount}`,
              href,
            });
          }
        });
      }
    }

    attention.sort(
      (a, b) =>
        a.urgency - b.urgency ||
        (a.date ? new Date(a.date).getTime() : Infinity) - (b.date ? new Date(b.date).getTime() : Infinity),
    );
    upcoming.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const stageCounts = new Map<string, number>();
    for (const c of contracts) {
      const key = getStage(c.contractStatus).key;
      stageCounts.set(key, (stageCounts.get(key) ?? 0) + 1);
    }

    const recent = [...contracts]
      .sort((a, b) => new Date(b.state.updatedAt ?? 0).getTime() - new Date(a.state.updatedAt ?? 0).getTime())
      .slice(0, 4)
      .map((c) => ({
        _id: c._id,
        title: c.contractTitle || "Untitled contract",
        company: c.companyName || "Unknown company",
        status: getStatusLabel(c.contractStatus),
        updatedAt: c.state.updatedAt,
        href: getContractHref(c._id, c.contractStatus),
      }));

    return NextResponse.json({
      fullName,
      stages: STAGES.filter((st) => (stageCounts.get(st.key) ?? 0) > 0).map((st) => ({
        key: st.key,
        label: st.label,
        count: stageCounts.get(st.key) ?? 0,
      })),
      recent,
      attention,
      upcoming: upcoming.slice(0, 5),
      // Only set when a total was converted, so the page can say which day's rates it used.
      ratesDate: converted ? (fx.rates?.date ?? null) : null,
      money: [...money.entries()]
        .sort((a, b) => b[1].contracts - a[1].contracts)
        .map(([currency, m]) => ({
          currency,
          contracts: m.contracts,
          total: fx.format(m.total, currency),
          paid: fx.format(m.paid, currency),
          outstanding: fx.format(Math.max(m.total - m.paid, 0), currency),
          outstandingShort: formatCurrencyShort(Math.max(m.total - m.paid, 0), currency, fx.prefs.locale),
          paidPercent: m.total > 0 ? Math.min(100, Math.round((m.paid / m.total) * 100)) : 0,
        })),
    });
  } catch (err: unknown) {
    console.error("Overview API Error:", err);
    return NextResponse.json({ error: "Failed to load overview" }, { status: 500 });
  }
}
