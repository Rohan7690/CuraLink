import { fetchClinicalTrials, TrialResult } from './clinicalTrialsService';
import { fetchPubMed, PubMedResult } from './pubMedService';
import { fetchOpenAlex, OpenAlexResult } from './openAlexService';

export interface RetrievalResults {
  trials: TrialResult[];
  publications: (PubMedResult | OpenAlexResult)[];
}

const MIN_QUERY_LENGTH = 3;

const sanitizeQuery = (val: any) => {
  const q = String(val || '');
  let cleaned = q.replace(/(Patient|Name|Disease|Interest|Query|Location|Condition|Additional)\s*(of)?\s*\w*\s*:?\s*-?\s*/gi, ' ');
  cleaned = cleaned.replace(/^-+\s*/gm, ' ');
  cleaned = cleaned.replace(/\b(i am having|the patient is|please search for|is there any)\b/gi, ' ');
  return cleaned.replace(/\s+/g, ' ').trim();
};

const mergeDiseaseAndIntent = (diseaseContext: string, expandedQuery: string) => {
  const disease = sanitizeQuery(diseaseContext);
  const intent = sanitizeQuery(expandedQuery);

  if (!disease && !intent) return '';
  if (!disease) return intent;
  if (!intent) return disease;

  const diseaseLower = disease.toLowerCase();
  const intentLower = intent.toLowerCase();

  // Ensures "deep brain stimulation" becomes "... + Parkinson's disease".
  if (intentLower.includes(diseaseLower)) return intent;
  return `${intent} ${disease}`.trim();
};

export const executeDeepRetrieval = async (
  diseaseContext: string,
  expandedQuery: string
): Promise<RetrievalResults> => {
  const cleanDisease = sanitizeQuery(diseaseContext);
  const cleanExpanded = sanitizeQuery(expandedQuery);
  const mergedClinicalQuery = mergeDiseaseAndIntent(cleanDisease, cleanExpanded);
  const effectiveQuery = mergedClinicalQuery.length >= MIN_QUERY_LENGTH ? mergedClinicalQuery : cleanExpanded || cleanDisease;

  console.log(`Executing deep retrieval for Disease: "${cleanDisease}", Expanded: "${cleanExpanded}", Effective: "${effectiveQuery}"`);

  // Depth-first retrieval: broad pool first, precision during ranking.
  const publicationPoolSize = 120;
  const trialPoolSize = 80;

  // Try fetching trials with the specific disease context first (more robust for ClinicalTrials.gov)
  // If no results, try the effective query.
  let trials = await fetchClinicalTrials(cleanDisease, trialPoolSize);
  if (trials.length === 0 && effectiveQuery !== cleanDisease) {
    trials = await fetchClinicalTrials(effectiveQuery, trialPoolSize);
  }

  const [pubMedResearch, openAlexResearch] = await Promise.all([
    fetchPubMed(effectiveQuery, publicationPoolSize),
    fetchOpenAlex(effectiveQuery, publicationPoolSize)
  ]);

  console.log(`[Retrieval] Found: ${trials.length} Trials, ${pubMedResearch.length} PubMed, ${openAlexResearch.length} OpenAlex`);

  return {
    trials,
    publications: [...pubMedResearch, ...openAlexResearch]
  };
};
