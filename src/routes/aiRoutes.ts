import { Router } from 'express';
import aiController from '../controllers/aiController';
import { aiChatLimiter } from '../middlewares/rateLimitMiddleware';

const router = Router();

// Public routes untuk chatbot AI Bedengan Xplore (dilindungi rate limiter)
// Menangani POST /api/chat dan alias POST /api/ai/chat
router.post('/', aiChatLimiter, aiController.chat);
router.post('/chat', aiChatLimiter, aiController.chat);

// Riwayat percakapan berbasis session_id (mendukung /api/chat/history/:sessionId & /api/ai/chat/history/:sessionId)
router.get('/history/:sessionId', aiController.getHistory);
router.get('/chat/history/:sessionId', aiController.getHistory);

export default router;
