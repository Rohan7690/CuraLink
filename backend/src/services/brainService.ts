export interface SessionBrain {
  disease: string;
  location: string;
}

// In‑memory store for session brains. Not persisted across server restarts.
export const sessionBrainStore = new Map<string, SessionBrain>();

export const getBrain = (sessionId: string): SessionBrain | undefined => {
  return sessionBrainStore.get(sessionId);
};

export const setBrain = (sessionId: string, brain: SessionBrain): void => {
  sessionBrainStore.set(sessionId, brain);
};

export const updateBrain = (sessionId: string, updates: Partial<SessionBrain>): void => {
  const existing = sessionBrainStore.get(sessionId) || { disease: '', location: '' };
  const updated = { ...existing, ...updates };
  sessionBrainStore.set(sessionId, updated);
};
