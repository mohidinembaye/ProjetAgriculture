import { AppError } from '../utils/errors.js';

const MAX_TEXT_LENGTH = 600;
const CHUNK_MAX_LENGTH = 175;
const TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 heure
const MAX_CACHE_ENTRIES = 100;
const ALLOWED_LANGS = new Set(['fr', 'en']);

function splitIntoChunks(text, maxLen = CHUNK_MAX_LENGTH) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks = [];
  const sentences = clean.match(/[^.!?]+[.!?]*/g) || [clean];
  let current = '';

  for (const sentence of sentences) {
    const s = sentence.trim();
    if (!s) continue;
    if ((current + ' ' + s).trim().length <= maxLen) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        const words = s.split(' ');
        let part = '';
        for (const w of words) {
          if ((part + ' ' + w).trim().length <= maxLen) {
            part = (part + ' ' + w).trim();
          } else {
            if (part) chunks.push(part);
            part = w.slice(0, maxLen);
          }
        }
        current = part;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function createTtsService({
  fetchFn = globalThis.fetch,
  timeoutMs = TIMEOUT_MS,
  ttlMs = CACHE_TTL_MS,
  nowFn = () => Date.now()
} = {}) {
  const cache = new Map();

  function pruneCache(now) {
    for (const [k, v] of cache.entries()) {
      if (now - v.storedAt >= ttlMs) cache.delete(k);
    }
    while (cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      cache.delete(oldestKey);
    }
  }

  return {
    async synthesize({ text, lang = 'fr' } = {}) {
      if (typeof text !== 'string' || text.trim().length === 0) {
        throw new AppError(400, 'Le texte à lire est requis', 'INVALID_TTS_TEXT');
      }
      const cleanText = text.trim();
      if (cleanText.length > MAX_TEXT_LENGTH) {
        throw new AppError(400, `Le texte ne doit pas dépasser ${MAX_TEXT_LENGTH} caractères`, 'TTS_TEXT_TOO_LONG');
      }

      const normLang = String(lang || 'fr').trim().toLowerCase().slice(0, 2);
      if (!ALLOWED_LANGS.has(normLang)) {
        throw new AppError(400, 'Langue TTS non supportée (fr, en)', 'INVALID_TTS_LANG');
      }

      const cacheKey = `${normLang}:${cleanText}`;
      const now = nowFn();
      const hit = cache.get(cacheKey);
      if (hit && now - hit.storedAt < ttlMs) {
        return { buffer: hit.buffer, contentType: 'audio/mpeg', cached: true };
      }

      const chunks = splitIntoChunks(cleanText, CHUNK_MAX_LENGTH);
      const buffers = [];

      for (const chunk of chunks) {
        const url = new URL('https://translate.google.com/translate_tts');
        url.searchParams.set('ie', 'UTF-8');
        url.searchParams.set('tl', normLang);
        url.searchParams.set('client', 'tw-ob');
        url.searchParams.set('q', chunk);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetchFn(url.toString(), {
            signal: controller.signal,
            headers: {
              'User-Agent': 'Mozilla/5.0'
            }
          });
          if (!res || !res.ok) {
            throw new Error(`TTS upstream HTTP ${res?.status || 'error'}`);
          }
          const arr = await res.arrayBuffer();
          buffers.push(Buffer.from(arr));
        } finally {
          clearTimeout(timer);
        }
      }

      const combined = Buffer.concat(buffers);
      cache.set(cacheKey, { buffer: combined, storedAt: now });
      pruneCache(now);

      return { buffer: combined, contentType: 'audio/mpeg', cached: false };
    }
  };
}
