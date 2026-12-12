// contexts/ContractActionsContext.tsx
// Everything you can do to the open contract from its pages: send, delete, change the logo, record payments,
// ask to complete / end it, renew it. Each action updates the shared contract (ContractRecordContext) and
// reports its result in a toast. Negotiating the text has its own context (NegotiationContext).
"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import RenewDialog from "@/components/contract/RenewDialog";
import { getContractHref } from "@/components/dashboard/contractStatus";
import { api, contractUrl, messageOf } from "@/lib/api";
import { contractQuery, conversationQuery, useInvalidateContractLists } from "@/lib/queries";
import type { Financial, PaymentDetails } from "@/types/contract";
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

export function ContractActionsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { contractId, contract, refresh, patchContract, setFinance } = useContractRecord();
  const queryClient = useQueryClient();
  const invalidateContractLists = useInvalidateContractLists();
  const [renewOpen, setRenewOpen] = useState(false);

  /** Changes this contract through its API and has the lists it appears in loaded again. Returns the
   *  answer; throws with the server's message on failure. */
  const call = useCallback(
    async <T,>(path: string, method: "POST" | "PATCH" | "DELETE", body: unknown, fallback: string) => {
      const answer = await api<T>(contractUrl(contractId, path), { method, body, fallback });
      void invalidateContractLists();
      return answer;
    },
    [contractId, invalidateContractLists],
  );

  const email = contract?.partyB_Email?.includes("@") ? contract.partyB_Email : null;
  const { mutateAsync: invite, isPending: isSendingInvite } = useMutation({
    mutationFn: (to: string) => call("/invite", "POST", { email: to }, "Failed to send invite"),
    onSuccess: () => router.push(`/dashboard/mycontracts/negotiate/${encodeURIComponent(contractId)}`),
    onError: (err) => showToast("error", messageOf(err)),
  });
  const sendInvite = useCallback(async () => {
    if (!email) return showToast("error", "Add the other party's email in Edit draft first.");
    await invite(email).catch(() => {}); // already shown as a toast
  }, [email, invite, showToast]);

  // A deleted contract leaves the cache when its pages close; sooner would blank the page still on screen.
  const deleted = useRef(false);
  useEffect(
    () => () => {
      if (!deleted.current) return;
      queryClient.removeQueries({ queryKey: contractQuery(contractId).queryKey });
      queryClient.removeQueries({ queryKey: conversationQuery(contractId).queryKey });
    },
    [queryClient, contractId],
  );
  const { mutateAsync: remove, isPending: isDeleting } = useMutation({
    mutationFn: () => call("", "DELETE", undefined, "Couldn't delete the contract."),
    onSuccess: () => {
      deleted.current = true;
      router.push("/dashboard/mycontracts");
    },
    onError: (err) => showToast("error", messageOf(err)),
  });
  const deleteContract = useCallback(async () => {
    await remove().catch(() => {}); // already shown as a toast
  }, [remove]);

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
      setFinance(await call<Financial>("/finance/pay", "POST", { milestoneIndex, ...details }, "Couldn't record the payment."));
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
