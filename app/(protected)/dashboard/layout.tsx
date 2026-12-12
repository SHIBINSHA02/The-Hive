// app/(protected)/dashboard/layout.tsx
// App shell: exactly one viewport tall. The sidebar stays put (white); only <main> scrolls.
// <main> is zinc-100 for every page, so pages should not paint their own full-page background.
// Pages inside therefore scroll <main>, not the window (sticky headers stick to main's top).
"use client";

import Sidebar from "@/components/Sidebar";
import BottomNav from "@/components/BottomNav";
import { PreferencesProvider } from "@/components/preferences/PreferencesProvider";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const pathname = usePathname();
  // A single contract (and its document, conversation, risk check, editor) is a drill-down with its own
  // action bar at the bottom on phones, so the app's bottom tabs are hidden there.
  const hideBottomNav = /^\/dashboard\/mycontracts\/(draft|negotiate|onprogress|other)\/[^/]+/.test(pathname ?? "");

  // Each page starts at the top: <main> keeps its scroll position across client navigations otherwise.
  useEffect(() => {
    document.getElementById("app-main")?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="flex h-dvh overflow-hidden bg-white">
      {/* Sidebar Component */}
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onOpenMenu={hideBottomNav ? () => setIsSidebarOpen(true) : undefined}
      />

      {/* Main Content Area */}
      {/* On phones, main runs behind the bottom nav (which hides on scroll down); the extra bottom padding
          (nav height + the usual 1.5rem) keeps the last content clear of it. pt-16 clears the fixed mobile top bar (h-16). */}
      <main
        id="app-main"
        className={`${hideBottomNav ? "" : "pb-[calc(5.5rem+env(safe-area-inset-bottom))]"} min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain bg-zinc-100 p-6 pt-16 md:p-8`}
      >
        <PreferencesProvider>{children}</PreferencesProvider>
      </main>

      {!hideBottomNav && <BottomNav moreOpen={isSidebarOpen} onMore={() => setIsSidebarOpen((open) => !open)} />}
    </div>
    
  );
}