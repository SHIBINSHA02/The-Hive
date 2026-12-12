// app/(protected)/dashboard/mycontracts/negotiate/[contractname]/negotiate/page.tsx
// Negotiation editor: the shared contract view in edit mode (on your turn), with the turn/actions
// panel above the tabs. Its state lives in NegotiationContext.
"use client";

import { Suspense } from "react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { NegotiationProvider, useNegotiation } from "@/contexts/NegotiationContext";
import NegotiationControls from "./_components/NegotiationControls";
import NegotiationDocument from "./_components/NegotiationDocument";

export default function NegotiationPage() {
  return (
    <Suspense fallback={null}>
      <NegotiationProvider>
        <ContractDetailsView topContent={<NegotiationControls />} documentTabContent={<DocumentTab />} />
      </NegotiationProvider>
    </Suspense>
  );
}

/** A new key reopens the Document tab on the view that needs attention (new version, "See changes"). */
function DocumentTab() {
  const { documentKey } = useNegotiation();
  return <NegotiationDocument key={documentKey} />;
}
