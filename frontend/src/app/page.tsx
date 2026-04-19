"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ChatFeed } from "../components/Chat/ChatFeed";
import { ChatInput } from "../components/Chat/ChatInput";
import { ReportModal } from "../components/Report/ReportModal";
import { Message } from "../types/chat";

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [sessionId, setSessionId] = useState<string>("");
  const [sessions, setSessions] = useState<any[]>([]);

  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string>("");
  const [explicitDisease, setExplicitDisease] = useState<string>("");
  const [explicitLocation, setExplicitLocation] = useState<string>("");
  const [isConfigOpen, setIsConfigOpen] = useState<boolean>(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [savedSources, setSavedSources] = useState<{ publications: any[], trials: any[] }>({ publications: [], trials: [] });

  const userId = "hackathon_user";

  const fetchSessions = async () => {
    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";
      const response = await fetch(`${baseUrl}/api/chat/sessions/${userId}`);
      const data = await response.json();
      if (Array.isArray(data)) {
        setSessions(data);
      } else {
        console.error("Sessions response is not an array:", data);
        setSessions([]);
      }
    } catch (error) {
      console.error("Error fetching sessions:", error);
      setSessions([]);
    }
  };

  const handleRename = async (sId: string) => {
    if (!editingTitle.trim() || editingTitle.length > 50) return;

    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";
      await fetch(`${baseUrl}/api/chat/sessions/${userId}/${sId}/title`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editingTitle })
      });
      setEditingSessionId(null);
      fetchSessions();
    } catch (error) {
      console.error("Error renaming session:", error);
    }
  };

  const startNewChat = () => {
    const newId = Math.random().toString(36).substring(7);
    setSessionId(newId);
    setMessages([]);
    setExplicitDisease("");
    setExplicitLocation("");
    setSavedSources({ publications: [], trials: [] });
    localStorage.setItem("curalink_sessionId", newId);
  };

  const loadSession = async (sId: string) => {
    if (editingSessionId === sId) return; // Don't interrupt editing
    setMessages([{ id: "loading", role: "assistant", content: "", isLoading: true, loadingType: "session" }]);
    setSessionId(sId);
    localStorage.setItem("curalink_sessionId", sId);
    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";
      const response = await fetch(`${baseUrl}/api/chat/sessions/${userId}/${sId}`);

      if (!response.ok) {
        if (response.status === 404) {
          console.warn("Session not found, starting over.");
          startNewChat();
          return;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      if (data && Array.isArray(data.messages)) {
        setMessages(data.messages.map((m: any, index: number) => ({
          id: index.toString(),
          role: m.role,
          content: m.content,
          sources: m.sources
        })));
        if (data.brain) {
          setExplicitDisease(data.brain.disease || "");
          setExplicitLocation(data.brain.location || "");
        } else {
          setExplicitDisease("");
          setExplicitLocation("");
        }

        if (data.savedSources) {
          setSavedSources(data.savedSources);
        } else {
          setSavedSources({ publications: [], trials: [] });
        }
      } else if (Array.isArray(data)) {
        // Fallback for ongoing backwards compat during rollouts
        setMessages(data.map((m: any, index: number) => ({
          id: index.toString(),
          role: m.role,
          content: m.content,
          sources: m.sources
        })));
        setExplicitDisease("");
        setExplicitLocation("");
        setSavedSources({ publications: [], trials: [] });
      } else {
        console.error("Session history response is unsupported:", data);
        startNewChat();
      }
    } catch (error) {
      console.error("Error loading session:", error);
      startNewChat();
    }
  };

  useEffect(() => {
    const savedSessionId = localStorage.getItem("curalink_sessionId");
    if (savedSessionId) {
      loadSession(savedSessionId);
    } else {
      startNewChat();
    }
    fetchSessions();
  }, []);

  const handleToggleSource = async (type: 'publications' | 'trials', sourceItem: any, action: 'add' | 'remove') => {
    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";
      const response = await fetch(`${baseUrl}/api/chat/sessions/${userId}/${sessionId}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, sourceItem, action })
      });
      if (response.ok) {
        const data = await response.json();
        if (data.savedSources) setSavedSources(data.savedSources);
      }
    } catch (e) {
      console.error("Failed to toggle source", e);
    }
  };

  const handleSendMessage = async (content: string) => {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const userMsg: Message = { id: Date.now().toString(), role: "user", content };
    const loadingMsg: Message = {
      id: (Date.now() + 1).toString(),
      role: "assistant",
      content: "",
      isLoading: true,
      loadingType: "response",
      requestId
    };

    setMessages((prev) => [...prev, userMsg, loadingMsg]);

    const statusPoller = setInterval(async () => {
      try {
        const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";
        const statusResponse = await fetch(`${baseUrl}/api/chat/status/${requestId}`);
        if (!statusResponse.ok) return;
        const status = await statusResponse.json();

        setMessages((prev) =>
          prev.map((msg) => (msg.id === loadingMsg.id ? { ...msg, workflowStatus: status } : msg))
        );
      } catch {
        // silent polling failure; main request still controls final state
      }
    }, 700);

    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          userId,
          query: content,
          requestId,
          explicitDisease: explicitDisease.trim() || undefined,
          explicitLocation: explicitLocation.trim() || undefined
        })
      });

      const data = await response.json();
      clearInterval(statusPoller);

      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id === loadingMsg.id) {
            return {
              ...msg,
              content: data.answer || "I'm sorry, I couldn't generate a response.",
              isLoading: false,
              sources: data.sources,
              workflowStatus: {
                phase: "completed",
                phaseLabel: "Completed and backend-validated",
                validatedByBackend: true,
                candidatePublications: data?.sources?.publications?.length || 0,
                candidateTrials: data?.sources?.trials?.length || 0,
                rankedPublications: data?.sources?.publications?.length || 0,
                rankedTrials: data?.sources?.trials?.length || 0,
                updatedAt: Date.now()
              }
            };
          }
          return msg;
        })
      );

      // Update UI with explicit backend-validated brain locks
      if (data.brain) {
        setExplicitDisease(data.brain.disease || "");
        setExplicitLocation(data.brain.location || "");
      }

      fetchSessions(); // Refresh sidebar
    } catch (error) {
      clearInterval(statusPoller);
      console.error("Chat error:", error);
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id === loadingMsg.id) {
            return {
              ...msg,
              content: "An error occurred. Please try again.",
              isLoading: false,
              workflowStatus: {
                phase: "failed",
                phaseLabel: "Backend processing failed",
                validatedByBackend: false,
                candidatePublications: 0,
                candidateTrials: 0,
                rankedPublications: 0,
                rankedTrials: 0,
                updatedAt: Date.now()
              }
            };
          }
          return msg;
        })
      );
    }
  };

  return (
    <div className="flex h-screen max-h-screen bg-[#050505] text-white overflow-hidden">
      {/* Sidebar - Hover to Expand */}
      <aside
        onMouseEnter={() => setIsSidebarOpen(true)}
        onMouseLeave={() => setIsSidebarOpen(false)}
        className={`relative border-r border-white/5 bg-black/40 backdrop-blur-xl flex flex-col transition-all duration-500 ease-in-out z-30 ${isSidebarOpen ? 'w-72' : 'w-24'}`}
      >
        <div className={`p-6 border-b border-white/5 flex items-center justify-center transition-all ${isSidebarOpen ? 'justify-between' : 'justify-center'}`}>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex-shrink-0 flex items-center justify-center shadow-[0_0_15px_rgba(59,130,246,0.5)]">
              <span className="text-sm font-bold tracking-tighter text-white">CL</span>
            </div>
            {isSidebarOpen && (
              <h1 className="text-lg font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-blue-200 uppercase tracking-tighter animate-in fade-in duration-500">
                Cura Link
              </h1>
            )}
          </div>
        </div>

        <div className={`flex flex-col flex-1 overflow-hidden transition-all duration-500`}>
          <div className="tooltip-wrapper">
            <button
              onClick={startNewChat}
              className={`mx-auto mt-6 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all flex items-center justify-center group cursor-pointer ${isSidebarOpen ? 'w-[calc(100%-32px)] p-3 gap-2' : 'w-12 h-12'}`}
            >
              <span className="text-xl font-medium text-blue-400 group-hover:text-blue-300 pointer-events-none">+</span>
              {isSidebarOpen && <span className="text-sm font-medium text-blue-400 group-hover:text-blue-300 pointer-events-none whitespace-nowrap">New Research Chat</span>}
            </button>
            {!isSidebarOpen && <span className="tooltip-box !left-full !ml-4 !bottom-auto !top-0">New Research Chat</span>}
          </div>

          <div className={`flex-1 overflow-y-auto mt-4 px-3 space-y-2 transition-opacity duration-500 ${isSidebarOpen ? 'opacity-100' : 'opacity-0 invisible'}`}>
            {sessions.map((s) => (
              <div
                key={s.sessionId}
                className={`group flex items-center p-2 rounded-xl transition-all border cursor-pointer ${sessionId === s.sessionId
                  ? 'bg-blue-500/10 border-blue-500/30 text-blue-100'
                  : 'border-transparent hover:bg-white/5 text-gray-400 hover:text-gray-200'
                  }`}
              >
                <div
                  className="flex-1 cursor-pointer overflow-hidden"
                  onClick={() => loadSession(s.sessionId)}
                >
                  {editingSessionId === s.sessionId ? (
                    <input
                      autoFocus
                      maxLength={50}
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onBlur={() => handleRename(s.sessionId)}
                      onKeyDown={(e) => e.key === "Enter" && handleRename(s.sessionId)}
                      className="bg-black/60 border border-blue-500/50 rounded px-2 py-1 text-xs w-full outline-none text-white focus:ring-1 focus:ring-blue-500"
                    />
                  ) : (
                    <div className="text-xs font-semibold truncate px-1">
                      {s.title}
                    </div>
                  )}
                  <div className="px-1 mt-0.5 text-[9px] opacity-40">
                    {new Date(s.updatedAt).toLocaleDateString()}
                  </div>
                </div>

                {!editingSessionId && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingSessionId(s.sessionId);
                      setEditingTitle(s.title);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-white/10 rounded-lg transition-all"
                  >
                    <svg className="w-3 h-3 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col relative bg-transparent">
        <div className="absolute top-0 inset-x-0 h-40 bg-gradient-to-b from-blue-900/10 to-transparent pointer-events-none"></div>

        {/* Header */}
        <header className="flex-none p-6 border-b border-white/5 backdrop-blur-md flex flex-col gap-4 relative z-10">
          <div className="flex items-center justify-between w-full">
            <div className="text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/20 shadow-[0_0_10px_rgba(59,130,246,0.2)]">
              AI Medical Research Assistant
            </div>
            <div className="flex items-center gap-2">
              {/* Dashboard Icon */}
              <div className="tooltip-wrapper">
                <Link
                  href="/analytics"
                  className="p-2 rounded-lg bg-white/5 border border-white/10 text-cyan-400 hover:bg-cyan-500/10 hover:border-cyan-500/30 transition-all"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </Link>
                <span className="tooltip-box">View Analytics</span>
              </div>

              {/* Generate Report Button */}
              {(savedSources.publications.length > 0 || savedSources.trials.length > 0) && (
                <button
                  onClick={() => setIsReportModalOpen(true)}
                  className="mx-2 bg-gradient-to-r from-emerald-600 to-teal-700 text-white text-[10px] font-bold uppercase tracking-[0.15em] px-4 py-2 rounded-lg shadow-lg shadow-emerald-900/20 hover:scale-[1.02] hover:shadow-emerald-500/30 transition-all border border-emerald-400/30 flex items-center gap-2 cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Create AI Report
                  <span className="bg-emerald-400/20 px-1.5 py-0.5 rounded text-[8px] border border-emerald-400/20">
                    {savedSources.publications.length + savedSources.trials.length}
                  </span>
                </button>
              )}

              {/* Settings/Config Icon */}
              <div className="tooltip-wrapper">
                <button
                  onClick={() => setIsConfigOpen(!isConfigOpen)}
                  className={`p-2 rounded-lg transition-all border flex items-center justify-center ${isConfigOpen || explicitDisease || explicitLocation
                    ? 'bg-blue-500/20 border-blue-400/50 text-blue-200'
                    : 'bg-white/5 border-white/10 text-gray-400 hover:bg-white/10 hover:text-gray-200'
                    }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                  </svg>
                  {(explicitDisease || explicitLocation) && (
                    <span className="w-2 h-2 rounded-full bg-blue-400 absolute -top-0.5 -right-0.5 animate-pulse"></span>
                  )}
                </button>
                <span className="tooltip-box">Session Config</span>
              </div>

              <div className="text-[10px] uppercase tracking-widest text-white/20 font-bold ml-1">
                ID: {sessionId}
              </div>
            </div>
          </div>

          {/* Expanded Config Tab */}
          {isConfigOpen && (
            <div className="mt-2 p-4 bg-black/40 border border-blue-500/20 rounded-xl flex flex-wrap gap-4 items-end animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex-1 min-w-[200px]">
                <label className="text-[10px] text-blue-400 uppercase tracking-widest font-bold pl-1 flex items-center gap-2 mb-1.5">
                  Disease
                  <span className="opacity-50 font-normal lowercase tracking-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g., Lung Cancer"
                  value={explicitDisease}
                  onChange={(e) => setExplicitDisease(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 transition-all shadow-inner"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className="text-[10px] text-blue-400 uppercase tracking-widest font-bold pl-1 flex items-center gap-2 mb-1.5">
                  Location
                  <span className="opacity-50 font-normal lowercase tracking-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g., Delhi"
                  value={explicitLocation}
                  onChange={(e) => setExplicitLocation(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 transition-all shadow-inner"
                />
              </div>
            </div>
          )}
        </header>

        {/* Main Chat Area */}
        <main className="flex-1 min-w-0 overflow-hidden flex flex-col relative z-0 max-w-5xl mx-auto w-full">
          <ChatFeed
            messages={messages}
            savedSources={savedSources}
            onToggleSource={handleToggleSource}
          />

        </main>

        {/* Input Area */}
        <div className="flex-none p-4 pb-6 md:p-8 md:pb-8 relative z-10 z-20 print:hidden">
          <div className="max-w-4xl mx-auto w-full">
            <ChatInput onSend={handleSendMessage} disabled={messages[messages.length - 1]?.isLoading} />
          </div>
        </div>

        {/* Report Modal overlay */}
        {isReportModalOpen && (
          <ReportModal
            onClose={() => setIsReportModalOpen(false)}
            savedSources={savedSources}
            diseaseContext={explicitDisease || "Medical Context"}
          />
        )}
      </div>
    </div>
  );
}
