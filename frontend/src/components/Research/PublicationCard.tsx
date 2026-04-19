import React from 'react';

interface Publication {
  title: string;
  abstract: string;
  authors: string;
  year: string;
  url: string;
  source: string;
}

export const PublicationCard = ({ pub, isSaved, onToggleSave }: { pub: Publication, isSaved?: boolean, onToggleSave?: () => void }) => {
  return (
    <div className={`backdrop-blur-md border rounded-xl p-5 mb-4 shadow-xl transition-all duration-300 ${isSaved ? 'bg-blue-900/20 border-blue-400/50 scale-[1.01]' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}>
      <div className="flex justify-between items-start mb-2">
        <h3 className="text-lg font-semibold text-blue-200">{pub.title}</h3>
        <span className="text-xs bg-blue-900/50 text-blue-200 px-2 py-1 rounded-full border border-blue-500/30 whitespace-nowrap ml-3">
          {pub.source}
        </span>
      </div>
      <p className="text-sm text-gray-400 mb-3 font-medium">
        {pub.authors} &bull; {pub.year}
      </p>
      <p className="text-sm text-gray-300 line-clamp-3 mb-4">{pub.abstract}</p>
      
      <div className="flex items-center justify-between mt-4">
        {pub.url && (
          <a 
            href={pub.url.startsWith('http') ? pub.url : `https://doi.org/${pub.url}`}
            target="_blank" 
            rel="noopener noreferrer"
            className="text-sm text-cyan-400 hover:text-cyan-300 flex items-center gap-1 group"
          >
            Read Full Source
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </a>
        )}
        <button
          onClick={onToggleSave}
          className={`text-[10px] uppercase tracking-widest px-3 py-1.5 rounded-md transition-all border flex items-center gap-2 ${
            isSaved
              ? 'bg-blue-500/20 border-blue-400/50 text-blue-200 shadow-[0_0_8px_rgba(59,130,246,0.5)]'
              : 'bg-white/5 border-white/10 text-gray-400 hover:bg-white/10 hover:text-gray-200'
          }`}
        >
          {isSaved ? '★ Saved to Report' : '☆ Save to Report'}
        </button>
      </div>
    </div>
  );
};
