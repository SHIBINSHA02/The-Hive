// contexts/DashboardShellContext.tsx
// State of the app shell, shared by the sidebar, the phone bottom bar and the dashboard layout:
// whether the menu is open, and whether the current page is a contract's own page.
"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { createStrictContext } from "./createStrictContext";

interface DashboardShell {
  menuOpen: boolean;
  openMenu(): void;
  closeMenu(): void;
  toggleMenu(): void;
  /** A single contract (and its document, conversation, risk check, editor) is a drill-down with its own
   *  action bar at the bottom on phones, so the app's bottom tabs are hidden there. */
  isContractPage: boolean;
}

const [Provider, useDashboardShell] = createStrictContext<DashboardShell>("DashboardShell");
export { useDashboardShell };

const CONTRACT_PAGE = /^\/dashboard\/mycontracts\/(draft|negotiate|onprogress|other)\/[^/]+/;

export function DashboardShellProvider({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isContractPage = CONTRACT_PAGE.test(usePathname() ?? "");

  const openMenu = useCallback(() => setMenuOpen(true), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const toggleMenu = useCallback(() => setMenuOpen((open) => !open), []);

  const value = useMemo(
    () => ({ menuOpen, openMenu, closeMenu, toggleMenu, isContractPage }),
    [menuOpen, openMenu, closeMenu, toggleMenu, isContractPage],
  );
  return <Provider value={value}>{children}</Provider>;
}
