// app/(protected)/dashboard/notifications/_context/NotificationsContext.tsx
// The Notifications page's data and state: the list, marking as read, the filter and search, and the page
// you're on.
"use client";

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createStrictContext } from "@/contexts/createStrictContext";
import { useToast } from "@/contexts/ToastContext";
import { api } from "@/lib/api";
import { notificationsQuery } from "@/lib/queries";
import type { Notification, NotificationType } from "@/types/notification";

export type NotificationFilter = "all" | "unread" | NotificationType;

interface NotificationsValue {
  items: Notification[];
  loading: boolean;
  error: string;
  reload(): void;
  markRead(id: string): void;
  markAllRead(): void;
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

const NONE: Notification[] = [];
const LIST_KEY = notificationsQuery().queryKey;
const READ_KEY = ["notifications", "read"];

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const { data: items = NONE, isPending: loading, isLoadingError, error, refetch } = useQuery(notificationsQuery());
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = usePageSize();

  // Marking as read shows straight away, and is put back if saving fails.
  const setRead = (isRead: boolean, matches: (n: Notification) => boolean) =>
    queryClient.setQueryData(LIST_KEY, (prev) => prev?.map((n) => (matches(n) ? { ...n, isRead } : n)));
  // Only the last of several changes reloads the list, so an early answer can't undo a later click.
  const reloadWhenDone = () => {
    if (queryClient.isMutating({ mutationKey: READ_KEY }) === 1) void queryClient.invalidateQueries({ queryKey: LIST_KEY });
  };

  const { mutate: markRead } = useMutation({
    mutationKey: READ_KEY,
    mutationFn: (id: string) =>
      api("/api/notifications", {
        method: "PATCH",
        body: { notificationId: id, isRead: true },
        keepalive: true, // still completes when the click navigates away
      }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: LIST_KEY });
      setRead(true, (n) => n.id === id);
    },
    onError: (_err, id) => {
      setRead(false, (n) => n.id === id);
      showToast("error", "Couldn't mark that as read.");
    },
    onSettled: reloadWhenDone,
  });

  const { mutate: markAllRead, isPending: markingAll } = useMutation({
    mutationKey: READ_KEY,
    mutationFn: () => api("/api/notifications/mark-all-read", { method: "POST" }),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: LIST_KEY });
      const unread = new Set(
        queryClient
          .getQueryData(LIST_KEY)
          ?.filter((n) => !n.isRead)
          .map((n) => n.id),
      );
      setRead(true, () => true);
      return { unread };
    },
    onSuccess: () => showToast("success", "All notifications marked as read."),
    onError: (_err, _vars, before) => {
      setRead(false, (n) => !!before?.unread.has(n.id));
      showToast("error", "Couldn't mark everything as read.");
    },
    onSettled: reloadWhenDone,
  });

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
        error: isLoadingError ? error.message : "",
        reload: () => void refetch(),
        markRead,
        markAllRead: () => markAllRead(),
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
