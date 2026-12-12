// app/(landing)/_site/SiteNav.tsx
// Landing header. A bar with the logo, the section links and the
// auth actions; a hairline appears under it once the page scrolls (a border,
// never a shadow). Phones get a full-screen ink menu with huge links.
"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { SignedIn, SignedOut, SignInButton, UserButton } from "@clerk/nextjs";

const links = [
  { name: "Features", href: "#features" },
  { name: "Lifecycle", href: "#lifecycle" },
  { name: "Ask it", href: "#ask" },
  { name: "How it works", href: "#how-it-works" },
];

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hv-ink";

export default function SiteNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const close = () => setOpen(false);

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div
        className={`border-b bg-hv-card transition-colors duration-300 ${
          scrolled || open ? "border-hv-line" : "border-transparent"
        }`}
      >
        <div className="hv-container flex h-18 items-center justify-between gap-6">
          <Link href="/" onClick={close} className={`shrink-0 rounded-lg ${focus}`}>
            <span className="relative block h-9 w-36">
              <Image src="/whiteBG.svg" alt="The Hive" fill priority className="object-contain object-left" />
            </span>
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className={`hv-small inline-flex h-11 items-center rounded-xl px-4 font-medium text-hv-sub transition-colors hover:bg-hv-chip hover:text-hv-ink ${focus}`}
              >
                {link.name}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <SignedOut>
              <SignInButton mode="modal">
                <button
                  type="button"
                  className={`hv-small h-11 cursor-pointer rounded-xl px-4 font-medium text-hv-ink transition-colors hover:bg-hv-chip ${focus}`}
                >
                  Sign in
                </button>
              </SignInButton>
              <SignInButton mode="modal">
                <button type="button" className="group hv-btn hv-btn-ink h-11">
                  Start drafting
                  <ArrowUpRight className="size-4.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </button>
              </SignInButton>
            </SignedOut>
            <SignedIn>
              <Link href="/dashboard" className="group hv-btn hv-btn-ink h-11">
                Dashboard
                <ArrowUpRight className="size-4.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
              <span className="ml-1 flex items-center">
                <UserButton appearance={{ elements: { userButtonAvatarBox: "w-10 h-10" } }} />
              </span>
            </SignedIn>
          </div>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="hv-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            className={`grid size-11 place-items-center rounded-xl text-hv-ink transition-colors hover:bg-hv-chip lg:hidden ${focus}`}
          >
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div
          id="hv-menu"
          className="hv-fade flex h-[calc(100svh-4.5rem)] flex-col overflow-y-auto bg-hv-ink px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 text-white sm:px-8 lg:hidden"
        >
          <nav aria-label="Main" className="flex flex-col">
            {links.map((link, i) => (
              <a
                key={link.href}
                href={link.href}
                onClick={close}
                className="flex items-baseline gap-4 border-b border-white/10 py-6 text-[2.5rem] font-semibold leading-none tracking-[-0.04em]"
              >
                <span className="hv-eyebrow font-normal text-hv-sky">0{i + 1}</span>
                {link.name}
              </a>
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-3 pt-10">
            <SignedOut>
              <SignInButton mode="modal">
                <button type="button" onClick={close} className="hv-btn hv-btn-brand w-full">
                  Start drafting
                </button>
              </SignInButton>
            </SignedOut>
            <SignedIn>
              <Link href="/dashboard" onClick={close} className="hv-btn hv-btn-brand w-full">
                Open dashboard
              </Link>
              <div className="flex justify-center pt-3">
                <UserButton />
              </div>
            </SignedIn>
          </div>
        </div>
      )}
    </header>
  );
}
