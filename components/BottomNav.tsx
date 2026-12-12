// components/BottomNav.tsx
// Phone-only tab bar at the bottom of the dashboard: the four places people go most, plus "More",
// which opens the full sidebar menu (Notifications, AI analyzer, Settings, account, logout).
// Slides away while scrolling down and returns on scroll up (and at the top or end of the page).
// Hidden from md up, where the sidebar is always visible.
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarClock, FileText, Inbox, LayoutGrid, Menu, type LucideIcon } from "lucide-react";
import { useDashboardShell } from "@/contexts/DashboardShellContext";

const TABS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/dashboard/mycontracts", label: "Contracts", icon: FileText },
  { href: "/dashboard/requests", label: "Requests", icon: Inbox },
  { href: "/dashboard/deadlines", label: "Deadlines", icon: CalendarClock },
];

// Same rule as the sidebar: Overview only matches itself; the rest stay selected on their sub-pages.
function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** True while the user scrolls down through <main id="app-main"> (the dashboard scrolls it, not the window). */
function useHiddenOnScroll() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const main = document.getElementById("app-main");
    if (!main) return;
    let last = main.scrollTop;
    const onScroll = () => {
      const max = main.scrollHeight - main.clientHeight;
      // Clamped so iOS overscroll bounce doesn't read as a change of direction.
      const y = Math.min(Math.max(main.scrollTop, 0), max);
      if (y < 64 || y > max - 8) {
        last = y;
        setHidden(false);
        return;
      }
      if (Math.abs(y - last) < 8) return; // ignore small jitters
      setHidden(y > last);
      last = y;
    };
    main.addEventListener("scroll", onScroll, { passive: true });
    return () => main.removeEventListener("scroll", onScroll);
  }, []);

  return hidden;
}

const item =
  "flex h-full flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium tracking-[-0.01em] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-zinc-950";

export default function BottomNav() {
  const { menuOpen: moreOpen, toggleMenu } = useDashboardShell();
  const pathname = usePathname() ?? "";
  const hidden = useHiddenOnScroll() && !moreOpen;
  // "More" is highlighted when the current page lives only in the menu (Notifications, Settings, ...).
  const onTabPage = TABS.some((t) => isActive(pathname, t.href));

  return (
    <nav
      aria-label="Main"
      className={`fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur transition-transform duration-300 ease-out has-[:focus-visible]:translate-y-0 motion-reduce:transition-none md:hidden ${
        hidden ? "translate-y-full" : "translate-y-0"
      }`}
    >
      <ul className="flex h-16">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href} className="flex flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`${item} ${active ? "text-[#014bac]" : "text-zinc-500 hover:text-zinc-950"}`}
              >
                <span
                  className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${active ? "bg-[#014bac]/10" : ""}`}
                >
                  <Icon className="size-5" strokeWidth={active ? 2 : 1.75} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <button
            type="button"
            onClick={toggleMenu}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            className={`${item} ${!onTabPage || moreOpen ? "text-[#014bac]" : "text-zinc-500 hover:text-zinc-950"}`}
          >
            <span
              className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${!onTabPage || moreOpen ? "bg-[#014bac]/10" : ""}`}
            >
              <Menu className="size-5" strokeWidth={1.75} />
            </span>
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}
