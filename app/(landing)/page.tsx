// app/(landing)/page.tsx
// The public landing page. Everything sits inside .hive-site (zinc / black / white / logo-blue
// theme, see globals.css) with the landing fonts, so the dashboard's
// styles are untouched.
import SiteNav from "./_site/SiteNav";
import SiteFooter from "./_site/SiteFooter";
import { hiveFontVars } from "./_site/fonts";
import Hero from "./_components/Hero";
import Ticker from "./_components/Ticker";
import Features from "./_components/Features";
import Lifecycle from "./_components/Lifecycle";
import AskDemo from "./_components/AskDemo";
import Steps from "./_components/Steps";
import ClosingCta from "./_components/ClosingCta";

export default function HomePage() {
  return (
    <div className={`hive-site relative isolate min-h-screen overflow-x-clip ${hiveFontVars}`}>
      <SiteNav />
      <main>
        <Hero />
        <Ticker />
        <Features />
        <Lifecycle />
        <AskDemo />
        <Steps />
        <ClosingCta />
      </main>
      <SiteFooter />
    </div>
  );
}
