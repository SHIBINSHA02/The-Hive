"use client";

import { useEffect, useState } from "react";
import { useParams, usePathname } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Plus, Send, MessageSquare } from "lucide-react";
import { PageShell, btnInk, btnLine, chip, fillMin, focusRing, pageTitle } from "./ui";
import type { ConversationType, ConversationThread } from "@/types/conversation";

export default function ContractConversationPage() {
  const params = useParams();
  const pathname = usePathname();
  
  // Handle both [contractname] and [id] parameter names
  const idValue = params.contractname || params.id;
  const contractId = decodeURIComponent(idValue as string);

  // Determine back link base
  // Extract the status segment from the pathname, e.g. /dashboard/mycontracts/draft/:id/conversation → draft
  const mycontractsMatch = pathname.match(/\/dashboard\/mycontracts\/([^/]+)\//);
  const statusSegment = mycontractsMatch ? mycontractsMatch[1] : null;
  const backPath = statusSegment
    ? `/dashboard/mycontracts/${statusSegment}/${encodeURIComponent(contractId)}`
    : `/dashboard/mycontracts`;

  const [conversation, setConversation] = useState<ConversationType | null>(null);
  const [viewerInfo, setViewerInfo] = useState<{ role: string; senderProfileId: string } | null>(null);
  const [contractTitle, setContractTitle] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [newSubject, setNewSubject] = useState("");
  const [showNewThread, setShowNewThread] = useState(false);
  const [replyMessage, setReplyMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // For real-time "Undo" button visibility updates
  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTick(t => t + 1), 30000); 
    return () => clearInterval(interval);
  }, []);

  const selectedThread = conversation?.threads?.find(
    (t) => t._id === selectedThreadId
  ) ?? null;

  const fetchConversation = async () => {
    try {
      const res = await fetch(`/api/contracts/${contractId}/conversation`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.details || errJson.error || "Failed to load conversation");
      }
      const data = await res.json();
      setConversation(data);
      setViewerInfo({
        role: data.viewerRole,
        senderProfileId: data.viewerProfileId
      });
      if (data.threads?.length && !selectedThreadId)
        setSelectedThreadId(data.threads[0]._id);
    } catch (e) {
      if (e instanceof Error) {
        setError(e.message);
      } else {
        setError("Something went wrong loading conversation");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!contractId) return;
    fetchConversation();
  }, [contractId]);

  useEffect(() => {
    if (!contractId) return;
    fetch(`/api/contracts/${contractId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => json?.contract?.contractTitle && setContractTitle(json.contract.contractTitle))
      .catch(() => {});
  }, [contractId]);

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    const subject = newSubject.trim();
    if (!subject || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/contracts/${contractId}/conversation/threads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject }),
      });
      if (!res.ok) throw new Error("Failed to create thread");
      const data = await res.json();
      setConversation(data);
      setViewerInfo({
        role: data.viewerRole,
        senderProfileId: data.viewerProfileId
      });
      const newThread = data.threads?.find((t: ConversationThread) => t.subject === subject);
      if (newThread) setSelectedThreadId(newThread._id);
      setNewSubject("");
      setShowNewThread(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create thread");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = replyMessage.trim();
    if (!msg || !selectedThreadId || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/contracts/${contractId}/conversation/threads/${selectedThreadId}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: msg }),
        }
      );
      if (!res.ok) throw new Error("Failed to send message");
      const data = await res.json();
      setConversation(data);
      setViewerInfo({
        role: data.viewerRole,
        senderProfileId: data.viewerProfileId
      });
      setReplyMessage("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send message");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUndoMessage = async (messageId: string) => {
    if (!selectedThreadId || submitting) return;
    if (!confirm("Are you sure you want to undo this message?")) return;
    
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/contracts/${contractId}/conversation/threads/${selectedThreadId}/messages/${messageId}`,
        {
          method: "DELETE",
        }
      );
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || "Failed to undo message");
      }
      const data = await res.json();
      setConversation(data);
      setViewerInfo({
        role: data.viewerRole,
        senderProfileId: data.viewerProfileId
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to undo message");
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (dateStr?: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: 'numeric',
        hour12: true
    }).format(date);
  };

  type Message = NonNullable<ConversationThread["messages"]>[number];
  const isMine = (msg: Message) => !!viewerInfo && msg.senderId === viewerInfo.senderProfileId;

  const canUndo = (msg: Message) => {
    if (!msg.createdAt || !isMine(msg)) return false;
    const diff = Date.now() - new Date(msg.createdAt).getTime();
    return diff < 120 * 1000; // 2 minutes
  };

  const roleName = (role?: string) =>
    role === "owner" ? "Owner" : role === "partyB" ? "Party B" : role ? role.charAt(0).toUpperCase() + role.slice(1) : "";

  const backLink = (
    <Link
      href={backPath}
      className={`inline-flex items-center gap-2 rounded-full text-sm font-medium text-hv-sub transition-colors hover:text-hv-ink ${focusRing}`}
    >
      <ArrowLeft className="size-4" />
      Back to contract
    </Link>
  );

  const inputCls =
    "w-full rounded-full bg-hv-chip px-4 py-2.5 text-[15px] text-hv-ink outline-none placeholder:text-hv-muted focus:bg-white focus:outline-2 focus:outline-hv-brand";

  if (loading)
    return (
      <PageShell fill>
        <div className="animate-pulse space-y-8 xl:flex xl:min-h-0 xl:flex-1 xl:flex-col" aria-busy="true">
          <div className="h-12 w-72 rounded-xl bg-hv-card" />
          <div className={`h-[36rem] rounded-[1.75rem] bg-hv-card xl:h-auto xl:flex-1 ${fillMin}`} />
        </div>
      </PageShell>
    );

  if (error && !conversation)
    return (
      <PageShell>
        {backLink}
        <div className="rounded-[1.75rem] bg-hv-card p-6 text-[15px] text-hv-red">{error}</div>
      </PageShell>
    );

  const threads = conversation?.threads ?? [];

  return (
    <PageShell fill>
      <header className="space-y-6">
        {backLink}
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {contractTitle && <p className={chip}>{contractTitle}</p>}
            <h1 className={`mt-4 ${pageTitle}`}>Conversation</h1>
          </div>
          <button type="button" onClick={() => setShowNewThread(true)} className={btnInk}>
            <Plus className="size-4" />
            New thread
          </button>
        </div>
      </header>

      {error && <div className="rounded-[1.75rem] bg-hv-red-soft px-6 py-4 text-[15px] text-hv-red">{error}</div>}

      <div className={`grid h-[36rem] overflow-hidden rounded-[1.75rem] bg-hv-card md:grid-cols-[20rem_minmax(0,1fr)] xl:h-auto xl:min-h-0 xl:flex-1 ${fillMin}`}>
        {/* Threads */}
        <aside className="flex min-h-0 flex-col border-b border-hv-line md:border-b-0 md:border-r">
          <div className="px-5 pb-2 pt-5">
            <h2 className="text-lg font-medium tracking-[-0.02em] text-hv-ink">Threads</h2>
          </div>

          {showNewThread && (
            <form onSubmit={handleCreateThread} className="space-y-2 px-3 pb-3">
              <input
                type="text"
                autoFocus
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="Subject, e.g. Milestone 1 delivery"
                className={inputCls}
                required
              />
              <div className="flex gap-2">
                <button type="submit" disabled={submitting} className={`${btnInk} h-10! flex-1 px-4!`}>
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewThread(false);
                    setNewSubject("");
                  }}
                  className={`${btnLine} h-10! flex-1 px-4!`}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3">
            {threads.length ? (
              threads.map((thread, threadIndex) => {
                const selected = selectedThreadId === thread._id;
                const count = thread.messages?.length ?? 0;
                return (
                  <li key={thread._id ?? `thread-${threadIndex}`}>
                    <button
                      type="button"
                      onClick={() => setSelectedThreadId(thread._id)}
                      aria-current={selected}
                      className={`w-full rounded-2xl px-4 py-3 text-left transition-colors ${focusRing} ${
                        selected ? "bg-hv-ink text-white" : "text-hv-ink hover:bg-hv-chip"
                      }`}
                    >
                      <span className="block truncate text-[15px] font-medium">{thread.subject}</span>
                      <span className={`text-sm ${selected ? "text-white/60" : "text-hv-sub"}`}>
                        {count} message{count !== 1 ? "s" : ""}
                      </span>
                    </button>
                  </li>
                );
              })
            ) : (
              <li className="px-4 py-3 text-sm text-hv-sub">No threads yet.</li>
            )}
          </ul>
        </aside>

        {/* Messages */}
        <section className="flex min-h-0 min-w-0 flex-col">
          {selectedThread ? (
            <>
              <div className="border-b border-hv-line px-6 py-5">
                <h2 className="truncate text-lg font-medium tracking-[-0.02em] text-hv-ink">{selectedThread.subject}</h2>
              </div>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {selectedThread.messages?.length ? (
                  selectedThread.messages.map((msg, idx) => {
                    const system = msg.senderRole === "system";
                    const mine = isMine(msg);
                    return (
                      <div
                        key={msg._id ?? `msg-${idx}`}
                        className={`flex ${system ? "justify-center" : mine ? "justify-end" : "justify-start"}`}
                      >
                        {system ? (
                          <p className="rounded-full bg-hv-chip px-4 py-1.5 text-sm text-hv-sub">{msg.message}</p>
                        ) : (
                          <div className={`group max-w-[75%] ${mine ? "text-right" : ""}`}>
                            <p className="mb-1 text-xs text-hv-muted">
                              {mine ? "You" : roleName(msg.senderRole)} · {formatTime(msg.createdAt)}
                              {canUndo(msg) && (
                                <button
                                  type="button"
                                  onClick={() => handleUndoMessage(msg._id!)}
                                  className="ml-2 font-medium text-hv-brand hover:underline"
                                >
                                  Undo
                                </button>
                              )}
                            </p>
                            <p
                              className={`inline-block whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-left text-[15px] leading-relaxed ${
                                mine ? "bg-hv-brand text-white" : "bg-hv-chip text-hv-ink"
                              }`}
                            >
                              {msg.message}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <p className="text-sm text-hv-sub">No messages yet. Write the first one below.</p>
                )}
              </div>
              <form onSubmit={handleSendMessage} className="flex items-center gap-2 border-t border-hv-line p-4">
                <input
                  type="text"
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  placeholder="Write a message…"
                  className={inputCls}
                />
                <button
                  type="submit"
                  aria-label="Send"
                  disabled={submitting || !replyMessage.trim()}
                  className={`grid size-11 shrink-0 place-items-center rounded-full bg-hv-brand text-white transition-colors hover:bg-hv-brand-deep disabled:opacity-40 ${focusRing}`}
                >
                  <Send className="size-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <MessageSquare className="size-7 text-hv-muted" />
              <p className="mt-3 text-[15px] font-medium text-hv-ink">No thread selected</p>
              <p className="mt-1 text-sm text-hv-sub">Pick a thread, or start a new one.</p>
            </div>
          )}
        </section>
      </div>
    </PageShell>
  );
}
