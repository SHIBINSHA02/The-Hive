// contexts/ToastContext.tsx
// One message pill for the whole dashboard, at the bottom of the screen (above the phone navigation).
// It lives in the dashboard layout, so a message also survives moving to another page.
//
//   const { showToast } = useToast();  ...  showToast("error", "Couldn't save.");
"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { hiveFontVars } from "@/app/(landing)/_site/fonts";
import { createStrictContext } from "./createStrictContext";

type ToastKind = "success" | "error";
interface ToastValue {
  showToast(kind: ToastKind, message: string): void;
}

const [Provider, useToast] = createStrictContext<ToastValue>("Toast");
export { useToast };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ kind: ToastKind; message: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  const showToast = useCallback((kind: ToastKind, message: string) => setToast({ kind, message }), []);
  // Only the (stable) function is shared, so showing a message doesn't re-render the pages.
  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <Provider value={value}>
      {children}
      {toast && (
        <div
          role="status"
          className={`hive-site ${hiveFontVars} fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-[90] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full px-5 py-3 text-[0.9375rem] font-medium text-white! shadow-lg motion-safe:animate-[hv-up_0.3s_ease-out_both] md:bottom-6 ${
            toast.kind === "success" ? "bg-hv-ink!" : "bg-hv-red!"
          }`}
        >
          {toast.kind === "success" ? <CheckCircle2 className="size-5 shrink-0 text-hv-sky" /> : <AlertTriangle className="size-5 shrink-0" />}
          <span className="min-w-0">{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="ml-1 opacity-70 hover:opacity-100">
            <X className="size-4" />
          </button>
        </div>
      )}
    </Provider>
  );
}
