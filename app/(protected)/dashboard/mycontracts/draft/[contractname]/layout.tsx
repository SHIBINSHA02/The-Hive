// One contract, loaded once and shared by every page below (details, document, conversation, risk check, ...).
import type { ReactNode } from "react";
import { ContractProviders } from "@/contexts/ContractProviders";

export default function ContractLayout({ children }: { children: ReactNode }) {
  return <ContractProviders>{children}</ContractProviders>;
}
