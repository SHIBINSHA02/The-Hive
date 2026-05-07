"use client";

import { useEffect, useState, useRef } from "react";
import { Plus, Filter, LayoutGrid, List, Search, Bot, Send, X, Sparkles, Trash2 } from "lucide-react";
import ContractCard from "@/components/dashboard/ContractCard";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Link from "next/link";
import { Contract } from "@/types/contract";
import { useRouter } from "next/navigation";

const filterOptions = ["All Contracts", "Active", "Completed"];

export default function ContractPage() {
  const router = useRouter();
 
  const [activeFilter, setActiveFilter] = useState("All Contracts");
  const [searchQuery, setSearchQuery] = useState("");

  const [contracts, setContracts] = useState<Contract[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Chatbot State
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "bot"; text: string }[]>([
    { role: "bot", text: "Hi! I'm your Hive Assistant. I can search through all your contracts to answer questions about terms, totals, or deadlines across your entire portfolio." }
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isTyping]);

  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;

    const userMsg = chatInput;
    setChatInput("");
    setChatMessages(prev => [...prev, { role: "user", text: userMsg }]);
    setIsTyping(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        body: JSON.stringify({
          prompt: userMsg,
        }),
      });
      const result = await response.json();
      setChatMessages(prev => [...prev, { role: "bot", text: result.text }]);
    } catch (err) {
      setChatMessages(prev => [...prev, { role: "bot", text: "Error connecting to AI. Please try again." }]);
    } finally {
      setIsTyping(false);
    }
  };

  // Fetch contracts
  useEffect(() => {
    const fetchContracts = async () => {
      try {
        setLoading(true);
        const res = await fetch("/api/contracts");

        if (!res.ok) throw new Error("Failed to fetch contracts");

        const data = await res.json();
        setContracts(data);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Something went wrong";
        setError(message);
      } finally {
        setLoading(false);
      }
    };

    fetchContracts();
  }, []);
  
  const handleDeleteTerminated = async () => {
    if (!confirm("Are you sure you want to permanently delete all terminated contracts? This action cannot be undone.")) return;
    try {
      const res = await fetch("/api/contracts/terminated", { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete terminated contracts");
      
      // Refresh local state
      setContracts(prev => prev.filter(c => c.contractStatus !== "terminated"));
      alert("Successfully deleted terminated contracts");
    } catch (err: any) {
      alert(err.message || "Error deleting contracts");
    }
  };

  // Filter + Search
  const filteredContracts = contracts.filter((contract) => {
    const matchesSearch =
      contract.companyName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      contract.contractTitle?.toLowerCase().includes(searchQuery.toLowerCase());

    if (activeFilter === "Active")
      return matchesSearch && contract.contractStatus === "active";

    if (activeFilter === "Completed")
      return matchesSearch && contract.contractStatus === "completed";

    return matchesSearch;
  });

  // Categorized Groups
  const drafts = filteredContracts.filter(c => c.contractStatus === "draft");
  const inNegotiation = filteredContracts.filter(c => 
    ["sent_for_review", "in_negotiation", "locked"].includes(c.contractStatus)
  );
  const onProgress = filteredContracts.filter(c => c.contractStatus === "active");
  const terminated = filteredContracts.filter(c => c.contractStatus === "terminated");
  const completed = filteredContracts.filter(c => c.contractStatus === "completed");
  const otherDocuments = filteredContracts.filter(c => 
    !["draft", "sent_for_review", "in_negotiation", "locked", "active", "terminated", "completed"].includes(c.contractStatus)
  );

  const sections = [
    { title: "Draft Contracts", data: drafts, color: "text-blue-600" },
    { title: "In Negotiation", data: inNegotiation, color: "text-blue-600" },
    { title: "On Progress", data: onProgress, color: "text-blue-600" },
    { title: "Completed Contracts", data: completed, color: "text-blue-600" },
    { title: "Terminated Contracts", data: terminated, color: "text-blue-600" },
    { title: "Other Documents", data: otherDocuments, color: "text-blue-600" },
  ];

  // Loading State
  if (loading) {
    return (
      <div className="min-h-screen flex justify-center items-center text-lg text-blue-700">
        Loading contracts...
      </div>
    );
  }

  // Error State
  if (error) {
    return (
      <div className="min-h-screen flex justify-center items-center text-red-500 text-lg font-semibold">
        {error}
      </div>
    );
  }

  return (
    <div className="w-full bg-[#f5f8fc] px-3 sm:px-6 lg:px-10 py-4 sm:py-6 lg:py-8 rounded-4xl min-h-screen ">
      <div className="lg:mx-auto mx-0 max-w-7xl space-y-8">

        {/* ---------- HEADER ---------- */}
        <header className="flex flex-col gap-3 sm:gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-gray-900">
              Contract Management
            </h1>
            <p className="mt-1 sm:mt-2 text-base sm:text-lg text-blue-500">
              Streamline your business agreements with powerful tools.
            </p>
          </div>

          <blockquote className="border-l-4 border-black pl-3 sm:pl-4">
            <p className="font-serif text-sm sm:text-base lg:text-lg italic text-gray-700 leading-snug">
              &quot;A verbal contract isn&apos;t worth the paper it&apos;s written on.&quot;
            </p>
            <cite className="mt-1 block text-xs sm:text-sm text-blue-500 not-italic">
              — Samuel Goldwyn
            </cite>
          </blockquote>
        </header>

        {/* ---------- ACTIONS BAR ---------- */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

          {/* LEFT AREA */}
          <div className="flex flex-wrap items-center gap-3">

            {/* Create Button */}
            <button
             onClick={() => router.push("/dashboard/mycontracts/create-contract")}
              className="inline-flex items-center justify-center rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow hover:bg-black/90 transition-all duration-300"
            >
              <Plus className="mr-2 h-4 w-4" />
              Create Contract
            </button>

            {/* AI Assistant Button */}
            <button
              onClick={() => setIsChatOpen(true)}
              className="inline-flex items-center justify-center rounded-md bg-black px-4 py-2 text-sm font-medium text-white shadow hover:bg-gray-800 transition-all duration-300"
            >
              <Sparkles className="mr-2 h-4 w-4" />
              Ask AI Assistant
            </button>

            {/* Filters */}
            <div className="flex items-center gap-1 rounded-lg bg-gray-100 p-1 overflow-x-auto max-w-full">
              {filterOptions.map((filter) => (
                <button
                  key={filter}
                  onClick={() => setActiveFilter(filter)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-all duration-200 ${
                    activeFilter === filter
                      ? "bg-white text-black shadow-sm"
                      : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>

          {/* RIGHT AREA */}
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">

            {/* Search */}
            <div className="relative w-full sm:w-72 lg:w-80">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                placeholder="Search contracts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 pl-10 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-black focus:ring-offset-0"
              />
            </div>

            {/* View Toggle */}
            <div className="hidden sm:flex items-center gap-1 rounded-lg border border-gray-200 p-1">
              <button className="rounded-md bg-gray-100 p-2 text-black">
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button className="rounded-md p-2 text-gray-500 hover:text-black">
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ---------- CONTRACT SECTIONS ---------- */}
        <div className="space-y-12 min-h-[60vh]">
          {sections.map((section) => (
            section.data.length > 0 && (
              <div 
                key={section.title} 
                className="space-y-6 sm:space-y-8 bg-gradient-to-br from-blue-100 to-blue-50  backdrop-blur-[2px] border border-blue-300 rounded-3xl p-6 sm:p-10 shadow-sm transition-all duration-300 "
              >
                <div className="flex items-center gap-4">
                  <h2 className={`text-xl sm:text-22xl font-bold ${section.color}`}>
                    {section.title}
                  </h2>
                  <div className="h-px flex-1 bg-gray-200" />
                  {section.title === "Terminated Contracts" && (
                    <button
                      onClick={handleDeleteTerminated}
                      className="flex items-center gap-2 text-xs font-semibold text-red-600 hover:text-red-700 bg-white px-3 py-1.5 rounded-full border border-red-200 shadow-sm transition-all hover:bg-red-50"
                    >
                      <Trash2 size={14} />
                      Clear All
                    </button>
                  )}
                  <span className="text-sm font-medium text-gray-400 bg-white px-2 rounded-full border border-gray-300 shadow-sm">
                    {section.data.length}
                  </span>
                </div>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3">
                  {section.data.map((contract, index) => (
                    <div
                      key={contract._id}
                      className="animate-in fade-in slide-in-from-bottom-4 duration-500"
                      style={{ animationDelay: `${index * 80}ms` }}
                    >
                      <Link 
                        href={(() => {
                          const status = contract.contractStatus;
                          if (status === "draft") return `/dashboard/mycontracts/draft/${contract._id}`;
                          if (["sent_for_review", "in_negotiation", "locked"].includes(status)) 
                            return `/dashboard/mycontracts/negotiate/${contract._id}`;
                          if (status === "active") return `/dashboard/mycontracts/onprogress/${contract._id}`;
                          return `/dashboard/mycontracts/other/${contract._id}`;
                        })()}
                        className="block"
                      >
                        <ContractCard
                          id={contract._id}
                          companyName={contract.companyName}
                          companyLogo={contract.companyLogoUrl || ""}
                          title={contract.contractTitle}
                          description={contract.description || contract.summary || ""}
                          startDate={new Date(contract.startDate).toDateString()}
                          deadline={new Date(contract.deadline).toDateString()}
                          progress={contract.progress || 0}
                          backgroundImage={contract.bgImageUrl || ""}
                          viewerRole={contract.viewerRole}
                          counterpartyName={contract.counterpartyName}
                          status={contract.contractStatus}
                        />
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            )
          ))}
        </div>

        {/* ---------- EMPTY STATE ---------- */}
        {filteredContracts.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="rounded-full bg-gray-100 p-6">
              <Filter className="h-10 w-10 text-gray-400" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-gray-900">
              No contracts found
            </h3>
            <p className="mt-2 text-sm text-gray-500">
              Try adjusting your search or filters, or create a new contract.
            </p>

            <button
             onClick={() => router.push("/dashboard/mycontracts/create-contract")}
              className="mt-4 inline-flex items-center justify-center rounded-md bg-black px-4 py-2 text-sm font-medium text-white shadow hover:bg-black/90"
            >
              <Plus className="mr-2 h-4 w-4" />
              Create Contract
            </button>
          </div>
        )}
      </div>

      {isChatOpen && (
        <div className="fixed inset-y-0 right-0 w-full sm:w-96 bg-white shadow-2xl z-50 flex flex-col border-l border-gray-200 animate-in slide-in-from-right duration-300">
          <div className="p-4 border-b flex items-center justify-between bg-gray-50">
            <div className="flex items-center gap-2 text-blue-600">
              <Bot size={20} />
              <span className="font-bold">Hive AI</span>
            </div>
            <button onClick={() => setIsChatOpen(false)} className="p-1 hover:bg-gray-200 rounded-full">
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {chatMessages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] px-4 py-2 rounded-2xl text-sm shadow-sm ${m.role === "user" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-800"
                  }`}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown>
                </div>
              </div>
            ))}
            {isTyping && <div className="text-xs text-gray-400 animate-pulse">Assistant is thinking...</div>}
            <div ref={chatEndRef} />
          </div>

          <div className="p-4 border-t bg-white">
            <div className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
                placeholder="Ask about your contracts..."
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button 
                onClick={handleSendMessage} 
                disabled={isTyping || !chatInput.trim()} 
                className="bg-blue-600 text-white p-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}