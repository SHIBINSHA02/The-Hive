// lib/useUrlState.ts
// Keep a page's tab, filter or search in the URL (?tab=payments&q=tesla), so it survives a reload,
// works with Back/Forward and can be shared as a link.
//
//   const [tab, setTab] = useUrlChoice("tab", "overview", ["overview", "payments"]);  // push: a Back step
//   const [q, setQ] = useUrlSearch("q");                                            // replace while typing
//
// The default value is left out of the URL, so the plain page keeps a clean address.
// Components using these need a <Suspense> boundary above them (App Router rule for useSearchParams).
"use client";

import { useCallback, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

type Changes = Record<string, string | null>;
type Navigate = (href: string, options: { scroll: boolean }) => void;

// Updates made in the same tick (e.g. "Clear filters" resetting search and tab together) are merged
// into one navigation, so they don't overwrite each other. Any push in the batch makes it a push.
let pending: { changes: Changes; push: boolean } | null = null;

function queueUpdate(changes: Changes, push: boolean, pathname: string, router: { push: Navigate; replace: Navigate }) {
  if (pending) {
    Object.assign(pending.changes, changes);
    pending.push ||= push;
    return;
  }
  pending = { changes: { ...changes }, push };
  queueMicrotask(() => {
    const batch = pending!;
    pending = null;
    const params = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(batch.changes)) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    const qs = params.toString();
    const href = qs ? `${pathname}?${qs}` : pathname;
    if (href === `${window.location.pathname}${window.location.search}`) return;
    (batch.push ? router.push : router.replace)(href, { scroll: false });
  });
}

/** One of a fixed set of values (a tab or filter). Changing it adds a history entry. */
export function useUrlChoice<T extends string>(key: string, defaultValue: T, allowed: readonly T[]): [T, (value: T) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const raw = searchParams.get(key) as T | null;
  const value = raw && allowed.includes(raw) ? raw : defaultValue;

  const setValue = useCallback(
    (next: T) => queueUpdate({ [key]: next === defaultValue ? null : next }, true, pathname, router),
    [key, defaultValue, pathname, router],
  );
  return [value, setValue];
}

/** Free text (a search box). The box updates at once; the URL follows without adding history entries. */
export function useUrlSearch(key = "q"): [string, (value: string) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const fromUrl = useSearchParams().get(key) ?? "";
  const [value, setLocal] = useState(fromUrl);

  // Follow the URL when it changes from outside (Back/Forward, a link). Done while rendering, as React
  // recommends for state that tracks a prop; our own typing already matches the URL, so it's left alone.
  const [seen, setSeen] = useState(fromUrl);
  if (fromUrl !== seen) {
    setSeen(fromUrl);
    if (value.trim() !== fromUrl) setLocal(fromUrl);
  }

  const setValue = useCallback(
    (next: string) => {
      setLocal(next);
      queueUpdate({ [key]: next.trim() || null }, false, pathname, router);
    },
    [key, pathname, router],
  );
  return [value, setValue];
}
