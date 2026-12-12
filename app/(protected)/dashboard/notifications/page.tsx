// app/(protected)/dashboard/notifications/page.tsx
// Notifications as a calm inbox: filter pills + search, then one white tile holding a table
// (notification · type · contract · received · status), 15 rows a page on xl screens and 10 on smaller ones, with Prev 1 2 3 Next.
// A row opens its contract and marks itself read.
// Same soft-tile look as Overview / My contracts / Requests (.hive-site colours, landing fonts).
"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BellOff,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  RefreshCw,
  Search,
  SearchX,
  X,
} from "lucide-react";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";
import { Notification, NotificationType } from "@/types/notification";

type Filter = "all" | "unread" | NotificationType;
type Toast = { kind: "success" | "error"; message: string } | null;

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-brand";
const btnLine = `inline-flex h-12 items-center justify-center gap-2 rounded-full bg-hv-card px-6 text-[0.9375rem] font-medium tracking-[-0.01em] text-hv-ink shadow-[inset_0_0_0_1px_var(--hv-line-strong)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--hv-ink)] disabled:cursor-not-allowed disabled:text-hv-muted disabled:hover:shadow-[inset_0_0_0_1px_var(--hv-line-strong)] ${focusRing}`;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "request", label: "Requests" },
  { key: "alert", label: "Alerts" },
  { key: "payment", label: "Payments" },
  { key: "update", label: "Updates" },
];

const TYPE_ICON: Record<NotificationType, typeof FileText> = {
  request: FileText,
  alert: AlertTriangle,
  payment: CreditCard,
  update: RefreshCw,
};

const TYPE_LABEL: Record<NotificationType, string> = {
  request: "Request",
  alert: "Alert",
  payment: "Payment",
  update: "Update",
};

// Rows per page: 15 on xl screens (≥1280px, Tailwind's xl), 10 everywhere else.
const XL_QUERY = "(min-width: 1280px)";
const subscribeXl = (cb: () => void) => {
  const mq = window.matchMedia(XL_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
function usePageSize() {
  const xl = useSyncExternalStore(
    subscribeXl,
    () => window.matchMedia(XL_QUERY).matches,
    () => false,
  );
  return xl ? 15 : 10;
}

// One grid for the header and every row, so the columns line up (lg and up).
const COLS = "lg:grid lg:grid-cols-[minmax(0,1fr)_8rem_minmax(0,15rem)_9.5rem_7.5rem] lg:items-center lg:gap-6";

/* ------------------------------- Time helpers ------------------------------ */

function startOfDay(d: Date): number {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

/** "Today" / "Yesterday" / "This week" / "Earlier". */
function dayGroup(iso: string): string {
  const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This week";
  return "Earlier";
}

/** "Just now", "5m", "3h", "Yesterday", "Mon", "Apr 6", "Apr 6, 2025". */
function shortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const mins = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const group = dayGroup(iso);
  if (group === "Today") return `${Math.floor(mins / 60)}h`;
  if (group === "Yesterday") return "Yesterday";
  if (group === "This week") return d.toLocaleDateString(undefined, { weekday: "short" });
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

/* ---------------------------------- Page ----------------------------------- */

export default function NotificationsPage() {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = usePageSize();
  const [markingAll, setMarkingAll] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("/api/notifications");
      if (!res.ok) throw new Error("We couldn't load your notifications.");
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  /* -------------------------------- Actions -------------------------------- */
  const markRead = useCallback(async (id: string) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: id, isRead: true }),
        keepalive: true, // still completes when the click navigates away
      });
      if (!res.ok) throw new Error();
    } catch {
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: false } : n)));
      setToast({ kind: "error", message: "Couldn't mark that as read." });
    }
  }, []);

  const markAllRead = async () => {
    setMarkingAll(true);
    const before = items;
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      const res = await fetch("/api/notifications/mark-all-read", { method: "POST" });
      if (!res.ok) throw new Error();
      setToast({ kind: "success", message: "All notifications marked as read." });
    } catch {
      setItems(before);
      setToast({ kind: "error", message: "Couldn't mark everything as read." });
    } finally {
      setMarkingAll(false);
    }
  };

  /* ------------------------------ Derived data ----------------------------- */
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: items.length, unread: 0, request: 0, alert: 0, payment: 0, update: 0 };
    for (const n of items) {
      if (!n.isRead) c.unread++;
      c[n.type]++;
    }
    return c;
  }, [items]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((n) => (filter === "all" ? true : filter === "unread" ? !n.isRead : n.type === filter))
      .filter((n) => !q || [n.title, n.description, n.contractName].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [items, filter, query]);

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pageCount); // stays valid when a filter shrinks the list
  const pageItems = visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const groupTotals = visible.reduce<Record<string, number>>((acc, n) => {
    const label = dayGroup(n.timestamp);
    acc[label] = (acc[label] ?? 0) + 1;
    return acc;
  }, {});
  // The list is newest first, so day groups come out in order: Today, Yesterday, This week, Earlier.
  const pageGroups = pageItems.reduce<{ label: string; items: Notification[] }[]>((acc, n) => {
    const label = dayGroup(n.timestamp);
    const last = acc[acc.length - 1];
    if (last?.label === label) last.items.push(n);
    else acc.push({ label, items: [n] });
    return acc;
  }, []);

  const goTo = (p: number) => {
    setPage(Math.min(Math.max(p, 1), pageCount));
    document.getElementById("app-main")?.scrollTo({ top: 0, behavior: "smooth" });
  };
  const changeFilter = (f: Filter) => {
    setFilter(f);
    setPage(1);
  };
  const changeQuery = (q: string) => {
    setQuery(q);
    setPage(1);
  };

  const filters = FILTERS.filter((f) => f.key === "all" || f.key === "unread" || counts[f.key] > 0 || filter === f.key);

  /* --------------------------------- Render -------------------------------- */
  return (
    <div
      className={`hive-site ${hiveFontVars} -mx-6 -mb-6 min-h-[calc(100%+1.5rem)] px-3 py-4 sm:px-6 sm:py-6 md:-mx-8 md:-mb-8 md:-mt-8 md:min-h-[calc(100%+4rem)] lg:px-10 lg:py-10`}
      style={{ backgroundColor: "var(--hv-chip)" }}
    >
      <div className="mx-auto w-full max-w-[100rem] space-y-5 sm:space-y-8">
        {/* ---------- HEADER ---------- */}
        <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="text-[clamp(2rem,4.4vw,3.5rem)] font-normal leading-[1.05] tracking-[-0.05em] text-hv-ink">
            Notifications{" "}
            <span className="text-hv-muted">
              {loading ? "" : counts.unread > 0 ? `${counts.unread} unread.` : "all caught up."}
            </span>
          </h1>
          <button type="button" onClick={markAllRead} disabled={loading || markingAll || counts.unread === 0} className={`${btnLine} w-full sm:w-auto`}>
            <CheckCheck className="size-4" />
            Mark all as read
          </button>
        </header>

        {/* ---------- FILTERS + SEARCH ---------- */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter notifications"
            className="flex max-w-full gap-1 self-start rounded-full bg-hv-card p-1.5 hv-scroll-x"
          >
            {filters.map((f) => {
              const selected = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => changeFilter(f.key)}
                  aria-pressed={selected}
                  className={`inline-flex h-10 shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full px-4 text-[15px] font-medium transition-colors ${focusRing} ${
                    selected ? "bg-hv-ink text-white" : "text-hv-sub hover:bg-hv-chip hover:text-hv-ink"
                  }`}
                >
                  {f.label}
                  <span className={`tabular-nums ${selected ? "text-white/60" : "text-hv-muted"}`}>
                    {loading ? "–" : counts[f.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80 lg:shrink-0">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-hv-muted" />
            <input
              type="search"
              aria-label="Search notifications"
              placeholder="Search notifications"
              value={query}
              onChange={(e) => changeQuery(e.target.value)}
              className="h-[3.25rem] w-full rounded-full bg-hv-card pl-11 pr-11 text-[15px] text-hv-ink placeholder:text-hv-muted focus:outline-2 focus:outline-offset-0 focus:outline-hv-brand [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => changeQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-hv-muted hover:bg-hv-chip hover:text-hv-ink"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </div>

        {/* ---------- FEED ---------- */}
        {loading ? (
          <Skeleton />
        ) : error ? (
          <Empty
            icon={<AlertTriangle className="size-6 text-hv-red" />}
            tint="bg-hv-red-soft"
            title="Couldn't load notifications."
            body={error}
            action={
              <button type="button" onClick={load} className={btnLine}>
                <RefreshCw className="size-4" /> Try again
              </button>
            }
          />
        ) : items.length === 0 ? (
          <Empty
            icon={<BellOff className="size-6 text-hv-sub" />}
            tint="bg-hv-chip"
            title="No notifications yet."
            body="Requests, payment reminders and contract updates will show up here."
          />
        ) : visible.length === 0 ? (
          query ? (
            <Empty
              icon={<SearchX className="size-6 text-hv-sub" />}
              tint="bg-hv-chip"
              title="Nothing matches."
              body={`No notification matches “${query}”.`}
              action={
                <button type="button" onClick={() => changeQuery("")} className={btnLine}>
                  Clear search
                </button>
              }
            />
          ) : (
            <Empty
              icon={<CheckCircle2 className="size-6 text-hv-green" />}
              tint="bg-hv-green-soft"
              title={filter === "unread" ? "You've read everything." : "Nothing here."}
              body={filter === "unread" ? "New notifications will appear here." : "There are no notifications of this kind."}
              action={
                <button type="button" onClick={() => changeFilter("all")} className={btnLine}>
                  Show all
                </button>
              }
            />
          )
        ) : (
          <section aria-label="Notifications" className="overflow-hidden rounded-[1.75rem] bg-hv-card">
            {/* column headings */}
            <div className={`hidden border-b border-hv-line px-8 py-3.5 text-sm text-hv-muted ${COLS}`}>
              <span>Notification</span>
              <span>Type</span>
              <span>Contract</span>
              <span>Received</span>
              <span>Status</span>
            </div>
            {/* rows grouped by day; each page starts with the heading of its first group */}
            {pageGroups.map((g) => (
              <div key={g.label} role="group" aria-labelledby={`group-${g.label}`}>
                <h2
                  id={`group-${g.label}`}
                  className="flex items-baseline gap-2 border-t border-hv-line bg-hv-paper px-4 py-2.5 text-sm font-medium text-hv-ink first:border-t-0 sm:px-6 lg:px-8"
                >
                  {g.label}
                  <span className="font-normal tabular-nums text-hv-muted">{groupTotals[g.label]}</span>
                </h2>
                <ul>
                  {g.items.map((n) => (
                    <Row key={n.id} n={n} onRead={markRead} />
                  ))}
                </ul>
              </div>
            ))}
            {/* footer: range + pages */}
            <div className="flex flex-col items-center gap-3 border-t border-hv-line px-4 py-4 sm:flex-row sm:justify-between sm:px-6 lg:px-8">
              <p className="text-sm tabular-nums text-hv-sub">
                Showing <span className="text-hv-ink">{(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, visible.length)}</span> of{" "}
                <span className="text-hv-ink">{visible.length}</span>
              </p>
              {pageCount > 1 && <Pagination page={current} count={pageCount} onChange={goTo} />}
            </div>
          </section>
        )}
      </div>

      {/* ---------- TOAST ---------- */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 md:bottom-6 z-[70] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full px-5 py-3 text-[0.9375rem] font-medium text-white motion-safe:animate-[hv-up_0.3s_ease-out_both] ${
            toast.kind === "success" ? "bg-hv-ink" : "bg-hv-red"
          }`}
        >
          {toast.kind === "success" ? <CheckCircle2 className="size-5 shrink-0 text-hv-sky" /> : <AlertTriangle className="size-5 shrink-0" />}
          {toast.message}
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="ml-1 opacity-70 hover:opacity-100">
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/* --------------------------------- Pieces --------------------------------- */

function Row({ n, onRead }: { n: Notification; onRead: (id: string) => void }) {
  const Icon = TYPE_ICON[n.type] ?? FileText;
  const serious = n.type === "alert" && (n.priority === "urgent" || n.priority === "high");
  const iconTint = serious
    ? "bg-hv-red-soft text-hv-red"
    : !n.isRead
      ? "bg-hv-brand-soft text-hv-brand"
      : "bg-hv-chip text-hv-sub";
  const d = new Date(n.timestamp);
  const valid = !Number.isNaN(d.getTime());
  const open = () => !n.isRead && onRead(n.id);

  // The title is the link; after:inset-0 stretches it over the whole row. "Mark as read" sits above it (z-10).
  const titleClass = `block break-words text-[15px] lg:truncate after:absolute after:inset-0 after:content-[''] focus-visible:outline-none ${
    n.isRead ? "text-hv-body" : "font-medium text-hv-ink"
  }`;

  return (
    <li
      className={`group relative flex items-center gap-3 border-t border-hv-line px-4 py-4 transition-colors first:border-t-0 hover:bg-hv-paper has-[a:focus-visible]:bg-hv-paper sm:gap-4 sm:px-6 lg:px-8 ${COLS}`}
    >
      {/* notification */}
      <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
        <span className={`grid size-9 shrink-0 place-items-center rounded-full sm:size-10 ${iconTint}`}>
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          {n.href ? (
            <Link href={n.href} onClick={open} className={titleClass}>
              {n.title}
              {!n.isRead && <span className="sr-only"> (unread)</span>}
            </Link>
          ) : (
            <button type="button" onClick={open} className={`${titleClass} w-full text-left ${n.isRead ? "cursor-default" : ""}`}>
              {n.title}
              {!n.isRead && <span className="sr-only"> (unread)</span>}
            </button>
          )}
          <p className="mt-0.5 break-words text-sm text-hv-sub lg:truncate">{n.description}</p>
          {/* small screens: the other columns collapse into one line */}
          <p className="mt-1 break-words text-sm text-hv-muted lg:hidden">
            {[TYPE_LABEL[n.type], n.contractName, shortTime(n.timestamp)].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>

      {/* type */}
      <span className="hidden text-sm text-hv-sub lg:block">{TYPE_LABEL[n.type] ?? "Update"}</span>

      {/* contract */}
      <span className="hidden truncate text-sm text-hv-ink lg:block">{n.contractName || <span className="text-hv-muted">—</span>}</span>

      {/* received */}
      <span className="hidden text-sm tabular-nums lg:block">
        {valid ? (
          <>
            <span className="block text-hv-ink">{d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
            <span className="block text-hv-muted">{d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span>
          </>
        ) : (
          <span className="text-hv-muted">—</span>
        )}
      </span>

      {/* status */}
      <span className="flex shrink-0 items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2">
          <span aria-hidden className={`size-2 rounded-full ${n.isRead ? "bg-hv-line-strong" : "bg-hv-brand"}`} />
          <span className={`hidden lg:inline ${n.isRead ? "text-hv-muted" : "text-hv-ink"}`}>{n.isRead ? "Read" : "Unread"}</span>
        </span>
        {!n.isRead && (
          <button
            type="button"
            onClick={() => onRead(n.id)}
            aria-label={`Mark “${n.title}” as read`}
            title="Mark as read"
            className={`relative z-10 grid size-8 place-items-center rounded-full text-hv-sub transition hover:bg-hv-chip hover:text-hv-ink lg:opacity-0 lg:focus-visible:opacity-100 lg:group-hover:opacity-100 ${focusRing}`}
          >
            <Check className="size-4" />
          </button>
        )}
      </span>
    </li>
  );
}

/** Prev 1 … 4 5 6 … 12 Next. On phones: ‹ Page 5 of 12 ›, so it always fits on one line. */
function Pagination({ page, count, onChange }: { page: number; count: number; onChange: (p: number) => void }) {
  const pages: (number | "gap")[] = [];
  for (let p = 1; p <= count; p++) {
    if (p === 1 || p === count || Math.abs(p - page) <= 1 || (page <= 3 && p <= 4) || (page >= count - 2 && p >= count - 3)) {
      pages.push(p);
    } else if (pages[pages.length - 1] !== "gap") {
      pages.push("gap");
    }
  }
  const step = `inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[15px] font-medium text-hv-ink transition-colors hover:bg-hv-chip disabled:pointer-events-none disabled:text-hv-muted sm:px-4 ${focusRing}`;

  return (
    <nav aria-label="Pages" className="flex max-w-full items-center gap-0.5 sm:gap-1">
      <button type="button" onClick={() => onChange(page - 1)} disabled={page === 1} className={step} aria-label="Previous page">
        <ChevronLeft className="size-4" />
        <span className="hidden sm:inline">Prev</span>
      </button>
      {pages.map((p, i) =>
        p === "gap" ? (
          <span key={`gap-${i}`} aria-hidden className="hidden w-6 text-center text-hv-muted sm:block">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            aria-label={`Page ${p}`}
            aria-current={p === page ? "page" : undefined}
            className={`hidden size-10 place-items-center rounded-full text-[15px] tabular-nums transition-colors sm:grid ${focusRing} ${p === page ? "bg-hv-ink font-medium text-white" : "text-hv-sub hover:bg-hv-chip hover:text-hv-ink"}`}
          >
            {p}
          </button>
        ),
      )}
      <span className="px-3 text-[15px] tabular-nums text-hv-sub sm:hidden">
        Page <span className="text-hv-ink">{page}</span> of {count}
      </span>
      <button type="button" onClick={() => onChange(page + 1)} disabled={page === count} className={step} aria-label="Next page">
        <span className="hidden sm:inline">Next</span>
        <ChevronRight className="size-4" />
      </button>
    </nav>
  );
}

function Empty({
  icon,
  tint,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  tint: string;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-[1.75rem] bg-hv-card px-4 py-10 text-center sm:px-6 sm:py-16">
      <div className={`grid size-14 place-items-center rounded-full ${tint}`}>{icon}</div>
      <h2 className="mt-5 text-[clamp(1.5rem,2.6vw,2rem)] font-normal tracking-[-0.04em] text-hv-ink">{title}</h2>
      <p className="mt-1 max-w-md text-[15px] text-hv-sub">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-[1.75rem] bg-hv-card" aria-busy="true" aria-label="Loading notifications">
      <div className="hidden h-12 border-b border-hv-line lg:block" />
      {Array.from({ length: 6 }).map((_, j) => (
        <div key={j} className="flex items-center gap-4 border-t border-hv-line px-4 py-4 first:border-t-0 sm:px-6 lg:px-8">
          <div className="size-10 rounded-full bg-hv-chip" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-1/3 rounded-full bg-hv-chip" />
            <div className="h-3 w-2/3 rounded-full bg-hv-chip" />
          </div>
          <div className="hidden h-3 w-16 rounded-full bg-hv-chip lg:block" />
          <div className="hidden h-3 w-40 rounded-full bg-hv-chip lg:block" />
          <div className="h-3 w-20 rounded-full bg-hv-chip" />
        </div>
      ))}
    </div>
  );
}
