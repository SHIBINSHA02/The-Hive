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
      />

      {/* Main Content Area */}
      {/* On phones, main stops above the bottom nav (its margin), so pages that bleed to main's bottom edge
          and their last content are never hidden behind it. pt-20 clears the fixed mobile top bar (h-16). */}
      <main
        id="app-main"
        className="mb-[calc(4rem+env(safe-area-inset-bottom))] min-w-0 flex-1 overflow-y-auto overscroll-contain bg-zinc-100 p-6 pt-20 md:mb-0 md:p-8"
      >
        <PreferencesProvider>{children}</PreferencesProvider>
      </main>

      <BottomNav moreOpen={isSidebarOpen} onMore={() => setIsSidebarOpen((open) => !open)} />
    </div>
    
  );
}