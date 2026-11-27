import rateLimit from 'express-rate-limit';

/**
 * Helper untuk membuat respons 429 standar JSON Bedengan Xplore
 */
const buildRateLimitMessage = (message: string) => ({
  status: 'error',
  message
});

/**
 * 1. Rate Limiter khusus Asisten AI (Mitigasi Tool Abuse / Kuota Gemini)
 * Maksimal 15 request per 1 menit per IP
 */
export const aiChatLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 menit
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: buildRateLimitMessage(
    'Terlalu banyak permintaan ke Asisten AI. Silakan tunggu 1 menit sebelum bertanya kembali.'
  )
});

/**
 * 2. Rate Limiter khusus Login Admin (Mitigasi Brute-Force)
 * Maksimal 10 percobaan per 15 menit per IP
 */
export const authLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: buildRateLimitMessage(
    'Terlalu banyak percobaan login dari perangkat Anda. Silakan coba kembali setelah 15 menit.'
  )
});

/**
 * 3. Rate Limiter khusus Pengiriman Publik (Apply Mitra & Ulasan Pengunjung)
 * Maksimal 10 request per 10 menit per IP
 */
export const publicSubmissionLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 menit
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: buildRateLimitMessage(
    'Terlalu banyak pengiriman data dari perangkat Anda. Silakan tunggu 10 menit sebelum mengirim kembali.'
  )
});

export default {
  aiChatLimiter,
  authLoginLimiter,
  publicSubmissionLimiter
};
