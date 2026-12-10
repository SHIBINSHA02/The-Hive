// app/(landing)/_components/ClosingCta.tsx
// Closing band in the logo blue: a two-line headline at h2-display size, the
// lead and one action. Flat, no decoration. Sizes come from the type scale.
"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SignedIn, SignedOut, SignInButton } from "@clerk/nextjs";

const btn =
  "group hv-btn h-14 bg-white px-8 text-hv-ink hover:bg-hv-ink hover:text-white focus-visible:outline-white";

export default function ClosingCta() {
  return (
    <section aria-labelledby="cta-title" className="bg-hv-brand text-white">
      <div className="hv-container hv-section grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
        <h2 id="cta-title" className="hv-reveal text-[clamp(3rem,7.5vw,7rem)] font-bold leading-[0.92] tracking-[-0.06em]">
          Sign smarter.
          <br />
          <span className="text-white/55">Sleep better.</span>
        </h2>
        <div className="hv-reveal flex flex-col items-start gap-8">
          <p className="hv-lead max-w-md text-white/80">
            Draft your first agreement in minutes and let The Hive keep watch after it’s signed.
          </p>
          <SignedOut>
            <SignInButton mode="modal">
              <button type="button" className={btn}>
                Start drafting
                <ArrowUpRight className="size-5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </button>
            </SignInButton>
          </SignedOut>
          <SignedIn>
            <Link href="/dashboard" className={btn}>
              Open dashboard
              <ArrowUpRight className="size-5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Link>
          </SignedIn>
        </div>
      </div>
    </section>
  );
}
