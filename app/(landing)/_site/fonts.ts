// app/(landing)/_site/fonts.ts
// Landing typefaces: Bricolage Grotesque for display and body (characterful,
// slightly quirky grotesk) and JetBrains Mono for labels, numerals and the
// "document" bits. Exposed as CSS variables, mapped in globals.css (.hive-site).
import { Bricolage_Grotesque, JetBrains_Mono } from "next/font/google";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-hv-display", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-hv-mono", display: "swap" });

export const hiveFontVars = `${display.variable} ${mono.variable}`;
