"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Contract, Financial } from "@/types/contract";
import { Edit3, Mail, Trash2 } from "lucide-react";
import ContractDetailsView, { type ContractAction } from "@/components/contract/ContractDetailsView";
import { LogoUpload, useToast } from "@/components/contract/ui";

interface ContractDetailsResponse {
  contract: Contract;
  versionHistory?: { contentSnapshot: string; updatedAt: Date }[];
  finance: Financial | null;
  role: "client" | "contractor" | "owner" | "partyB";
}

export default function DraftContractDetailsPage() {
  const { contractname } = useParams();
  const contractId = decodeURIComponent(contractname as string);
  const router = useRouter();

  const [data, setData] = useState<Contract | null>(null);
  const [finance, setFinance] = useState<Financial | null>(null);
  const [viewerRole, setViewerRole] = useState<"client" | "contractor" | "owner" | "partyB" | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [isDeleting, setIsDeleting] = useState(false);
  const [isSendingInvite, setIsSendingInvite] = useState(false);


  useEffect(() => {
    if (!contractId) return;

    const fetchContract = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/contracts/${contractId}`, {
          method: "GET",
          cache: "no-store"
        });

        if (!res.ok) throw new Error("Failed to fetch contract");

        const json: ContractDetailsResponse = await res.json();
        setData(json.contract);
        setFinance(json.finance ?? null);
        setViewerRole(json.role);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong");
      } finally {
        setLoading(false);
      }
    };

    fetchContract();
  }, [contractId]);




  const { toast, showToast } = useToast();
  const counterpartyEmail = data?.partyB_Email?.includes("@") ? data.partyB_Email : null;

  const handleSendInvite = async () => {
    if (!counterpartyEmail) {
      showToast("error", "Add the other party's email in Edit draft first.");
      return;
    }
    setIsSendingInvite(true);
    try {
      const res = await fetch(`/api/contracts/${contractId}/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: counterpartyEmail }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to send invite");
      }
      router.push(`/dashboard/mycontracts/negotiate/${contractId}`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Something went wrong sending the invite.");
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      const res = await fetch(`/api/contracts/${contractId}`, { method: "DELETE" });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to delete draft");
      }
      router.push("/dashboard/mycontracts");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Couldn't delete the draft.");
    } finally {
      setIsDeleting(false);
    }
  };

  const actions: ContractAction[] =
    viewerRole === "owner"
      ? [
          {
            key: "edit",
            label: "Edit draft",
            icon: Edit3,
            href: `/dashboard/mycontracts/draft/${encodeURIComponent(contractId)}/edit`,
          },
          {
            key: "delete",
            label: "Delete",
            icon: Trash2,
            tone: "danger",
            busy: isDeleting,
            onClick: handleDelete,
            confirm: {
              title: "Delete this draft?",
              body: "The draft and everything in it will be permanently deleted. This can't be undone.",
              confirmLabel: "Delete draft",
            },
          },
          {
            key: "send",
            label: "Send for review",
            icon: Mail,
            tone: "primary",
            busy: isSendingInvite,
            onClick: handleSendInvite,
            confirm: counterpartyEmail
              ? {
                  title: "Send for review?",
                  body: `${counterpartyEmail} will get an invitation to review this contract. You can keep negotiating the terms after that.`,
                  confirmLabel: "Send invite",
                }
              : undefined,
          },
        ]
      : [];

  return (
    <>
      <ContractDetailsView
        contractId={contractId}
        data={data}
        finance={finance}
        loading={loading}
        error={error}
        actions={actions}
        logoOverlay={
          viewerRole === "owner" && (
            <LogoUpload
              onFile={async (dataUrl) => {
                setData((prev) => (prev ? { ...prev, companyLogoUrl: dataUrl } : null));
                try {
                  await fetch(`/api/contracts/${contractId}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ companyLogoUrl: dataUrl }),
                  });
                } catch (err) {
                  console.error("Failed to update logo", err);
                  showToast("error", "Couldn't update the logo.");
                }
              }}
            />
          )
        }
      />
      {toast}
    </>
  );
}
