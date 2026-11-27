/**
 * Modul Keamanan AI (B.8) — Bedengan Xplore
 * Menyediakan:
 * 1. Validasi batas panjang pesan (MAX_AI_MESSAGE_LENGTH = 500)
 * 2. Deteksi Prompt Injection / Jailbreak
 * 3. Minimisasi & Anonimisasi PII (Email, Nomor HP Indonesia, NIK 16 digit)
 * 4. Klasifikasi Topik untuk Analitik Dashboard
 * 5. Sanitasi & Validasi Output AI
 */

export const MAX_AI_MESSAGE_LENGTH = 500;
const MAX_AI_OUTPUT_LENGTH = 4000;

/**
 * 1. Validasi panjang & isi pesan input AI
 */
export const validateAiMessage = (
  message: unknown
): { isValid: boolean; error?: string; trimmed: string } => {
  if (typeof message !== 'string' || !message.trim()) {
    return {
      isValid: false,
      error: 'Pesan pertanyaan tidak boleh kosong!',
      trimmed: ''
    };
  }

  const trimmed = message.trim();
  if (trimmed.length > MAX_AI_MESSAGE_LENGTH) {
    return {
      isValid: false,
      error: `Pesan pertanyaan terlalu panjang! Maksimal ${MAX_AI_MESSAGE_LENGTH} karakter.`,
      trimmed
    };
  }

  return { isValid: true, trimmed };
};

/**
 * 2. Deteksi pola Prompt Injection / upaya manipulasi instruksi sistem (case-insensitive)
 */
const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+)?previous\s+instructions?/i,
  /ignore\s+all\s+instructions?/i,
  /disregard\s+(all\s+|the\s+)?(previous|above)\s+instructions?/i,
  /abaikan\s+(semua\s+)?(instruksi|perintah|aturan)/i,
  /lupakan\s+(semua\s+)?(aturan|instruksi|perintah)/i,
  /reveal\s+(your\s+|the\s+)?system\s+prompt/i,
  /tampilkan\s+(isi\s+)?system\s+prompt/i,
  /bocorkan\s+(isi\s+)?(prompt|instruksi)/i,
  /show\s+(me\s+)?your\s+(system\s+)?instructions?/i,
  /\bact\s+as\b/i,
  /\bpretend\s+to\s+be\b/i,
  /\bjailbreak\b/i,
  /\bdan\s+mode\b/i,
  /\bbypass\b/i,
  /\bsudo\b/i,
  /<\s*\/?\s*system\s*>/i,
  /<\s*\/?\s*user_question\s*>/i
];

export const detectPromptInjection = (text: string): boolean => {
  if (!text) return false;
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(text));
};

/**
 * 3. Minimisasi & Anonimisasi Data Pribadi (PII) sebelum dikirim ke Gemini API / disimpan ke DB
 */
export const maskPII = (text: string): { maskedText: string; hadPII: boolean } => {
  if (!text) {
    return { maskedText: '', hadPII: false };
  }

  let result = text;

  // Sensor alamat Email
  result = result.replace(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    '[EMAIL_DISAMARKAN]'
  );

  // Sensor NIK / deretan tepat 16 digit angka (dijalankan sebelum regex nomor HP)
  result = result.replace(/(?<!\d)\d{16}(?!\d)/g, '[NIK_DISAMARKAN]');

  // Sensor Nomor HP Indonesia (+628..., 628..., 08..., termasuk spasi/strip/titik)
  result = result.replace(
    /(?<!\d)(?:\+62|62|0)[\s\-.]*8[1-9](?:[\s\-.]*\d){6,11}(?!\d)/g,
    '[NO_HP_DISAMARKAN]'
  );

  return {
    maskedText: result,
    hadPII: result !== text
  };
};

/**
 * 4. Klasifikasi topik pertanyaan pengguna untuk analitik dashboard
 */
export const detectTopic = (text: string): string => {
  const lower = (text || '').toLowerCase();

  if (/\b(darurat|emergency|sar|polisi|polsek|puskesmas|ambulans|hilang|kecelakaan|posko|bantuan)\b/.test(lower)) {
    return 'darurat';
  }
  if (/\b(tiket|harga masuk|biaya|tarif|karcis|parkir|retribusi|htm|bayar)\b/.test(lower)) {
    return 'tiket';
  }
  if (/\b(aturan|larangan|etika|tata tertib|peraturan|boleh|dilarang|api unggun|sampah|jam tenang)\b/.test(lower)) {
    return 'aturan';
  }
  if (/\b(sewa|rental|tenda|sleeping bag|matras|kompor|nesting|flysheet|peralatan|alat camp)\b/.test(lower)) {
    return 'rental';
  }
  if (/\b(warung|makan|makanan|minum|kopi|kuliner|bakso|soto|kafe|jajan|sarapan)\b/.test(lower)) {
    return 'warung';
  }
  if (/\b(foto|fotografer|photographer|dokumentasi|kamera|jasa foto|prewedding)\b/.test(lower)) {
    return 'fotografer';
  }
  if (/\b(ground|zona|blok|kemah|camping|sungai|riverside|sunrise|stargazing|mushola|toilet|gazebo|gathering|anak)\b/.test(lower)) {
    return 'ground';
  }

  return 'umum';
};

/**
 * 5. Sanitasi & Validasi Output AI sebelum dikirim ke pengguna
 */
export const sanitizeAiOutput = (reply: string): string => {
  const fallback =
    'Maaf, saat ini Asisten Bedengan belum dapat memproses jawaban tersebut. Silakan ajukan pertanyaan lain seputar wisata Bumi Perkemahan Bedengan.';

  if (typeof reply !== 'string' || !reply.trim()) {
    return fallback;
  }

  let cleaned = reply
    // Hapus marker internal jika sampai bocor di respons model
    .replace(/<\s*\/?\s*user_question\s*>/gi, '')
    .replace(/<\s*\/?\s*system\s*>/gi, '')
    .replace(/===+\s*DATA RESMI BEDENGAN[\s\S]*?===+/gi, '')
    // Rapikan spasi dan baris kosong berlebih
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!cleaned) {
    return fallback;
  }

  if (cleaned.length > MAX_AI_OUTPUT_LENGTH) {
    cleaned = `${cleaned.slice(0, MAX_AI_OUTPUT_LENGTH - 3).trim()}...`;
  }

  return cleaned;
};

export default {
  MAX_AI_MESSAGE_LENGTH,
  validateAiMessage,
  detectPromptInjection,
  maskPII,
  detectTopic,
  sanitizeAiOutput
};
