import React from 'react';

interface Trial {
  title: string;
  recruitingStatus: string;
  eligibility: string;
  location: string;
  url: string;
}

export const ClinicalTrialCard = ({ trial, isSaved, onToggleSave }: { trial: Trial, isSaved?: boolean, onToggleSave?: () => void }) => {
  const isRecruiting = trial.recruitingStatus.toUpperCase() === 'RECRUITING';
  
  return (
    <div className={`backdrop-blur-md border rounded-xl p-5 mb-4 shadow-xl transition-all duration-300 ${isSaved ? 'bg-emerald-900/20 border-emerald-400/50 scale-[1.01]' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}>
      <div className="flex justify-between items-start mb-2">
        <h3 className="text-lg font-semibold text-emerald-200 pr-4">{trial.title}</h3>
        <span className={`text-xs px-2 py-1 rounded-full border whitespace-nowrap ${
          isRecruiting 
            ? 'bg-emerald-900/50 text-emerald-200 border-emerald-500/30' 
            : 'bg-gray-800 text-gray-300 border-gray-600'
        }`}>
          {trial.recruitingStatus}
        </span>
      </div>
      
      <div className="flex flex-col gap-2 mt-3 mb-4">
        <div className="text-sm flex gap-2">
          <span className="text-gray-400 font-medium min-w-20">Location:</span>
          <span className="text-gray-200">{trial.location}</span>
        </div>
        <div className="text-sm flex gap-2">
          <span className="text-gray-400 font-medium min-w-20">Eligibility:</span>
          <span className="text-gray-300 line-clamp-2">{trial.eligibility}</span>
        </div>
      </div>
      
      <div className="flex items-center justify-between mt-4">
        {trial.url && (
          <a 
            href={trial.url}
            target="_blank" 
            rel="noopener noreferrer"
            className="text-sm text-emerald-400 hover:text-emerald-300 flex items-center gap-1 group w-fit"
          >
            View Trial Details
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </a>
        )}
        <button
          onClick={onToggleSave}
          className={`text-[10px] uppercase tracking-widest px-3 py-1.5 rounded-md transition-all border flex items-center gap-2 ${
            isSaved
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
              : 'bg-white/5 border-white/10 text-gray-400 hover:bg-white/10 hover:text-gray-200'
          }`}
        >
          {isSaved ? '★ Saved to Report' : '☆ Save to Report'}
        </button>
      </div>
    </div>
  );
};
