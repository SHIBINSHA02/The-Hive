"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { History, Camera } from "lucide-react";
import ContractDetailsView from "@/components/contract/ContractDetailsView";
import { Contract, Financial } from "@/types/contract";

export default function NegotiateContractPage() {
  const { contractname } = useParams();
  const contractId = decodeURIComponent(contractname as string);

  const [data, setData] = useState<Contract | null>(null);
  const [finance, setFinance] = useState<Financial | null>(null);
  const [viewerRole, setViewerRole] = useState<"client" | "contractor" | "owner" | "partyB" | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/contracts/${contractId}`, {
        method: "GET",
        cache: "no-store"
      });

      if (!res.ok) throw new Error("Failed to fetch contract");

      const json = await res.json();
      setData(json.contract);
      setFinance(json.finance ?? null);
      setViewerRole(json.role);
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <ContractDetailsView 
      contractId={contractId}
      data={data}
      finance={finance}
      loading={loading}
      error={error}
      bannerOverlay={viewerRole === "owner" && (
        <label className="absolute top-4 right-4 z-50 bg-black/70 hover:bg-black/90 backdrop-blur-md text-white px-3 py-2 rounded-lg cursor-pointer transition-all flex items-center gap-2 text-sm font-bold shadow-2xl border border-white/20">
          <Camera className="w-5 h-5 text-blue-400" />
          <span>Change Background</span>
          <input 
            type="file" 
            accept="image/*" 
            className="hidden" 
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                const reader = new FileReader();
                reader.onloadend = async () => {
                  const base64 = reader.result as string;
                  setData(prev => prev ? { ...prev, bgImageUrl: base64 } as Contract : null);
                  try {
                    await fetch(`/api/contracts/${contractId}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ bgImageUrl: base64 })
                    });
                  } catch (err) {
                    console.error("Failed to update background", err);
                  }
                };
                reader.readAsDataURL(file);
              }
            }} 
          />
        </label>
      )}
      logoOverlay={viewerRole === "owner" && (
        <label className="absolute -top-3 -left-3 z-50 bg-blue-600 hover:bg-blue-500 text-white p-1.5 rounded-full cursor-pointer transition-all shadow-xl border-2 border-white">
          <Camera className="w-4 h-4" />
          <input 
            type="file" 
            accept="image/*" 
            className="hidden" 
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                const reader = new FileReader();
                reader.onloadend = async () => {
                  const base64 = reader.result as string;
                  setData(prev => prev ? { ...prev, companyLogoUrl: base64 } as Contract : null);
                  try {
                    await fetch(`/api/contracts/${contractId}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ companyLogoUrl: base64 })
                    });
                  } catch (err) {
                    console.error("Failed to update logo", err);
                  }
                };
                reader.readAsDataURL(file);
              }
            }} 
          />
        </label>
      )}
      headerActions={
        <Link
          href={`/dashboard/mycontracts/negotiate/${encodeURIComponent(contractId)}/negotiate`}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 transition-all shadow-md shadow-blue-200"
        >
          <History size={16} />
          Negotiate & Edit
        </Link>
      }
    />
  );
}
