"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area
} from "recharts";

interface AnalyticsSnapshot {
  totalRequests: number;
  researchRequests: number;
  generalRequests: number;
  failedRequests: number;
  avgLatencyMs: number;
  avgResearchLatencyMs: number;
  avgCandidatePublications: number;
  avgCandidateTrials: number;
  avgRankedPublications: number;
  avgRankedTrials: number;
  recentRoutes: Array<"general" | "research">;
  lastUpdatedAt: number;
  yearDistribution: Record<string, number>;
  authorDistribution: Record<string, number>;
}

const COLORS = ["#3b82f6", "#10b981", "#6366f1", "#f59e0b", "#ec4899"];

const StatCard = ({ label, value, hint, icon }: { label: string; value: string | number; hint?: string; icon?: string }) => (
  <div className="group relative rounded-2xl border border-white/5 bg-white/[0.02] p-6 transition-all hover:bg-white/[0.04] hover:border-blue-500/30 overflow-hidden">
    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-3xl">
      {icon || "📊"}
    </div>
    <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-gray-500 mb-1">{label}</p>
    <p className="text-3xl font-black text-white tracking-tight">{value}</p>
    {hint && <p className="mt-2 text-xs font-medium text-blue-400/80">{hint}</p>}
  </div>
);

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [currentSessionId, setCurrentSessionId] = useState<string>("");

  useEffect(() => {
    const fetchAnalytics = async () => {
      const savedSessionId = localStorage.getItem("curalink_sessionId") || "";
      setCurrentSessionId(savedSessionId);

      const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";
      try {
        const url = new URL(`${baseUrl}/api/chat/analytics`);
        if (savedSessionId) {
          url.searchParams.append("sessionId", savedSessionId);
        }

        const response = await fetch(url.toString(), { cache: 'no-store' });
        if (!response.ok) {
          setError(`Could not load analytics (HTTP ${response.status})`);
          return;
        }

        const json = await response.json();
        setData(json);
        setError("");
      } catch (err) {
        setError(`Could not reach backend analytics endpoint`);
      } finally {
        setIsLoading(false);
      }
    };

    fetchAnalytics();
    const timer = setInterval(fetchAnalytics, 10000); // 10s is plenty for persistent data
    return () => clearInterval(timer);
  }, []);

  const yearChartData = useMemo(() => {
    if (!data?.yearDistribution) return [];
    return Object.entries(data.yearDistribution)
      .map(([year, count]) => ({ year, count }))
      .sort((a, b) => parseInt(a.year) - parseInt(b.year));
  }, [data]);

  const authorRankData = useMemo(() => {
    if (!data?.authorDistribution) return [];
    return Object.entries(data.authorDistribution)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [data]);

  const selectionEfficiency = useMemo(() => {
    if (!data) return 0;
    const totalCandidate = (data.avgCandidatePublications || 0) + (data.avgCandidateTrials || 0);
    const totalRanked = (data.avgRankedPublications || 0) + (data.avgRankedTrials || 0);
    if (totalCandidate === 0) return 0;
    return Math.round((totalRanked / totalCandidate) * 100);
  }, [data]);

  return (
    <div className="min-h-screen bg-[#020617] text-slate-200 p-6 md:p-12 font-sans selection:bg-blue-500/30">
      <div className="max-w-7xl mx-auto">
        
        {/* Header Section */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 mb-12">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <span className="px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-[10px] font-bold text-blue-400 uppercase tracking-widest">
                System Telemetry
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Live Research Stream</span>
            </div>
            <h1 className="text-4xl font-black text-white tracking-tighter mb-2">
              CLINICAL EVIDENCE <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">ANALYTICS</span>
            </h1>
            <p className="text-slate-500 text-sm max-w-xl font-medium">
              Meta-analysis of retrieval depth, publication timelines, and investigator networks for session 
              <span className="text-blue-400 ml-2 font-mono text-xs">{currentSessionId || "Global"}</span>
            </p>
          </div>
          <Link href="/" className="group flex items-center gap-2 px-6 py-3 rounded-2xl bg-white/5 border border-white/10 hover:border-blue-500/40 hover:bg-white/10 transition-all font-bold text-sm">
            <span className="transition-transform group-hover:-translate-x-1">←</span> Back to Workspace
          </Link>
        </div>

        {error && (
          <div className="mb-8 rounded-2xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-400 flex items-center gap-3">
            <span className="text-lg">⚠️</span> {error}
          </div>
        )}

        {/* Global Key Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          <StatCard 
            label="Total Validated Results" 
            value={(data?.avgRankedPublications || 0) + (data?.avgRankedTrials || 0)} 
            hint="Scientific matches prioritized"
            icon="🔬"
          />
          <StatCard 
            label="Retrieval Depth" 
            value={(data?.avgCandidatePublications || 0) + (data?.avgCandidateTrials || 0)} 
            hint="Total studies screened"
            icon="🔎"
          />
          <StatCard 
            label="Selection Precision" 
            value={`${selectionEfficiency || 0}%`} 
            hint="Refinement ratio"
            icon="🎯"
          />
          <StatCard 
            label="Clinical Trials" 
            value={data?.avgRankedTrials || 0} 
            hint="Active recruiting studies"
            icon="🧪"
          />
        </div>

        {/* Primary Research Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Year Timeline */}
          <div className="lg:col-span-12 rounded-3xl border border-white/5 bg-slate-900/50 p-8 shadow-2xl backdrop-blur-sm">
            <div className="flex items-center justify-between mb-10">
              <div>
                <h3 className="text-lg font-bold text-white mb-1">Evidence Timeline</h3>
                <p className="text-slate-500 text-xs font-medium">Distribution of publications by year of release</p>
              </div>
              <div className="flex gap-2">
                <span className="w-3 h-3 rounded bg-blue-500"></span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Publication Volume</span>
              </div>
            </div>
            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearChartData}>
                  <defs>
                    <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis 
                    dataKey="year" 
                    stroke="#475569" 
                    fontSize={10} 
                    fontFamily="monospace"
                    tickLine={false} 
                    axisLine={false}
                    dy={10}
                  />
                  <YAxis 
                    stroke="#475569" 
                    fontSize={10} 
                    fontFamily="monospace"
                    tickLine={false} 
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.02)" }}
                    contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #334155", borderRadius: "12px", fontSize: "12px" }}
                  />
                  <Bar dataKey="count" fill="url(#barGradient)" radius={[6, 6, 0, 0]} barSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Author Network */}
          <div className="lg:col-span-7 rounded-3xl border border-white/5 bg-slate-900/50 p-8 shadow-2xl backdrop-blur-sm">
            <h3 className="text-lg font-bold text-white mb-6">Investigator Impact</h3>
            <div className="space-y-4">
              {authorRankData.length === 0 && <p className="text-slate-500 italic text-sm">Waiting for research metadata...</p>}
              {authorRankData.map((author, index) => (
                <div key={author.name} className="flex items-center gap-4 group">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-[10px] font-bold text-blue-400">
                    {index + 1}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-end mb-1">
                      <span className="text-sm font-bold text-slate-300 group-hover:text-white transition-colors">{author.name}</span>
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{author.count} Papers</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full transition-all duration-1000" 
                        style={{ width: `${(author.count / authorRankData[0].count) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pipeline Efficiency */}
          <div className="lg:col-span-5 rounded-3xl border border-white/5 bg-slate-900/50 p-8 shadow-2xl backdrop-blur-sm flex flex-col items-center justify-center text-center">
             <div className="w-48 h-48 relative mb-6">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: "Ranked", value: (data?.avgRankedPublications || 0) + (data?.avgRankedTrials || 0) },
                        { name: "Filtered", value: (data?.avgCandidatePublications || 0) + (data?.avgCandidateTrials || 1) }
                      ]}
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      <Cell fill="#3b82f6" />
                      <Cell fill="rgba(255,255,255,0.03)" />
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                   <p className="text-3xl font-black text-white">{selectionEfficiency}%</p>
                   <p className="text-[10px] font-bold text-slate-500 uppercase">Match</p>
                </div>
             </div>
             <h3 className="text-lg font-bold text-white mb-2">Evidence Match Ratio</h3>
             <p className="text-slate-500 text-sm max-w-[200px] leading-relaxed">
               Percentage of candidate studies that met the clinical ranking thresholds.
             </p>
          </div>

        </div>

        {/* Activity Log */}
        <div className="mt-8 p-6 rounded-3xl border border-white/5 bg-slate-900/50 flex flex-wrap items-center gap-6">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-[0.2em]">Live Session Stream:</p>
          <div className="flex -space-x-2">
             {data?.recentRoutes?.map((route, i) => (
                <div key={i} className={`w-3 h-3 rounded-full border-2 border-[#020617] ${route === 'research' ? 'bg-blue-500' : 'bg-emerald-500'}`} title={route}></div>
             ))}
          </div>
          <p className="text-[10px] font-bold text-slate-500 ml-auto uppercase tracking-tighter">
            {isLoading ? "Synchronizing..." : `LAST SYNC: ${data?.lastUpdatedAt ? new Date(data.lastUpdatedAt).toLocaleTimeString() : new Date().toLocaleTimeString()}`}
          </p>
        </div>

      </div>
    </div>
  );
}
