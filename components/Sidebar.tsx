// components/Sidebar.tsx
"use client";

import Link from "next/link";
import Image from "next/image";
import { Menu as MenuIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  X,
  LayoutGrid,
  FileText,
  Inbox,
  CalendarClock,
  Bell,
  Sparkles,
  Settings,
  LogOut,
  type LucideIcon,
} from "lucide-react";

import {
  SignedIn,
  SignedOut,
  UserButton,
  useUser,
  SignInButton,
  SignOutButton,
} from "@clerk/nextjs";

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/dashboard/mycontracts", label: "My Contracts", icon: FileText },
  { href: "/dashboard/requests", label: "Contract Requests", icon: Inbox },
  { href: "/dashboard/deadlines", label: "Deadlines & Payments", icon: CalendarClock },
  { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
  { href: "/dashboard/other", label: "AI Contract Analyzer", icon: Sparkles },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

/** Overview only matches itself; other items also stay selected on their sub-pages. */
function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  /** Shows a menu button in the phone top bar (for pages where the bottom nav, and its "More", is hidden). */
  onOpenMenu?: () => void;
}

export default function Sidebar({ isOpen, onClose, onOpenMenu }: SidebarProps) {
  const { user } = useUser();
  const pathname = usePathname() ?? "";

  return (
    <>
      {/* ================= MOBILE TOP NAV ================= */}
      {/* The menu opens from "More" in the bottom nav (components/BottomNav.tsx), or from the button here
          on pages without the bottom nav. */}
      <div className="fixed top-0 left-0 right-0 h-16 bg-white flex items-center justify-between px-4 z-30 md:hidden">
        <div className="flex min-w-0 items-center gap-1.5">
          {/* Pages put their back button here on phones (BackLink in components/contract/ui.tsx). */}
          <div id="mobile-back-slot" className="flex items-center empty:hidden" />
          <Link href="/" className="flex items-center">
            <Image
              src="/whiteBG.svg"
              alt="The Hive Logo"
              width={120}
              height={34}
              className="object-contain"
            />
          </Link>
        </div>
        {onOpenMenu && (
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open menu"
            className="grid size-10 place-items-center rounded-full text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-zinc-950"
          >
            <MenuIcon className="size-5" />
          </button>
        )}
      </div>

      {/* ================= OVERLAY ================= */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={onClose}
        />
      )}

      {/* ================= SIDEBAR ================= */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col overflow-y-auto overscroll-contain bg-white p-6 transition-transform duration-300 ease-in-out
        ${isOpen ? "translate-x-0" : "-translate-x-full"}
        md:static md:h-full md:translate-x-0`}
      >
        {/* -------- Mobile Close Header -------- */}
        <div className="flex justify-between items-center gap-3 mb-6">
          {/* Logo spans the full sidebar width (minus padding; the close button on mobile) */}
          <Link href="/" onClick={onClose} className="block min-w-0 flex-1">
            <Image
              src="/whiteBG.svg"
              alt="The Hive Logo"
              width={208}
              height={58}
              priority
              className="h-auto w-full object-contain"
            />
          </Link>

          <button
            onClick={onClose}
            aria-label="Close menu"
            className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 md:hidden"
          >
            <X size={24} />
          </button>
        </div>

        {/* ================= WHEN LOGGED IN ================= */}
        <SignedIn>
          {/* User Profile Header */}
          <div className="mb-6 flex items-center gap-3 rounded-2xl bg-zinc-100 p-3">
            <UserButton appearance={{ elements: { avatarBox: "h-10 w-10" } }} />
            <div className="min-w-0">
              <p className="break-words text-[15px] font-medium text-zinc-950">{user?.fullName || "User"}</p>
              {/* Break a long email before the "@" rather than mid-word. */}
              <p className="break-words text-sm text-zinc-500">
                {(() => {
                  const email = user?.primaryEmailAddress?.emailAddress ?? "";
                  const at = email.indexOf("@");
                  return at > 0 ? (
                    <>
                      {email.slice(0, at)}
                      <wbr />
                      {email.slice(at)}
                    </>
                  ) : (
                    email
                  );
                })()}
              </p>
            </div>
          </div>

          <nav aria-label="Dashboard">
            <ul className="space-y-1">
              {NAV.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onClose}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                        active ? "bg-zinc-100 text-zinc-950" : "text-zinc-500 hover:text-zinc-950"
                      }`}
                    >
                      <Icon className="size-[18px] shrink-0" strokeWidth={1.75} />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Logout Button: pinned to the bottom of the sidebar */}
          <div className="mt-auto border-t border-zinc-200 pt-4">
            <SignOutButton redirectUrl="/">
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-[15px] text-zinc-500 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
              >
                <LogOut className="size-[18px] shrink-0" strokeWidth={1.75} />
                Log out
              </button>
            </SignOutButton>
          </div>
        </SignedIn>

        {/* ================= WHEN LOGGED OUT ================= */}
        <SignedOut>
          <div className="mt-20 text-center">
            <p className="mb-4 text-[15px] text-zinc-500">Log in to see your dashboard.</p>

            <SignInButton mode="modal">
              <button
                type="button"
                className="h-11 w-full rounded-full bg-[#014bac] text-[15px] font-medium text-white transition-colors hover:bg-[#003a87] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
              >
                Log in
              </button>
            </SignInButton>
          </div>
        </SignedOut>
      </aside>
    </>
  );
}
