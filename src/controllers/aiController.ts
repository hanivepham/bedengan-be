import { Request, Response, NextFunction } from 'express';
import aiService from '../services/aiService';
import { successResponse, errorResponse } from '../utils/responseHelper';

/**
 * Controller untuk Integrasi Chatbot Gemini AI Bedengan Xplore (Skinny Controller)
 * Menangani HTTP Request/Response dan mendelegasikan logika ke AIService
 */
export const aiController = {
  // POST /api/chat & /api/ai/chat
  chat: async (req: Request, res: Response, next?: NextFunction) => {
    try {
      const { message, session_id } = req.body || {};
      const result = await aiService.generateChatReply(message, session_id);
      return successResponse(res, 'Respons asisten Bedengan berhasil.', result);
    } catch (error: any) {
      console.error('[AI Chat Error]', error);
      const statusCode = error.statusCode || 500;
      return errorResponse(res, error.message || 'Gagal memproses tanya AI.', statusCode);
    }
  },

  // GET /api/chat/history/:sessionId & /api/ai/chat/history/:sessionId
  getHistory: async (req: Request, res: Response, next?: NextFunction) => {
    try {
      const sessionId = req.params.sessionId as string;
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 20;
      const data = await aiService.getChatHistory(sessionId, limit);
      return successResponse(res, 'Riwayat percakapan AI berhasil diambil.', data);
    } catch (error: any) {
      console.error('[AI History Error]', error);
      const statusCode = error.statusCode || 500;
      return errorResponse(res, error.message || 'Gagal mengambil riwayat percakapan AI.', statusCode);
    }
  }
};

export default aiController;
