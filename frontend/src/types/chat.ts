export interface Publication {
  title: string;
  abstract: string;
  authors: string;
  year: string;
  url: string;
  source: string;
}

export interface Trial {
  title: string;
  recruitingStatus: string;
  eligibility: string;
  location: string;
  url: string;
}

export interface WorkflowStatus {
  phase: 'queued' | 'expanding' | 'retrieving' | 'ranking' | 'synthesizing' | 'validating' | 'completed' | 'failed';
  phaseLabel: string;
  validatedByBackend: boolean;
  candidatePublications: number;
  candidateTrials: number;
  rankedPublications: number;
  rankedTrials: number;
  updatedAt: number;
  error?: string;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: {
    publications?: Publication[];
    trials?: Trial[];
  };
  isLoading?: boolean;
  loadingType?: 'response' | 'session';
  requestId?: string;
  workflowStatus?: WorkflowStatus;
}
