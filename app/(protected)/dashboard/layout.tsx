// app/(protected)/dashboard/layout.tsx
// App shell: exactly one viewport tall. The sidebar stays put (white); only <main> scrolls.
// <main> is zinc-100 for every page, so pages should not paint their own full-page background.
// Pages inside therefore scroll <main>, not the window (sticky headers stick to main's top).
"use client";

import Sidebar from "@/components/Sidebar";
import BottomNav from "@/components/BottomNav";
import { QueryProvider } from "@/components/QueryProvider";
import { PreferencesProvider } from "@/components/preferences/PreferencesProvider";
import { DashboardShellProvider, useDashboardShell } from "@/contexts/DashboardShellContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <QueryProvider>
      <DashboardShellProvider>
        <ToastProvider>
          <Shell>{children}</Shell>
        </ToastProvider>
      </DashboardShellProvider>
    </QueryProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { isContractPage } = useDashboardShell();
  const pathname = usePathname();

  // Each page starts at the top: <main> keeps its scroll position across client navigations otherwise.
  useEffect(() => {
    document.getElementById("app-main")?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="flex h-dvh overflow-hidden bg-white">
      <Sidebar />

      {/* Main Content Area */}
      {/* On phones, main runs behind the bottom nav (which hides on scroll down); the extra bottom padding
          (nav height + the usual 1.5rem) keeps the last content clear of it. pt-16 clears the fixed mobile top bar (h-16). */}
      <main
        id="app-main"
        className={`${isContractPage ? "" : "pb-[calc(5.5rem+env(safe-area-inset-bottom))]"} min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain bg-zinc-100 p-6 pt-16 md:p-8`}
      >
        <PreferencesProvider>{children}</PreferencesProvider>
      </main>

      {!isContractPage && <BottomNav />}
    </div>
  );
}
