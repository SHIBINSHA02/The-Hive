// contexts/ContractActionsContext.tsx
// Everything you can do to the open contract from its pages: send, delete, change the logo, record payments,
// ask to complete / end it, renew it. Each action updates the shared contract (ContractRecordContext) and
// reports its result in a toast. Negotiating the text has its own context (NegotiationContext).
"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import RenewDialog from "@/components/contract/RenewDialog";
import { getContractHref } from "@/components/dashboard/contractStatus";
import type { PaymentDetails } from "@/types/contract";
import { useContractRecord } from "./ContractRecordContext";
import { createStrictContext } from "./createStrictContext";
import { useToast } from "./ToastContext";

interface ContractActions {
  /** Draft: invite the other party, then open the negotiation. */
  sendInvite(): Promise<void>;
  isSendingInvite: boolean;
  deleteContract(): Promise<void>;
  isDeleting: boolean;
  saveLogo(dataUrl: string): Promise<void>;
  /** Records a payment phase as paid. Throws (with a message), so the dialog can show it and stay open. */
  payMilestone(index: number, details: PaymentDetails): Promise<void>;
  /** Ask to end early, agree to the other side's request, or take yours back. Ends when both have asked.
   *  Throws (with a message) when asking fails, so the dialog can show it and stay open. */
  requestTermination(options?: { withdraw?: boolean; note?: string }): Promise<void>;
  /** Mark the work complete, or take that back. Completes when both have. */
  requestCompletion(withdraw?: boolean): Promise<void>;
  openRenew(): void;
  closeRenew(): void;
}

const [Provider, useContractActions] = createStrictContext<ContractActions>("ContractActions");
export { useContractActions };

const messageOf = (err: unknown, fallback = "Something went wrong.") => (err instanceof Error ? err.message : fallback);

export function ContractActionsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { contractId, contract, refresh, patchContract, setFinance } = useContractRecord();
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);

  /** Calls this contract's API and returns its JSON; throws with the server's message on failure. */
  const call = useCallback(
    async (path: string, method: "POST" | "PATCH" | "DELETE", body: unknown, fallback: string) => {
      const res = await fetch(`/api/contracts/${encodeURIComponent(contractId)}${path}`, {
        method,
        ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || fallback);
      return json;
    },
    [contractId],
  );

  const email = contract?.partyB_Email?.includes("@") ? contract.partyB_Email : null;
  const sendInvite = useCallback(async () => {
    if (!email) return showToast("error", "Add the other party's email in Edit draft first.");
    setIsSendingInvite(true);
    try {
      await call("/invite", "POST", { email }, "Failed to send invite");
      router.push(`/dashboard/mycontracts/negotiate/${encodeURIComponent(contractId)}`);
    } catch (err) {
      showToast("error", messageOf(err));
    } finally {
      setIsSendingInvite(false);
    }
  }, [call, contractId, email, router, showToast]);

  const deleteContract = useCallback(async () => {
    setIsDeleting(true);
    try {
      await call("", "DELETE", undefined, "Couldn't delete the contract.");
      router.push("/dashboard/mycontracts");
    } catch (err) {
      showToast("error", messageOf(err));
    } finally {
      setIsDeleting(false);
    }
  }, [call, router, showToast]);

  // Show the new logo straight away, then save it; put the old one back if that fails.
  const currentLogo = contract?.companyLogoUrl;
  const saveLogo = useCallback(
    async (companyLogoUrl: string) => {
      patchContract({ companyLogoUrl });
      try {
        await call("", "PATCH", { companyLogoUrl }, "Couldn't update the logo.");
      } catch (err) {
        patchContract({ companyLogoUrl: currentLogo });
        showToast("error", messageOf(err));
      }
    },
    [call, currentLogo, patchContract, showToast],
  );

  const payMilestone = useCallback(
    async (milestoneIndex: number, details: PaymentDetails) => {
      setFinance(await call("/finance/pay", "POST", { milestoneIndex, ...details }, "Couldn't record the payment."));
      showToast("success", "Payment recorded.");
    },
    [call, setFinance, showToast],
  );

  // Termination and completion are mutual: the contract closes once both sides have asked. When it has,
  // move to its page among the closed contracts.
  const afterMutualRequest = useCallback(
    async (stillOpenMessage: string) => {
      const updated = await refresh();
      if (updated && updated.contractStatus !== "active") {
        showToast("success", updated.contractStatus === "completed" ? "Contract completed." : "Contract ended.");
        router.replace(getContractHref(updated._id ?? contractId, updated.contractStatus));
      } else {
        showToast("success", stillOpenMessage);
      }
    },
    [contractId, refresh, router, showToast],
  );

  const requestCompletion = useCallback(
    async (withdraw = false) => {
      try {
        await call("/request-completion", "POST", withdraw ? { withdraw: true } : {}, "Something went wrong.");
        await afterMutualRequest(withdraw ? "Request taken back." : "Request sent. Waiting for the other party.");
      } catch (err) {
        showToast("error", messageOf(err));
      }
    },
    [afterMutualRequest, call, showToast],
  );

  const requestTermination = useCallback(
    async ({ withdraw = false, note }: { withdraw?: boolean; note?: string } = {}) => {
      try {
        await call(
          "/request-termination",
          "POST",
          withdraw ? { withdraw: true } : { note },
          withdraw ? "Couldn't take the request back." : "Something went wrong.",
        );
      } catch (err) {
        // Taking it back has no dialog to show the error in.
        if (withdraw) return showToast("error", messageOf(err));
        throw err;
      }
      await afterMutualRequest(withdraw ? "Request taken back. The contract carries on." : "Request sent. Waiting for the other party.");
    },
    [afterMutualRequest, call, showToast],
  );

  const openRenew = useCallback(() => setRenewOpen(true), []);
  const closeRenew = useCallback(() => setRenewOpen(false), []);

  const value = useMemo(
    () => ({
      sendInvite,
      isSendingInvite,
      deleteContract,
      isDeleting,
      saveLogo,
      payMilestone,
      requestTermination,
      requestCompletion,
      openRenew,
      closeRenew,
    }),
    [sendInvite, isSendingInvite, deleteContract, isDeleting, saveLogo, payMilestone, requestTermination, requestCompletion, openRenew, closeRenew],
  );

  return (
    <Provider value={value}>
      {children}
      {renewOpen && contract && <RenewDialog />}
    </Provider>
  );
}
