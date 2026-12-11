"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Contract, Financial } from "@/types/contract";
import { Loader2, Edit3, Mail, Trash2 } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { LogoUpload, btnInk, btnLine } from "@/components/contract/ui";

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

  const [isAgreeing, setIsAgreeing] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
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
      } catch (err: any) {
        setError(err.message || "Something went wrong");
      } finally {
        setLoading(false);
      }
    };

    fetchContract();
  }, [contractId]);




  const handleSendInvite = async () => {
    if (!data?.partyB_Email || !data.partyB_Email.includes("@")) {
      alert("Please set a valid counterparty email in the 'Edit Draft' page first.");
      return;
    }

    if (!window.confirm(`Are you sure you want to send this contract to ${data.partyB_Email} for review?`)) {
      return;
    }

    setIsSendingInvite(true);
    try {
      const res = await fetch(`/api/contracts/${contractId}/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.partyB_Email }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to send invite");
      }

      router.push(`/dashboard/mycontracts/negotiate/${contractId}`);
    } catch (err: any) {
      alert(err.message || "Something went wrong sending the invite.");
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to permanently delete this draft? This action cannot be undone.")) return;
    try {
      setIsDeleting(true);
      const res = await fetch(`/api/contracts/${contractId}`, { method: "DELETE" });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Failed to delete draft");
      }
      router.push("/dashboard/mycontracts");
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <ContractDetailsView
      contractId={contractId}
      data={data}
      finance={finance}
      loading={loading}
      error={error}
      logoOverlay={viewerRole === "owner" && (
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
            }
          }}
        />
      )}
      headerActions={viewerRole === "owner" && (
        <>
          <Link
            href={`/dashboard/mycontracts/draft/${encodeURIComponent(contractId)}/edit`}
            className={btnLine}
          >
            <Edit3 className="size-4" />
            Edit Draft
          </Link>

          <button
            onClick={handleSendInvite}
            disabled={isSendingInvite}
            className={btnInk}
          >
            {isSendingInvite ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
            Send for Review
          </button>

          <button
            onClick={handleDelete}
            disabled={isDeleting}
            className={`${btnLine} text-hv-red`}
          >
            {isDeleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            Delete
          </button>
        </>
      )}
    />
  );
}
