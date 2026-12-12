// app/(protected)/dashboard/notifications/_context/NotificationsContext.tsx
// The Notifications page's data and state: the list, marking as read, the filter and search, and the page
// you're on.
"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { createStrictContext } from "@/contexts/createStrictContext";
import { useToast } from "@/contexts/ToastContext";
import type { Notification, NotificationType } from "@/types/notification";

export type NotificationFilter = "all" | "unread" | NotificationType;

interface NotificationsValue {
  items: Notification[];
  loading: boolean;
  error: string;
  reload(): void;
  markRead(id: string): Promise<void>;
  markAllRead(): Promise<void>;
  markingAll: boolean;

  filter: NotificationFilter;
  /** Changing the filter or the search goes back to the first page. */
  setFilter(filter: NotificationFilter): void;
  query: string;
  setQuery(query: string): void;
  counts: Record<NotificationFilter, number>;
  /** What matches the filter and the search, newest first. */
  visible: Notification[];

  page: number;
  pageCount: number;
  pageSize: number;
  goToPage(page: number): void;
}

const [Provider, useNotifications] = createStrictContext<NotificationsValue>("Notifications");
export { useNotifications };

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

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [markingAll, setMarkingAll] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = usePageSize();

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

  const markRead = async (id: string) => {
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
      showToast("error", "Couldn't mark that as read.");
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    const before = items;
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      const res = await fetch("/api/notifications/mark-all-read", { method: "POST" });
      if (!res.ok) throw new Error();
      showToast("success", "All notifications marked as read.");
    } catch {
      setItems(before);
      showToast("error", "Couldn't mark everything as read.");
    } finally {
      setMarkingAll(false);
    }
  };

  const counts = useMemo(() => {
    const c: Record<NotificationFilter, number> = { all: items.length, unread: 0, request: 0, alert: 0, payment: 0, update: 0 };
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

  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));

  return (
    <Provider
      value={{
        items,
        loading,
        error,
        reload: load,
        markRead,
        markAllRead,
        markingAll,
        filter,
        setFilter: (f) => {
          setFilter(f);
          setPage(1);
        },
        query,
        setQuery: (q) => {
          setQuery(q);
          setPage(1);
        },
        counts,
        visible,
        page: Math.min(page, pageCount), // stays valid when a filter shrinks the list
        pageCount,
        pageSize,
        goToPage: (p) => {
          setPage(Math.min(Math.max(p, 1), pageCount));
          document.getElementById("app-main")?.scrollTo({ top: 0, behavior: "smooth" });
        },
      }}
    >
      {children}
    </Provider>
  );
}
