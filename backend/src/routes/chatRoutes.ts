import { Router } from 'express';
import { getChatAnalytics, handleChat, getChatWorkflowStatus, getSessions, getSessionHistory, updateSessionTitle, toggleSavedSource, generateReport, exportWord } from '../controllers/chatController';

const router = Router();

router.post('/', handleChat);
router.get('/analytics', getChatAnalytics);
router.get('/status/:requestId', getChatWorkflowStatus);
router.get('/sessions/:userId', getSessions);
router.get('/sessions/:userId/:sessionId', getSessionHistory);
router.patch('/sessions/:userId/:sessionId/title', updateSessionTitle);
router.post('/sessions/:userId/:sessionId/sources', toggleSavedSource);
router.post('/report/generate', generateReport);
router.post('/report/export-word', exportWord);

export default router;
