import React, { useState, useRef, useEffect } from 'react';
import { marked } from 'marked';

interface ReportModalProps {
  onClose: () => void;
  savedSources: { publications: any[], trials: any[] };
  diseaseContext: string;
}

export const ReportModal = ({ onClose, savedSources, diseaseContext }: ReportModalProps) => {
  const [reportHTML, setReportHTML] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [hasGenerated, setHasGenerated] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);

  const totalSources = savedSources.publications.length + savedSources.trials.length;

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";
      const response = await fetch(`${baseUrl}/api/chat/report/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ savedSources, diseaseContext })
      });
      if (response.ok) {
        const data = await response.json();
        const html = await marked.parse(data.report);
        setReportHTML(html);
        setHasGenerated(true);
      }
    } catch (e) {
      console.error(e);
      setReportHTML("<h2>Error generating report. Please try again.</h2>");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExportHTML = () => {
    if (!paperRef.current) return;
    const content = paperRef.current.innerHTML;

    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>CuraLink Report - ${diseaseContext}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: #f3f4f6; color: #111827; line-height: 1.6; padding: 40px; }
            .paper { max-width: 850px; margin: 40px auto; background: white; padding: 60px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.1); border-radius: 4px; }
            
            /* Header & Metadata */
            .border-b-4 { border-bottom: 4px solid #000; padding-bottom: 25px; margin-bottom: 30px; }
            .flex { display: flex; justify-content: space-between; align-items: flex-start; }
            .text-right { text-align: right; }
            .text-4xl { font-size: 2.25rem; font-weight: 900; margin: 0; text-transform: uppercase; letter-spacing: -2px; }
            .text-sm { font-size: 14px; color: #1d4ed8; text-transform: uppercase; font-weight: 700; letter-spacing: 2px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; border-top: 1px solid #eee; border-bottom: 1px solid #eee; padding: 20px 0; margin-top: 30px; }
            
            /* Typography */
            h1, h2, h3 { color: #1e3a8a; }
            h2 { color: #059669; font-size: 1.5rem; margin-top: 40px; background: #f0fdf4; display: inline-block; padding: 4px 12px; border-radius: 4px; }
            
            /* Tables */
            table { width: 100%; border-collapse: collapse; margin: 30px 0; }
            th, td { border: 1px solid #e5e7eb; padding: 12px; text-align: left; font-size: 14px; }
            th { background: #f9fafb; font-weight: bold; text-transform: uppercase; color: #6b7280; font-size: 12px; }
            tr:nth-child(even) { background: #fbfbfb; }

            /* Footer */
            .mt-24 { margin-top: 60px; padding-top: 20px; border-top: 1px solid #eee; }
            .opacity-40 { opacity: 0.6; }
            .text-gray-500 { color: #6b7280; font-size: 11px; font-style: italic; }
            .uppercase { text-transform: uppercase; }
          </style>
        </head>
        <body>
          <div class="paper">${content}</div>
        </body>
      </html>
    `;

    const blob = new Blob([fullHtml], { type: 'text/html' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CuraLink_Medical_Report_${diseaseContext.replace(/\s+/g, '_')}.html`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
      <div className="bg-[#0b0f1a] border border-blue-500/20 w-full max-w-6xl h-[92vh] rounded-3xl shadow-[0_0_50px_rgba(0,0,0,0.5)] flex flex-col overflow-hidden">

        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-white/5 bg-black/40">
          <div className="flex items-center gap-4">
            <h2 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400 flex items-center gap-2">
              <span className="text-2xl">⚡</span> AI Powered Report Generator
            </h2>
            {hasGenerated && (
              <button
                onClick={() => setIsEditing(!isEditing)}
                className={`text-xs px-4 py-2 rounded-full font-bold transition-all cursor-pointer ${isEditing ? 'bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]' : 'bg-white/5 text-blue-400 hover:bg-white/10 border border-blue-500/20'
                  }`}
              >
                {isEditing ? '✓ Lock & Save' : '✎ Edit Report'}
              </button>
            )}
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors p-2 cursor-pointer">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto bg-gray-950 p-6 md:p-12 lg:p-16">
          {!hasGenerated && !isGenerating ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-emerald-500 rounded-3xl flex items-center justify-center mb-8 text-3xl shadow-xl">
                📑
              </div>
              <h3 className="text-2xl font-bold text-white mb-3">Begin Systematic Synthesis</h3>
              <p className="text-gray-400 max-w-md mb-10 leading-relaxed">
                Connect your saved clinical insights into a structured medical document using our high-fidelity generation engine.
              </p>
              <button
                onClick={handleGenerate}
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 px-10 rounded-2xl shadow-2xl transition-all transform hover:scale-105 active:scale-95 border border-blue-400/30 cursor-pointer"
              >
                Generate Professional Report
              </button>
            </div>
          ) : isGenerating ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="relative mb-8">
                <div className="w-16 h-16 border-4 border-blue-500/20 rounded-full animate-spin"></div>
                <div className="w-16 h-16 border-4 border-blue-400 border-t-transparent rounded-full animate-spin absolute inset-0"></div>
              </div>
              <p className="text-blue-400 font-bold text-lg animate-pulse tracking-widest uppercase">Synthesizing clinical report...</p>
            </div>
          ) : (
            <div className="max-w-[850px] mx-auto group">
              <div ref={paperRef} className="printable-report-area clinical-report-theme min-h-[11in] shadow-[0_0_100px_rgba(0,0,0,0.5)] bg-white relative transition-all duration-500">

                {/* Clinical Header */}
                <div className="border-b-4 border-black pb-10 mb-12">
                  <div className="flex justify-between items-start">
                    <div>
                      <h1 className="text-4xl font-black uppercase tracking-tighter text-black m-0 !border-none !p-0">MEDICAL RESEARCH SUMMARY</h1>
                      <p className="text-sm font-bold text-blue-700 mt-3 uppercase tracking-[0.3em] opacity-80">Autonomous Evidence Synthesis</p>
                    </div>
                    <div className="text-right">
                      <div className="bg-black text-white px-4 py-1.5 text-[10px] font-black uppercase tracking-[0.2em] mb-4">CONFIDENTIAL • ARCHIVE</div>
                      <p className="text-[10px] font-bold text-black uppercase opacity-60">ID: CURA-{Math.random().toString(36).substring(2, 9).toUpperCase()}</p>
                      <p className="text-[10px] text-gray-500 font-black mt-2 uppercase italic">{new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
                    </div>
                  </div>

                  <div className="mt-12 grid grid-cols-2 gap-16 py-8 border-y-2 border-gray-100">
                    <div className="space-y-2">
                      <span className="block text-[10px] uppercase font-black text-blue-600 tracking-widest mb-1">Disease Target</span>
                      <span className="text-2xl font-black text-gray-900 leading-tight">{diseaseContext}</span>
                    </div>
                    <div className="space-y-2">
                      <span className="block text-[10px] uppercase font-black text-emerald-600 tracking-widest mb-1">Source Volume</span>
                      <span className="text-2xl font-black text-gray-900 leading-tight">{totalSources} Validated Records</span>
                    </div>
                  </div>
                </div>

                {/* The Unified Editor Area */}
                <div
                  ref={editorRef}
                  contentEditable={isEditing}
                  // Seed the content initially and keep it stable during edits
                  dangerouslySetInnerHTML={{ __html: reportHTML }}
                  // Sync changes only on Blur to avoid cursor jumps during active typing
                  onBlur={() => {
                    if (isEditing && editorRef.current) {
                      setReportHTML(editorRef.current.innerHTML);
                    }
                  }}
                  className={`prose max-w-none prose-slate outline-none clinical-report-content px-2 
                    ${isEditing ? 'cursor-text min-h-[60vh] bg-blue-50/10' : ''}
                    prose-h2:!text-emerald-700 prose-table:border prose-table:border-gray-200 
                    prose-th:bg-gray-50 prose-th:text-gray-600 prose-td:border-t prose-td:border-gray-100`}
                  spellCheck={false}
                  suppressContentEditableWarning={true}
                />

                {/* Professional Footer */}
                <div className="mt-24 pt-10 border-t-2 border-gray-100 flex gap-8 items-start opacity-40">
                  <div className="w-12 h-12 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-center flex-shrink-0 text-gray-400 font-black text-2xl">C</div>
                  <p className="text-[10px] text-gray-500 italic leading-relaxed uppercase tracking-tight font-bold">
                    CURALINK DISCLAIMER: This document represents an automated synthesis of peer-reviewed clinical data and records.
                    Generated content must be reviewed by qualified medical personnel.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {hasGenerated && (
          <div className="p-8 border-t border-white/5 bg-black/60 flex flex-col md:flex-row gap-6 justify-end items-center px-12">
            <div className="flex-1 flex items-center text-[10px] uppercase tracking-widest text-gray-500 font-bold italic">
              {isEditing ? '⚡ Editor Active • Lock to save changes before download' : '🔒 Content Locked • Ready for local archival'}
            </div>
            <button
              onClick={handleExportHTML}
              className="w-full md:w-auto px-10 py-4 bg-gradient-to-r from-blue-600 to-emerald-600 text-white rounded-2xl shadow-[0_0_20px_rgba(59,130,246,0.2)] hover:shadow-blue-500/30 transition-all transform hover:scale-[1.03] active:scale-95 font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 border border-white/10 cursor-pointer"
            >
              <span>💾</span> Download Report
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
