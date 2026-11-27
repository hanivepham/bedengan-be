import pool from '../config/db';
import { CreateAiChatLogDTO } from '../types';

/**
 * Data Access Layer (DAL) untuk Tabel ai_chat_logs (Kategori 4 — Hasil Analisis AI)
 */
export const AiLogModel = {
  /**
   * Menyimpan entri log hasil percakapan / analisis AI
   */
  create: async (data: CreateAiChatLogDTO) => {
    const [result]: any = await pool.query(
      `INSERT INTO ai_chat_logs (
        session_id,
        sanitized_prompt,
        ai_response,
        detected_topic,
        model_used,
        response_time_ms,
        is_flagged_injection
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.session_id ?? null,
        data.sanitized_prompt,
        data.ai_response,
        data.detected_topic || 'umum',
        data.model_used ?? null,
        data.response_time_ms ?? 0,
        data.is_flagged_injection ? 1 : 0
      ]
    );
    return result.insertId;
  },

  /**
   * Menarik riwayat sesi chat AI berdasarkan session_id
   */
  findBySession: async (sessionId: string, limit: number = 20) => {
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
    const [rows]: any = await pool.query(
      `SELECT
        id, session_id, sanitized_prompt, ai_response,
        detected_topic, model_used, response_time_ms,
        is_flagged_injection, created_at
       FROM ai_chat_logs
       WHERE session_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      [sessionId, safeLimit]
    );
    return rows;
  },

  /**
   * Distribusi jumlah interaksi AI per topik (detected_topic) untuk analitik dashboard
   */
  getTopicDistribution: async () => {
    const [rows]: any = await pool.query(
      `SELECT detected_topic, COUNT(*) AS total
       FROM ai_chat_logs
       GROUP BY detected_topic
       ORDER BY total DESC`
    );
    return rows;
  },

  /**
   * Ringkasan statistik interaksi AI: total chat, rata-rata waktu respons, & total indikasi injection
   */
  getSummaryStats: async () => {
    const [rows]: any = await pool.query(
      `SELECT
        COUNT(*) AS total_chats,
        COALESCE(ROUND(AVG(response_time_ms)), 0) AS avg_response_time_ms,
        COALESCE(SUM(CASE WHEN is_flagged_injection = 1 THEN 1 ELSE 0 END), 0) AS total_flagged_injection
       FROM ai_chat_logs`
    );
    const row = rows[0] || {};
    return {
      total_chats: Number(row.total_chats || 0),
      avg_response_time_ms: Number(row.avg_response_time_ms || 0),
      total_flagged_injection: Number(row.total_flagged_injection || 0)
    };
  }
};

export default AiLogModel;
