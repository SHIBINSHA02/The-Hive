// app/(landing)/_components/Hero.tsx
// Magazine-cover hero on the theme colour (logo blue, white type): a meta
// line, a huge edge-to-edge headline anchored to the bottom of the first
// screen, then a heavy white rule and one row — the lead on the left, the
// actions on the right. Sizes come from the type scale.
"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { SignedIn, SignedOut, SignInButton } from "@clerk/nextjs";

const d = (s: number) => ({ "--d": s }) as CSSProperties;

const primary =
  "group hv-btn bg-white text-hv-ink hover:bg-hv-ink hover:text-white focus-visible:outline-white";
const secondary =
  "group hv-btn border-[1.5px] border-white/70 text-white hover:border-white hover:bg-white hover:text-hv-ink focus-visible:outline-white";

export default function Hero() {
  return (
    <section aria-label="Introduction" className="bg-hv-brand pt-18 text-white">
      <div className="hv-container flex min-h-[calc(100svh-4.5rem)] flex-col pb-12 lg:pb-16">
        <div
          className="hv-enter hv-small flex items-center justify-between gap-6 border-b border-white/25 py-6 text-white/75"
          style={d(0)}
        >
          <p>Contract intelligence platform</p>
          <p className="hidden sm:block">Draft · Review · Negotiate · Track</p>
        </div>

        <h1 className="hv-enter hv-display mt-auto whitespace-nowrap pt-20 text-white" style={d(0.1)}>
          Smarter
          <br />
          contracts<span className="text-hv-ink">.</span>
        </h1>

        <div
          className="hv-enter mt-12 grid gap-10 border-t-2 border-white pt-10 md:grid-cols-[minmax(0,1fr)_auto] md:items-end lg:mt-16"
          style={d(0.2)}
        >
          <p className="hv-lead max-w-2xl text-white/80">
            Draft agreements with AI, catch risky clauses before you sign, negotiate in one place and never miss a
            renewal or payment date.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <SignedOut>
              <SignInButton mode="modal">
                <button type="button" className={primary}>
                  Start drafting
                  <ArrowUpRight className="size-5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </button>
              </SignInButton>
            </SignedOut>
            <SignedIn>
              <Link href="/dashboard" className={primary}>
                Open dashboard
                <ArrowUpRight className="size-5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </SignedIn>
            <a href="#how-it-works" className={secondary}>
              How it works
              <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
