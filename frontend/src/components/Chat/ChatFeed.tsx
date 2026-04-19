import React, { useRef, useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { PublicationCard } from '../Research/PublicationCard';
import { ClinicalTrialCard } from '../Research/ClinicalTrialCard';
import { Message } from '../../types/chat';

const normalizeMarkdownContent = (content: string) => {
  if (!content) return '';

  let normalized = content.trim();

  // Some model/providers return escaped newlines/tabs as literal characters.
  normalized = normalized
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '  ');

  // Remove wrapping markdown fences when the full answer is wrapped.
  if (normalized.startsWith('```') && normalized.endsWith('```')) {
    normalized = normalized
      .replace(/^```[a-zA-Z]*\n?/, '')
      .replace(/\n?```$/, '')
      .trim();
  }

  return normalized;
};

const RESEARCH_WORKFLOW_STEPS = [
  {
    title: 'Parsing medical intent',
    detail: 'Analyzing your question and extracting condition context from chat history.',
    etaMs: 900
  },
  {
    title: 'Expanding clinical query',
    detail: 'Optimizing terms for PubMed and ClinicalTrials.gov retrieval.',
    etaMs: 1300
  },
  {
    title: 'Retrieving evidence',
    detail: 'Collecting publications and active trials from trusted medical sources.',
    etaMs: 2400
  },
  {
    title: 'Ranking relevance',
    detail: 'Prioritizing studies by quality, recency, and match to your context.',
    etaMs: 1400
  },
  {
    title: 'Synthesizing response',
    detail: 'Composing a structured summary grounded in research-backed findings.',
    etaMs: 2200
  }
];

const PHASE_TO_STEP_INDEX: Record<string, number> = {
  queued: 0,
  expanding: 1,
  retrieving: 2,
  ranking: 3,
  synthesizing: 4,
  validating: 4,
  completed: 4,
  failed: 4
};

const ResearchWorkflowLoader = ({ status }: { status?: Message['workflowStatus'] }) => {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const elapsedTimer = setInterval(() => setElapsedMs((prev) => prev + 100), 100);
    return () => clearInterval(elapsedTimer);
  }, []);

  const totalDuration = RESEARCH_WORKFLOW_STEPS.reduce((sum, step) => sum + step.etaMs, 0);
  const boundedElapsed = Math.min(elapsedMs, totalDuration);
  let cumulative = 0;
  let activeStep = RESEARCH_WORKFLOW_STEPS.length - 1;
  const backendStep = status?.phase ? PHASE_TO_STEP_INDEX[status.phase] : undefined;
  if (typeof backendStep === 'number') {
    activeStep = backendStep;
  } else {
    for (let i = 0; i < RESEARCH_WORKFLOW_STEPS.length; i += 1) {
      cumulative += RESEARCH_WORKFLOW_STEPS[i].etaMs;
      if (boundedElapsed < cumulative) {
        activeStep = i;
        break;
      }
    }
  }
  const completedSteps = Array.from({ length: activeStep }, (_, index) => index);
  const isPipelineComplete = status?.phase === 'completed' || elapsedMs >= totalDuration;
  const progressPercent = isPipelineComplete
    ? 99
    : Math.min(Math.round((elapsedMs / totalDuration) * 100), 95);
  const elapsedSeconds = (elapsedMs / 1000).toFixed(1);

  return (
    <div className="rounded-xl border border-blue-400/20 bg-blue-500/5 p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full animate-pulse ${status?.validatedByBackend ? 'bg-emerald-300' : 'bg-cyan-300'}`}></div>
          <p className="text-sm font-semibold tracking-wide text-cyan-200">
            Research workflow in progress
          </p>
        </div>
        <span className="text-[11px] text-cyan-100/80 tabular-nums">
          {elapsedSeconds}s
        </span>
      </div>

      <div className="mb-4">
        <div className="flex justify-between text-[11px] text-blue-100/70 mb-1">
          <span>{status?.phaseLabel || (isPipelineComplete ? 'Finalizing response package' : 'Pipeline progress')}</span>
          <span>{progressPercent}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-blue-400 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div className="mb-3 overflow-x-auto pb-1">
        <div className="min-w-[700px] flex items-start">
          {RESEARCH_WORKFLOW_STEPS.map((step, index) => {
            const isCompleted = completedSteps.includes(index);
            const isActive = index === activeStep;
            const connectorFilled = index < activeStep;

            return (
              <div key={step.title} className="flex items-center w-full">
                <div className="w-[130px] flex flex-col items-center text-center px-1">
                  <span
                    className={`mb-2 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${isCompleted
                        ? 'border-emerald-300/70 bg-emerald-400/20 text-emerald-200'
                        : isActive
                          ? 'border-cyan-300/70 bg-cyan-400/20 text-cyan-100 animate-pulse'
                          : 'border-white/20 bg-white/5 text-gray-400'
                      }`}
                  >
                    {isCompleted ? '✓' : index + 1}
                  </span>
                  <p className={`text-xs font-semibold leading-4 ${isActive ? 'text-white' : 'text-gray-300'}`}>
                    {step.title}
                  </p>
                </div>
                {index < RESEARCH_WORKFLOW_STEPS.length - 1 && (
                  <div className="flex-1 px-1 pb-8">
                    <div className="h-[2px] rounded-full bg-white/15 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${connectorFilled ? 'w-full bg-gradient-to-r from-emerald-300/80 to-cyan-300/80' : 'w-0'
                          }`}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mb-4 rounded-lg border border-white/10 bg-black/20 p-3">
        <p className="text-xs leading-5 text-blue-100/90">
          {status?.phase === 'failed'
            ? status.error || 'Backend failed while validating this request.'
            : status?.phase === 'completed'
              ? `Backend validated ${status.rankedPublications} publications and ${status.rankedTrials} trials.`
              : status?.phase === 'retrieving'
                ? `Candidate pool: ${status.candidatePublications} publications, ${status.candidateTrials} trials.`
                : isPipelineComplete
                  ? 'Model output generated. Waiting for backend validation and delivery...'
                  : RESEARCH_WORKFLOW_STEPS[activeStep].detail}
        </p>
      </div>
    </div>
  );
};

const SessionLoadingIndicator = () => {
  return (
    <div className="flex items-center gap-2 text-sm text-blue-200/80">
      <span className="w-2 h-2 rounded-full bg-blue-300 animate-bounce [animation-delay:-0.25s]" />
      <span className="w-2 h-2 rounded-full bg-blue-300 animate-bounce [animation-delay:-0.12s]" />
      <span className="w-2 h-2 rounded-full bg-blue-300 animate-bounce" />
      <span>Loading session history...</span>
    </div>
  );
};

export const ChatFeed = ({
  messages,
  savedSources,
  onToggleSource
}: {
  messages: Message[],
  savedSources?: { publications: any[], trials: any[] },
  onToggleSource?: (type: 'publications' | 'trials', sourceItem: any, action: 'add' | 'remove') => void
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [messages]);

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-8" ref={scrollRef}>
      {messages.length === 0 && (
        <div className="flex flex-col items-center justify-center h-full text-center opacity-70">
          <div className="w-16 h-16 bg-blue-500/20 rounded-2xl flex items-center justify-center mb-6 border border-blue-500/30">
            <span className="text-3xl text-blue-400">🧬</span>
          </div>
          <h2 className="text-2xl font-semibold text-white mb-2">Welcome to Cura Link AI</h2>
          <p className="text-gray-400 max-w-md">
            I am your advanced medical research companion. Describe your condition or ask about recent treatments to begin.
          </p>
        </div>
      )}

      {messages.map((msg, index) => {
        const showResearchWorkflow = msg.loadingType === 'response';

        return (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} min-w-0`}>
            <div className={`max-w-[95%] md:max-w-[85%] rounded-2xl p-4 md:p-6 shadow-lg break-words ${msg.role === 'user'
              ? 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white border border-blue-500/30'
              : 'bg-white/5 backdrop-blur-md border border-white/10 text-gray-200'
              }`}>

              {msg.role === 'assistant' && (
                <div className="flex items-center gap-3 mb-4 border-b border-white/10 pb-3">
                  <span className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center text-blue-400 border border-blue-500/30 font-bold flex-shrink-0">
                    CL
                  </span>
                  <span className="font-semibold text-cyan-300">Cura Link AI</span>
                </div>
              )}

              <div className="max-w-none break-words text-sm md:text-base leading-7">
                {msg.isLoading ? (
                  showResearchWorkflow ? <ResearchWorkflowLoader status={msg.workflowStatus} /> : <SessionLoadingIndicator />
                ) : (
                  <ReactMarkdown
                    components={{
                      h1: ({ children }) => <h1 className="text-2xl font-bold text-white mt-4 mb-3">{children}</h1>,
                      h2: ({ children }) => <h2 className="text-xl font-semibold text-cyan-200 mt-4 mb-3">{children}</h2>,
                      h3: ({ children }) => <h3 className="text-lg font-semibold text-cyan-300 mt-4 mb-2">{children}</h3>,
                      p: ({ children }) => <p className="text-gray-200 mb-3">{children}</p>,
                      ul: ({ children }) => <ul className="list-disc pl-6 mb-3 space-y-2 text-gray-200">{children}</ul>,
                      ol: ({ children }) => <ol className="list-decimal pl-6 mb-3 space-y-2 text-gray-200">{children}</ol>,
                      li: ({ children }) => <li className="leading-7">{children}</li>,
                      strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
                      a: ({ href, children }) => (
                        <a href={href} target="_blank" rel="noreferrer" className="text-blue-300 underline break-all hover:text-blue-200">
                          {children}
                        </a>
                      ),
                      hr: () => <hr className="my-4 border-white/15" />,
                      blockquote: ({ children }) => (
                        <blockquote className="border-l-2 border-blue-400/60 pl-4 italic text-gray-300 my-3">
                          {children}
                        </blockquote>
                      )
                    }}
                  >
                    {normalizeMarkdownContent(msg.content)}
                  </ReactMarkdown>
                )}
              </div>

              {/* Display Sources if assistant and available */}
              {msg.role === 'assistant' && !msg.isLoading && msg.sources && (
                <div className="mt-8 border-t border-white/10 pt-6">

                  {msg.sources.publications && msg.sources.publications.length > 0 && (
                    <div className="mb-6">
                      <h4 className="text-sm font-semibold text-blue-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                        📚 References & Publications
                      </h4>
                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                        {msg.sources.publications.map((pub, i) => {
                          const isSaved = savedSources?.publications?.some(s => s.url === pub.url);
                          return (
                            <PublicationCard
                              key={i}
                              pub={pub}
                              isSaved={isSaved}
                              onToggleSave={() => onToggleSource && onToggleSource('publications', pub, isSaved ? 'remove' : 'add')}
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {msg.sources.trials && msg.sources.trials.length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold text-emerald-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                        🧪 Relevant Clinical Trials
                      </h4>
                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                        {msg.sources.trials.map((trial, i) => {
                          const isSaved = savedSources?.trials?.some(s => s.url === trial.url);
                          return (
                            <ClinicalTrialCard
                              key={i}
                              trial={trial}
                              isSaved={isSaved}
                              onToggleSave={() => onToggleSource && onToggleSource('trials', trial, isSaved ? 'remove' : 'add')}
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}

                </div>
              )}

            </div>
          </div>
        );
      })}
    </div>
  );
};
