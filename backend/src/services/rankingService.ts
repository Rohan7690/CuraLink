import { RetrievalResults } from './retrievalService';
import { chunkText } from './chunkingService';

// Very lightweight BM25-style keyword scoring + Recency boost
const scoreText = (text: string, queryTokens: string[]): number => {
  text = (text || '').toLowerCase();
  let score = 0;
  for (const token of queryTokens) {
    if (text.includes(token)) {
      score += 1;
    }
  }
  return score;
};

const sourceCredibilityBoost = (source?: string) => {
  if (source === 'PubMed') return 2.5;
  if (source === 'OpenAlex') return 1.5;
  if (source === 'ClinicalTrials.gov') return 3.0;
  return 0;
};

export const rankAndFilterResults = (
  results: RetrievalResults,
  query: string,
  totalCount: number = 8,
  userLocation: string = ''
): RetrievalResults => {
  const queryTokens = query.toLowerCase().split(/\s+/).filter(t => t.length > 2);
  const locationTokens = userLocation.toLowerCase().split(/[\s,]+/).filter(t => t.length > 2);
  
  // Rank ALL Publications
  const rankedPubs = results.publications.map(pub => {
    // Score based on chunks for "Elite" precision
    const chunks = chunkText(pub.abstract || pub.title, pub.url, pub.title, 'publication');
    let bestChunkScore = 0;
    
    chunks.forEach(c => {
      const score = scoreText(c.content, queryTokens);
      if (score > bestChunkScore) bestChunkScore = score;
    });

    let score = bestChunkScore;
    
    // Recency boost
    const yearParsed = parseInt(pub.year);
    if (!isNaN(yearParsed)) {
      if (yearParsed >= 2024) score += 3.0;
      else if (yearParsed >= 2020) score += 1.0;
    }

    // Location boost (Crucial for Hackathon)
    if (locationTokens.length > 0) {
      const abstractContent = (pub as any).abstract || '';
      if (locationTokens.some(tok => abstractContent.toLowerCase().includes(tok))) {
        score += 5.0;
      }
    }

    score += sourceCredibilityBoost((pub as any).source);

    return { pub, score };
  });

  rankedPubs.sort((a, b) => b.score - a.score);

  // Rank ALL Trials
  const rankedTrials = results.trials.map(trial => {
    const textToScore = `${trial.title} ${trial.eligibility} ${trial.location}`.toLowerCase();
    let score = scoreText(textToScore, queryTokens);
    
    // Location boost (Mandatory for Trials)
    if (locationTokens.length > 0) {
      if (locationTokens.some(tok => trial.location.toLowerCase().includes(tok))) {
        score += 10.0; // Heavy boost for local trials
      }
    }

    score += sourceCredibilityBoost(trial.source);
    return { trial, score };
  });

  rankedTrials.sort((a, b) => b.score - a.score);

  const publicationCount = Math.max(3, Math.min(5, Math.ceil(totalCount * 0.6)));
  const trialCount = Math.max(2, Math.min(4, totalCount - publicationCount));

  return {
    publications: rankedPubs.slice(0, publicationCount).map(r => r.pub),
    trials: rankedTrials.slice(0, trialCount).map(r => r.trial)
  };
};
