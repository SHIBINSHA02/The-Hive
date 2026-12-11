// app/api/deadlines/route.ts
// GET: everything the Deadlines & payments page shows.
//   items     - one entry per unpaid milestone (active contracts) and per contract deadline (running
//               contracts), oldest first. Missed deadlines only count for 30 days; unpaid payments always count.
//   totals    - overdue and due-in-30-days amounts (display currency), and deadlines in the next 30 days
//   contracts - active contracts with paid/total and the next date, for the side panel
// The counterparty's email is included so the page can open a reminder email.
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import Financial from "@/db/models/Finance";
import Contract from "@/db/models/Contract";
import User from "@/db/models/User";
import { getUserContracts } from "@/lib/userContracts";
import { getMoneyContext } from "@/lib/preferences";
import { getContractHref } from "@/components/dashboard/contractStatus";

const DAY = 86_400_000;
const RUNNING = ["active", "sent_for_review", "in_negotiation", "locked"];

interface Milestone {
  title?: string;
  amount?: number;
  dueDate?: Date;
  isPaid?: boolean;
}

export interface DeadlineItem {
  key: string;
  kind: "payment" | "deadline";
  date: string;
  days: number; // whole days from today; negative = late
  label: string; // milestone title, or "Contract ends"
  contractTitle: string;
  company: string;
  href: string;
  amount: string | null;
  value: number; // amount in the display currency, for totals (0 for deadlines)
  email: string | null;
}

function dayDiff(date: Date, today: number): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today) / DAY);
}

export async function GET() {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const [{ user, contracts }, fx] = await Promise.all([getUserContracts(clerkId), getMoneyContext(clerkId)]);
    const empty = { currency: fx.prefs.currency, locale: fx.prefs.locale, items: [], contracts: [], totals: { overdue: null, overdueCount: 0, dueSoon: null, dueSoonCount: 0, deadlinesSoon: 0 } };
    if (!user) return NextResponse.json(empty);

    const relevant = contracts.filter((c) => RUNNING.includes(c.contractStatus));
    const ids = relevant.map((c) => c._id);

    // Finance records, plus the emails needed to remind the other party.
    const [finances, emailDocs] = await Promise.all([
      Financial.find({ contract: { $in: ids } }).lean(),
      Contract.find({ _id: { $in: ids } }).select("ownerId partyB_Email").lean(),
    ]);
    const financeByContract = new Map(finances.map((f) => [f.contract.toString(), f]));
    const ownerIds = [...new Set(emailDocs.map((d) => d.ownerId).filter(Boolean))];
    const owners = await User.find({ clerkId: { $in: ownerIds } }).select("clerkId email").lean();
    const ownerEmail = new Map(owners.map((u) => [u.clerkId, u.email]));
    const otherEmail = new Map(
      emailDocs.map((d) => [
        d._id.toString(),
        (d.ownerId === clerkId ? d.partyB_Email : ownerEmail.get(d.ownerId)) || null,
      ]),
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const t0 = today.getTime();

    const items: DeadlineItem[] = [];
    const side: {
      _id: string;
      title: string;
      company: string;
      href: string;
      paid: string;
      total: string;
      paidPercent: number;
      next: string | null;
    }[] = [];
    let overdue = 0;
    let overdueCount = 0;
    let dueSoon = 0;
    let dueSoonCount = 0;
    let deadlinesSoon = 0;

    for (const c of relevant) {
      const href = getContractHref(c._id, c.contractStatus);
      const contractTitle = c.contractTitle || "Untitled contract";
      const company = c.companyName || "Unknown company";
      const email = otherEmail.get(c._id) ?? null;
      const dates: number[] = [];

      if (c.state.hasDates.deadline) {
        const days = dayDiff(new Date(c.deadline), t0);
        if (days >= -30) {
          items.push({ key: `${c._id}-deadline`, kind: "deadline", date: c.deadline, days, label: "Contract ends", contractTitle, company, href, amount: null, value: 0, email });
          if (days >= 0) dates.push(new Date(c.deadline).getTime());
          if (days >= 0 && days <= 30) deadlinesSoon++;
        }
      }

      const finance = financeByContract.get(c._id);
      if (c.contractStatus !== "active" || !finance) continue;
      const currency = (finance.currency || "INR").toUpperCase();

      ((finance.milestones || []) as Milestone[]).forEach((ms, i) => {
        if (ms.isPaid || !ms.dueDate) return;
        const days = dayDiff(ms.dueDate, t0);
        const value = fx.toDisplay(ms.amount || 0, currency) ?? 0;
        if (days < 0) {
          overdue += value;
          overdueCount++;
        } else if (days <= 30) {
          dueSoon += value;
          dueSoonCount++;
        }
        dates.push(new Date(ms.dueDate).getTime());
        items.push({
          key: `${c._id}-milestone-${i}`,
          kind: "payment",
          date: new Date(ms.dueDate).toISOString(),
          days,
          label: ms.title || `Payment ${i + 1}`,
          contractTitle,
          company,
          href,
          amount: fx.format(ms.amount || 0, currency),
          value,
          email,
        });
      });

      const total = finance.totalAmount || 0;
      const paid = finance.paidAmount || 0;
      side.push({
        _id: c._id,
        title: contractTitle,
        company,
        href,
        paid: fx.format(paid, currency),
        total: fx.format(total, currency),
        paidPercent: total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0,
        next: dates.length ? new Date(Math.min(...dates)).toISOString() : null,
      });
    }

    items.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    side.sort((a, b) => (a.next ? new Date(a.next).getTime() : Infinity) - (b.next ? new Date(b.next).getTime() : Infinity));

    const money = (n: number) => fx.format(n, fx.prefs.currency);
    return NextResponse.json({
      // So the page can format its own totals the same way.
      currency: fx.prefs.currency,
      locale: fx.prefs.locale,
      items,
      contracts: side,
      totals: {
        overdue: money(overdue),
        overdueCount,
        dueSoon: money(dueSoon),
        dueSoonCount,
        deadlinesSoon,
      },
    });
  } catch (err: unknown) {
    console.error("Deadlines API error:", err);
    return NextResponse.json({ error: "Failed to load deadlines and payments" }, { status: 500 });
  }
}
