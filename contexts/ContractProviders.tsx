// contexts/ContractProviders.tsx
// What every page of a single contract needs: the contract itself and the actions on it.
"use client";

import type { ReactNode } from "react";
import { ContractActionsProvider } from "./ContractActionsContext";
import { ContractRecordProvider } from "./ContractRecordContext";

export function ContractProviders({ children }: { children: ReactNode }) {
  return (
    <ContractRecordProvider>
      <ContractActionsProvider>{children}</ContractActionsProvider>
    </ContractRecordProvider>
  );
}
