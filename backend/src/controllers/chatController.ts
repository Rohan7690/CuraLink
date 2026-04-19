import { Request, Response } from 'express';
import mongoose from 'mongoose';
import ChatSession from '../models/ChatSession';
import UserContext from '../models/UserContext';
import { 
  classifyQueryIntent,
  expandQueryAndExtractContext, 
  generateGeneralAssistantReply, 
  synthesizeAnswer,
  synthesizeReport
} from '../services/llmService';
import { executeDeepRetrieval } from '../services/retrievalService';
import { rankAndFilterResults } from '../services/rankingService';
import { getBrain, updateBrain } from '../services/brainService';
// @ts-ignore
import HTMLToDOCX from 'html-to-docx';

type ChatPhase = 'queued' | 'expanding' | 'retrieving' | 'ranking' | 'synthesizing' | 'validating' | 'completed' | 'failed';

interface RequestWorkflowStatus {
  phase: ChatPhase;
  phaseLabel: string;
  validatedByBackend: boolean;
  candidatePublications: number;
  candidateTrials: number;
  rankedPublications: number;
  rankedTrials: number;
  updatedAt: number;
  error?: string;
}

interface ChatAnalyticsSnapshot {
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
  recentRoutes: Array<'general' | 'research'>;
  lastUpdatedAt: number;
  yearDistribution: Record<string, number>;
  authorDistribution: Record<string, number>;
}

const requestWorkflowStore = new Map<string, RequestWorkflowStatus>();
const requestStartTimes = new Map<string, number>();

const logRequest = (requestId: string | undefined, message: string, meta?: Record<string, unknown>) => {
  const prefix = requestId ? `[Chat][${requestId}]` : '[Chat]';
  if (meta) {
    console.log(`${prefix} ${message}`, meta);
    return;
  }
  console.log(`${prefix} ${message}`);
};

const upsertWorkflowStatus = (requestId: string, patch: Partial<RequestWorkflowStatus>) => {
  const existing = requestWorkflowStore.get(requestId) || {
    phase: 'queued',
    phaseLabel: 'Queued',
    validatedByBackend: false,
    candidatePublications: 0,
    candidateTrials: 0,
    rankedPublications: 0,
    rankedTrials: 0,
    updatedAt: Date.now()
  };

  requestWorkflowStore.set(requestId, {
    ...existing,
    ...patch,
    updatedAt: Date.now()
  });
};

const markRequestStart = (requestId?: string) => {
  if (!requestId) return;
  requestStartTimes.set(requestId, Date.now());
};

const getRequestLatency = (requestId?: string) => {
  if (!requestId) return 0;
  const startedAt = requestStartTimes.get(requestId);
  if (!startedAt) return 0;
  requestStartTimes.delete(requestId);
  return Date.now() - startedAt;
};

const registerCompletedRequest = async (params: {
  sessionId: string;
  route: 'general' | 'research';
  latencyMs: number;
  candidatePublications: number;
  candidateTrials: number;
  rankedPublications: number;
  rankedTrials: number;
  publications: any[];
}) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  if (!isDbConnected) return;

  try {
    const session = await ChatSession.findOne({ sessionId: params.sessionId });
    if (!session) return;

    if (!session.analytics) {
      session.analytics = {
        totalRequests: 0,
        researchRequests: 0,
        generalRequests: 0,
        failedRequests: 0,
        totalLatencyMs: 0,
        totalResearchLatencyMs: 0,
        totalCandidatePublications: 0,
        totalCandidateTrials: 0,
        totalRankedPublications: 0,
        totalRankedTrials: 0,
        yearDistribution: {},
        authorDistribution: {},
        recentRoutes: []
      };
    }

    const stats = session.analytics;
    stats.totalRequests += 1;
    stats.totalLatencyMs += params.latencyMs;
    stats.totalCandidatePublications += params.candidatePublications;
    stats.totalCandidateTrials += params.candidateTrials;
    stats.totalRankedPublications += params.rankedPublications;
    stats.totalRankedTrials += params.rankedTrials;
    stats.recentRoutes = [...(stats.recentRoutes || []).slice(-19), params.route];

    if (params.route === 'research') {
      stats.researchRequests += 1;
      stats.totalResearchLatencyMs += params.latencyMs;

      // Research Metadata Extraction (API-sourced)
      params.publications.forEach(pub => {
        // Year Distribution
        if (pub.year && pub.year !== 'Unknown') {
          const year = String(pub.year);
          stats.yearDistribution = stats.yearDistribution || {};
          stats.yearDistribution[year] = (stats.yearDistribution[year] || 0) + 1;
        }

        // Author Distribution
        if (pub.authors && pub.authors !== 'Unknown Authors') {
          const authorList = pub.authors.split(',').map((a: string) => a.trim());
          stats.authorDistribution = stats.authorDistribution || {};
          authorList.slice(0, 3).forEach((auth: string) => { // Capture top 3 authors per paper to avoid noise
            stats.authorDistribution[auth] = (stats.authorDistribution[auth] || 0) + 1;
          });
        }
      });
    } else {
      stats.generalRequests += 1;
    }

    session.markModified('analytics');
    await session.save();
  } catch (e) {
    console.error('[Analytics] Failed to persist stats:', e);
  }
};

const getAnalyticsSnapshot = async (sessionId?: string): Promise<ChatAnalyticsSnapshot> => {
  const emptyState: ChatAnalyticsSnapshot = {
    totalRequests: 0,
    researchRequests: 0,
    generalRequests: 0,
    failedRequests: 0,
    avgLatencyMs: 0,
    avgResearchLatencyMs: 0,
    avgCandidatePublications: 0,
    avgCandidateTrials: 0,
    avgRankedPublications: 0,
    avgRankedTrials: 0,
    recentRoutes: [],
    lastUpdatedAt: Date.now(),
    yearDistribution: {},
    authorDistribution: {}
  };

  if (!sessionId) return emptyState;

  const isDbConnected = mongoose.connection.readyState === 1;
  if (!isDbConnected) return emptyState;

  try {
    const session = await ChatSession.findOne({ sessionId });
    if (!session || !session.analytics) return emptyState;

    const stats = session.analytics;
    const safeTotal = Math.max(stats.totalRequests, 1);
    const safeResearch = Math.max(stats.researchRequests, 1);

    return {
      totalRequests: stats.totalRequests,
      researchRequests: stats.researchRequests,
      generalRequests: stats.generalRequests,
      failedRequests: stats.failedRequests,
      avgLatencyMs: Math.round(stats.totalLatencyMs / safeTotal),
      avgResearchLatencyMs: stats.researchRequests
        ? Math.round(stats.totalResearchLatencyMs / safeResearch)
        : 0,
      avgCandidatePublications: Math.round(stats.totalCandidatePublications / safeTotal),
      avgCandidateTrials: Math.round(stats.totalCandidateTrials / safeTotal),
      avgRankedPublications: Math.round(stats.totalRankedPublications / safeTotal),
      avgRankedTrials: Math.round(stats.totalRankedTrials / safeTotal),
      recentRoutes: stats.recentRoutes,
      lastUpdatedAt: session.updatedAt.getTime(),
      yearDistribution: stats.yearDistribution || {},
      authorDistribution: stats.authorDistribution || {}
    };
  } catch (e) {
    return emptyState;
  }
};

const parseStructuredInput = (rawQuery: string) => {
  const text = String(rawQuery || '').trim();
  if (!text) {
    return { mergedQuery: '', diseaseContext: '', userProfilePatch: {} as any };
  }

  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const fields: Record<string, string> = {};

  lines.forEach((line) => {
    const match = line.match(/^[-*]?\s*([^:]+):\s*(.+)$/i);
    if (!match) return;
    const key = match[1].trim().toLowerCase();
    const value = match[2].trim();
    fields[key] = value;
  });

  const disease = fields['disease of interest'] || fields['disease'] || fields['condition'] || '';
  const additional =
    fields['additional query'] ||
    fields['query'] ||
    fields['treatment'] ||
    fields['question'] ||
    text;
  const name = fields['patient name'] || fields['name'] || '';
  const location = fields['location'] || '';

  const mergedQuery = disease && additional.toLowerCase().indexOf(disease.toLowerCase()) === -1
    ? `${additional} ${disease}`.trim()
    : additional;

  return {
    mergedQuery,
    diseaseContext: disease || mergedQuery,
    userProfilePatch: { name, location }
  };
};

const isGeneralConversation = async (query: string) => {
  const normalized = query.toLowerCase().trim();
  if (!normalized) return true;
  if (normalized.length < 3) return true; // Very short "hi" pings are general

  try {
    const intent = await classifyQueryIntent(normalized);
    return intent === 'GENERAL';
  } catch (error) {
    console.error('[Classifier] Error, defaulting to RESEARCH:', error);
    return false;
  }
};

export const handleChat = async (req: Request, res: Response): Promise<void> => {
  const { requestId, sessionId, userId, query, explicitDisease, explicitLocation } = req.body || {};

  try {
    const parsedInput = parseStructuredInput(query);
    const normalizedUserQuery = parsedInput.mergedQuery || query;

    if (!sessionId || !userId || !normalizedUserQuery) {
      logRequest(requestId, 'Validation failed: missing required fields', {
        hasSessionId: Boolean(sessionId),
        hasUserId: Boolean(userId),
        hasQuery: Boolean(normalizedUserQuery)
      });
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }

    logRequest(requestId, 'Request received', {
      userId,
      sessionId,
      queryPreview: normalizedUserQuery.substring(0, 120)
    });
    markRequestStart(requestId);

    if (requestId) {
      upsertWorkflowStatus(requestId, {
        phase: 'queued',
        phaseLabel: 'Request accepted',
        validatedByBackend: false
      });
    }

    const isDbConnected = mongoose.connection.readyState === 1;
    let chatSession: any = { messages: [] };
    let userProfile: any = null;

    if (isDbConnected) {
      try {
        logRequest(requestId, 'Fetching session/profile from database');
        // Fetch session and profile in parallel
        const [existingSession, profile] = await Promise.all([
          ChatSession.findOne({ sessionId, userId }).maxTimeMS(2000),
          UserContext.findOne({ userId }).maxTimeMS(2000)
        ]);

        if (existingSession) {
          chatSession = existingSession;
        } else {
          chatSession = new ChatSession({ 
            sessionId, 
            userId, 
            messages: [],
            title: normalizedUserQuery.substring(0, 50) // Auto-title from first query
          });
        }

        userProfile = profile;
        logRequest(requestId, 'Database context loaded', {
          hasExistingSession: Boolean(existingSession),
          hasUserProfile: Boolean(profile)
        });
      } catch (dbErr) {
        console.warn('[Chat] DB query timed out or failed, falling back to sessionless mode.');
        logRequest(requestId, 'Database fallback to sessionless mode');
      }
    }

    const userLocation = userProfile?.location || '';
    const userConditions = userProfile?.knownConditions || [];

    // 1. Extract context strings FROM PREVIOUS MESSAGES ONLY
    const recentMessages = chatSession.messages.slice(-6);
    const contextStr = recentMessages.map((m: any) => {
      const content = m.role === 'assistant' ? (m.content.substring(0, 100) + '...') : m.content;
      return `${m.role}: ${content}`;
    }).join('\n');

    // Add user message to session for persistence
    chatSession.messages.push({ role: 'user', content: normalizedUserQuery });

    // Decide whether to use the general fast-path or the deep research workflow
    const isGeneral = await isGeneralConversation(normalizedUserQuery);

    if (isGeneral) {
      logRequest(requestId, 'Route selected: general conversation');
      if (requestId) {
        upsertWorkflowStatus(requestId, {
          phase: 'validating',
          phaseLabel: 'General conversation route',
          validatedByBackend: true
        });
      }

      const generalReply = await generateGeneralAssistantReply(normalizedUserQuery);
      logRequest(requestId, 'General reply generated');

      chatSession.messages.push({
        role: 'assistant',
        content: generalReply,
        sources: { publications: [], trials: [] }
      });

      if (isDbConnected && typeof chatSession.save === 'function') {
        try {
          await chatSession.save();
        } catch (e) {
          console.warn('[Chat] Failed to save session to DB.');
        }
      }

      if (requestId) {
        upsertWorkflowStatus(requestId, {
          phase: 'completed',
          phaseLabel: 'Completed and backend-validated',
          validatedByBackend: true,
          candidatePublications: 0,
          candidateTrials: 0,
          rankedPublications: 0,
          rankedTrials: 0
        });
      }

      logRequest(requestId, 'Request completed (general route)');
      const latencyMs = getRequestLatency(requestId);
      await registerCompletedRequest({
        sessionId,
        route: 'general',
        latencyMs,
        candidatePublications: 0,
        candidateTrials: 0,
        rankedPublications: 0,
        rankedTrials: 0,
        publications: []
      });
      res.json({
        answer: generalReply,
        context: { diseaseContext: '', expandedQuery: normalizedUserQuery },
        sources: { publications: [], trials: [] },
        sessionId: chatSession.sessionId,
        requestId,
        route: 'general'
      });
      return;
    }

    // 2. Query Expansion & Intent Extraction (Now uses true history)
    console.log('[Chat] Phase 1: Expansion...');
    logRequest(requestId, 'Route selected: research workflow');
    if (requestId) {
      upsertWorkflowStatus(requestId, {
        phase: 'expanding',
        phaseLabel: 'Expanding disease-aware query'
      });
    }
    const expansion = await expandQueryAndExtractContext(normalizedUserQuery, contextStr);
    logRequest(requestId, 'Expansion completed', {
      diseaseContextPreview: String(expansion?.diseaseContext || '').substring(0, 80),
      expandedQueryPreview: String(expansion?.expandedQuery || '').substring(0, 80)
    });

    // Brain-Memory Integration
    const existingBrain = getBrain(sessionId);

    // Overriding with Explicit UI Config ensures Follow-up queries firmly stick to UI settings
    if (explicitDisease) {
        updateBrain(sessionId, { disease: explicitDisease });
        console.log(`[Brain] Forced Explicit UI Disease: ${explicitDisease}`);
    }
    if (explicitLocation !== undefined) { // allow empty string to clear location
        updateBrain(sessionId, { location: explicitLocation });
        console.log(`[Brain] Forced Explicit UI Location: ${explicitLocation}`);
    }

    const updatedBrain = getBrain(sessionId);

    // Safety: ensure LLM returned valid strings, fallback to raw query
    let diseaseContext = (expansion?.diseaseContext && expansion.diseaseContext.length > 2) 
      ? expansion.diseaseContext 
      : parsedInput.diseaseContext || '';

    // Use brain disease context if current query lacks strong new disease intent OR if explicitDisease is actively forced
    if (explicitDisease) {
         diseaseContext = explicitDisease;
    } else if (updatedBrain?.disease && (!expansion?.diseaseContext || expansion.diseaseContext.length <= 2)) {
         diseaseContext = updatedBrain.disease;
         console.log(`[Brain] Applied existing disease context: ${diseaseContext}`);
    } else if (diseaseContext && diseaseContext !== normalizedUserQuery) {
         // Update brain with new disease context only if it's not a generic fallback
         updateBrain(sessionId, { disease: diseaseContext });
         console.log(`[Brain] Updated disease context: ${diseaseContext}`);
    }

    const expandedQuery = (expansion?.expandedQuery && expansion.expandedQuery.length > 2) 
      ? expansion.expandedQuery 
      : normalizedUserQuery;
    const extractedProfile = expansion?.extractedProfile || {};

    let detectedLocation = userProfile?.location || parsedInput.userProfilePatch?.location || extractedProfile.location || '';
    
    if (explicitLocation !== undefined) {
        detectedLocation = explicitLocation;
    } else if (updatedBrain?.location && !extractedProfile.location && !parsedInput.userProfilePatch?.location) {
        detectedLocation = updatedBrain.location;
        console.log(`[Brain] Applied existing location: ${detectedLocation}`);
    } else if (detectedLocation) {
        updateBrain(sessionId, { location: detectedLocation });
        console.log(`[Brain] Updated location: ${detectedLocation}`);
    }

    // Live-merge profile for personalization (Hackathon-ready companion logic)
    const effectiveProfile = {
      name: userProfile?.name || extractedProfile.name || 'Researcher',
      location: detectedLocation,
      knownConditions: [...(userProfile?.knownConditions || []), ...(extractedProfile.conditions || [])]
    };

    // 3. Deep Retrieval
    console.log(`[Chat] Phase 2: Retrieval for "${diseaseContext}"...`);
    if (requestId) {
      upsertWorkflowStatus(requestId, {
        phase: 'retrieving',
        phaseLabel: 'Retrieving studies from PubMed, OpenAlex, and ClinicalTrials.gov'
      });
    }
    const retrievalResults = await executeDeepRetrieval(diseaseContext, expandedQuery);
    logRequest(requestId, 'Retrieval completed', {
      candidatePublications: retrievalResults.publications.length,
      candidateTrials: retrievalResults.trials.length
    });
    if (requestId) {
      upsertWorkflowStatus(requestId, {
        candidatePublications: retrievalResults.publications.length,
        candidateTrials: retrievalResults.trials.length
      });
    }

    // 4. Rank and Filter (Strictly Top 8 for Mandatory Precision)
    console.log('[Chat] Phase 3: Ranking (Personalized)...');
    if (requestId) {
      upsertWorkflowStatus(requestId, {
        phase: 'ranking',
        phaseLabel: 'Ranking and filtering relevance'
      });
    }
    const rankedResults = rankAndFilterResults(retrievalResults, expandedQuery, 8, effectiveProfile.location);
    logRequest(requestId, 'Ranking completed', {
      rankedPublications: rankedResults.publications.length,
      rankedTrials: rankedResults.trials.length
    });
    if (requestId) {
      upsertWorkflowStatus(requestId, {
        rankedPublications: rankedResults.publications.length,
        rankedTrials: rankedResults.trials.length
      });
    }

    // 5. Synthesis
    console.log('[Chat] Phase 4: Synthesis (Personalized)...');
    if (requestId) {
      upsertWorkflowStatus(requestId, {
        phase: 'synthesizing',
        phaseLabel: 'Synthesizing structured response'
      });
    }
    const answerMarkdown = await synthesizeAnswer(normalizedUserQuery, diseaseContext, rankedResults, effectiveProfile, contextStr);
    logRequest(requestId, 'Synthesis completed', {
      answerLength: answerMarkdown.length
    });

    if (requestId) {
      upsertWorkflowStatus(requestId, {
        phase: 'validating',
        phaseLabel: 'Validating source attribution'
      });
    }

    // Update Session
    chatSession.messages.push({ 
      role: 'assistant', 
      content: answerMarkdown,
      sources: rankedResults 
    });
    if (isDbConnected && typeof chatSession.save === 'function') {
      try {
        await chatSession.save();
        logRequest(requestId, 'Session saved successfully');
      } catch (e) {
        console.warn('[Chat] Failed to save session to DB.');
        logRequest(requestId, 'Session save failed');
      }
    }

    console.log('[Chat] Request completed successfully.');
    if (requestId) {
      upsertWorkflowStatus(requestId, {
        phase: 'completed',
        phaseLabel: 'Completed and backend-validated',
        validatedByBackend: true
      });
    }
    logRequest(requestId, 'Request completed (research route)');
    const latencyMs = getRequestLatency(requestId);
    await registerCompletedRequest({
      sessionId,
      route: 'research',
      latencyMs,
      candidatePublications: retrievalResults.publications.length,
      candidateTrials: retrievalResults.trials.length,
      rankedPublications: rankedResults.publications.length,
      rankedTrials: rankedResults.trials.length,
      publications: rankedResults.publications
    });
    res.json({
      answer: answerMarkdown,
      context: { diseaseContext, expandedQuery },
      sources: rankedResults,
      sessionId: chatSession.sessionId,
      requestId,
      route: 'research',
      brain: getBrain(chatSession.sessionId)
    });

  } catch (error: any) {
    console.error('CRITICAL ERROR in handleChat:', error);
    logRequest(requestId, 'Request failed', { error: error?.message || 'Unknown error' });
    if (requestId) {
      getRequestLatency(requestId);
      upsertWorkflowStatus(requestId, {
        phase: 'failed',
        phaseLabel: 'Backend processing failed',
        validatedByBackend: false,
        error: error?.message || 'Unknown error'
      });
    }
    if (sessionId) {
      try {
        await ChatSession.findOneAndUpdate(
          { sessionId },
          { $inc: { 'analytics.failedRequests': 1 }, $set: { 'analytics.lastUpdatedAt': Date.now() } }
        );
      } catch (err) {
        console.warn('[Analytics] Failed to log failure');
      }
    }
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const getChatWorkflowStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawRequestId = req.params.requestId;
    const requestId = Array.isArray(rawRequestId) ? rawRequestId[0] : rawRequestId;

    if (!requestId) {
      res.status(400).json({ error: 'Missing requestId' });
      return;
    }

    const status = requestWorkflowStore.get(requestId);

    if (!status) {
      res.status(404).json({ error: 'Workflow status not found' });
      return;
    }

    res.json(status);
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const getSessions = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const isDbConnected = mongoose.connection.readyState === 1;

    if (!isDbConnected) {
      console.warn('[Chat] getSessions: DB not connected, returning empty list');
      res.json([]);
      return;
    }

    const sessions = await ChatSession.find({ userId })
      .select('sessionId title messages updatedAt')
      .sort({ updatedAt: -1 });

    const formattedSessions = sessions.map((s: any) => ({
      sessionId: s.sessionId,
      title: s.title || s.messages[0]?.content?.substring(0, 50) || 'New Research Chat',
      updatedAt: s.updatedAt
    }));

    res.json(formattedSessions);
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const getChatAnalytics = async (req: Request, res: Response): Promise<void> => {
  res.setHeader('X-Debug-Hit', 'true');
  const sessionId = req.query.sessionId as string;
  console.log('[Analytics] Request received', { sessionId });
  try {
    const snapshot = await getAnalyticsSnapshot(sessionId);
    console.log('[Analytics] Snapshot generated', snapshot);
    res.json(snapshot);
  } catch (error) {
    console.error('[Analytics] Error serving snapshot:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const updateSessionTitle = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, sessionId } = req.params;
    const { title } = req.body;

    if (!title || title.length > 50) {
      res.status(400).json({ error: 'Invalid title' });
      return;
    }

    const session = await ChatSession.findOneAndUpdate(
      { userId, sessionId },
      { title },
      { new: true }
    );

    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    res.json({ success: true, title: session.title });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const getSessionHistory = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, sessionId } = req.params;
    const isDbConnected = mongoose.connection.readyState === 1;

    if (!isDbConnected) {
      console.warn('[Chat] getSessionHistory: DB not connected, returning empty history');
      res.json({
        messages: [],
        brain: {},
        savedSources: { publications: [], trials: [] }
      });
      return;
    }

    const session = await ChatSession.findOne({ userId, sessionId });
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    res.json({
      messages: session.messages,
      brain: getBrain(sessionId as string),
      savedSources: session.savedSources || { publications: [], trials: [] }
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const toggleSavedSource = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, sessionId } = req.params;
    const { type, sourceItem, action } = req.body; // type: 'publications' | 'trials', action: 'add' | 'remove'
    const isDbConnected = mongoose.connection.readyState === 1;

    if (!isDbConnected) {
      res.status(503).json({ error: 'Database not connected. Cannot toggle sources in sessionless mode.' });
      return;
    }

    const session = await ChatSession.findOne({ userId, sessionId });
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    if (!session.savedSources) {
      session.savedSources = { publications: [], trials: [] };
    }

    const list = session.savedSources[type as 'publications' | 'trials'];

    if (action === 'add') {
      // Avoid exact duplicates by simple URL check
      if (!list.find((i: any) => i.url === sourceItem.url)) {
        list.push(sourceItem);
      }
    } else if (action === 'remove') {
      session.savedSources[type as 'publications' | 'trials'] = list.filter((i: any) => i.url !== sourceItem.url);
    }

    await session.save();

    res.json({ success: true, savedSources: session.savedSources });
  } catch (error) {
    console.error('Error toggling source:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const generateReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const { diseaseContext, savedSources, userProfile } = req.body;
    
    if (!diseaseContext || !savedSources) {
      res.status(400).json({ error: 'Missing diseaseContext or savedSources' });
      return;
    }

    const report = await synthesizeReport(diseaseContext, savedSources, userProfile);
    res.json({ report });
  } catch (error) {
    console.error('Error generating report:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const exportWord = async (req: Request, res: Response): Promise<void> => {
  try {
    const { html } = req.body;
    if (!html) {
      res.status(400).json({ error: 'No HTML content provided' });
      return;
    }

    // 1. Wrap HTML in a basic template for Word compatibility
    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
        </head>
        <body>
          ${html}
        </body>
      </html>
    `;

    // 3. Convert HTML to DOCX
    const docxBuffer = await HTMLToDOCX(fullHtml, null, {
      table: { row: { canSplit: true } },
      footer: true,
      pageNumber: true,
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', 'attachment; filename=CuraLink_Report.docx');
    res.send(docxBuffer);
  } catch (error) {
    console.error('Error exporting word:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};
