import { AppError } from '../utils/errors.js';

const MAX_TEXT_LENGTH = 600;
const CHUNK_MAX_LENGTH = 175;
const GOOGLE_TIMEOUT_MS = 6000;
const WOLOF_CALL_TIMEOUT_MS = 25000;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 heure
const MAX_CACHE_ENTRIES = 100;
const ALLOWED_LANGS = new Set(['wo', 'fr', 'en']);

const WOLOF_SPACE_BASE = 'https://abdazizsall-wolof-pocket-tts-demo.hf.space';
const WOLOF_VOICES = {
  galsenai: 'Voice 1 (galsenai, female)',
  alffa: 'Voice 2 (ALFFA speaker 10)'
};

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

function parseGradioSseAudioUrl(sseText) {
  const lines = String(sseText || '').split('\n');
  let lastData = null;
  for (const line of lines) {
    if (line.startsWith('data:')) {
      lastData = line.slice(5).trim();
    }
  }
  if (!lastData) throw new Error('Réponse Gradio Wolof TTS vide');
  const parsed = JSON.parse(lastData);
  const first = Array.isArray(parsed) ? parsed[0] : null;
  const audioUrl = first?.url || '';
  if (!audioUrl || !audioUrl.startsWith(WOLOF_SPACE_BASE)) {
    throw new Error('URL audio Wolof TTS invalide');
  }
  return audioUrl;
}

export function createTtsService({
  fetchFn = globalThis.fetch,
  googleTimeoutMs = GOOGLE_TIMEOUT_MS,
  wolofTimeoutMs = WOLOF_CALL_TIMEOUT_MS,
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

  async function synthesizeWolofPocket(text, voiceKey = 'galsenai') {
    const voiceLabel = WOLOF_VOICES[voiceKey] || WOLOF_VOICES.galsenai;

    // Étape 1 : lancer la synthèse sur le Space Gradio GalsenAI/ALFFA
    const initController = new AbortController();
    const initTimer = setTimeout(() => initController.abort(), 10000);
    let eventId = '';
    try {
      const initRes = await fetchFn(`${WOLOF_SPACE_BASE}/gradio_api/call/synthesize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: [text, voiceLabel] }),
        signal: initController.signal
      });
      if (!initRes || !initRes.ok) {
        throw new Error(`Wolof TTS init HTTP ${initRes?.status || 'error'}`);
      }
      const initJson = await initRes.json();
      eventId = String(initJson?.event_id || '').trim();
      if (!eventId || !/^[a-zA-Z0-9_-]+$/.test(eventId)) {
        throw new Error('event_id Wolof TTS invalide');
      }
    } finally {
      clearTimeout(initTimer);
    }

    // Étape 2 : récupérer le résultat SSE avec l'URL du fichier WAV
    const pollController = new AbortController();
    const pollTimer = setTimeout(() => pollController.abort(), wolofTimeoutMs);
    let audioUrl = '';
    try {
      const pollRes = await fetchFn(`${WOLOF_SPACE_BASE}/gradio_api/call/synthesize/${eventId}`, {
        signal: pollController.signal
      });
      if (!pollRes || !pollRes.ok) {
        throw new Error(`Wolof TTS SSE HTTP ${pollRes?.status || 'error'}`);
      }
      const sseText = await pollRes.text();
      audioUrl = parseGradioSseAudioUrl(sseText);
    } finally {
      clearTimeout(pollTimer);
    }

    // Étape 3 : télécharger le flux WAV
    const fileController = new AbortController();
    const fileTimer = setTimeout(() => fileController.abort(), 10000);
    try {
      const fileRes = await fetchFn(audioUrl, { signal: fileController.signal });
      if (!fileRes || !fileRes.ok) {
        throw new Error(`Wolof TTS audio HTTP ${fileRes?.status || 'error'}`);
      }
      const arr = await fileRes.arrayBuffer();
      return {
        buffer: Buffer.from(arr),
        contentType: 'audio/wav',
        engine: `wolof-pocket-tts-${voiceKey}`
      };
    } finally {
      clearTimeout(fileTimer);
    }
  }

  async function synthesizeGoogle(text, lang = 'fr') {
    const chunks = splitIntoChunks(text, CHUNK_MAX_LENGTH);
    const buffers = [];

    for (const chunk of chunks) {
      const url = new URL('https://translate.google.com/translate_tts');
      url.searchParams.set('ie', 'UTF-8');
      url.searchParams.set('tl', lang);
      url.searchParams.set('client', 'tw-ob');
      url.searchParams.set('q', chunk);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), googleTimeoutMs);
      try {
        const res = await fetchFn(url.toString(), {
          signal: controller.signal,
          headers: { 'User-Agent': 'Mozilla/5.0' }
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

    return {
      buffer: Buffer.concat(buffers),
      contentType: 'audio/mpeg',
      engine: `google-tts-${lang}`
    };
  }

  return {
    async synthesize({ text, lang = 'wo', voice = 'galsenai' } = {}) {
      if (typeof text !== 'string' || text.trim().length === 0) {
        throw new AppError(400, 'Le texte à lire est requis', 'INVALID_TTS_TEXT');
      }
      const cleanText = text.trim();
      if (cleanText.length > MAX_TEXT_LENGTH) {
        throw new AppError(400, `Le texte ne doit pas dépasser ${MAX_TEXT_LENGTH} caractères`, 'TTS_TEXT_TOO_LONG');
      }

      const normLang = String(lang || 'wo').trim().toLowerCase().slice(0, 2);
      if (!ALLOWED_LANGS.has(normLang)) {
        throw new AppError(400, 'Langue TTS non supportée (wo, fr, en)', 'INVALID_TTS_LANG');
      }

      const normVoice = String(voice || 'galsenai').trim().toLowerCase();
      const safeVoice = WOLOF_VOICES[normVoice] ? normVoice : 'galsenai';

      const cacheKey = `${normLang}:${safeVoice}:${cleanText}`;
      const now = nowFn();
      const hit = cache.get(cacheKey);
      if (hit && now - hit.storedAt < ttlMs) {
        return { ...hit.data, cached: true };
      }

      let result;
      if (normLang === 'wo') {
        try {
          result = await synthesizeWolofPocket(cleanText, safeVoice);
        } catch {
          // Repli propre vers la voix française claire si le Space Wolof est temporairement occupé
          const fb = await synthesizeGoogle(cleanText, 'fr');
          result = { ...fb, engine: 'google-tts-fr-fallback' };
        }
      } else {
        result = await synthesizeGoogle(cleanText, normLang);
      }

      cache.set(cacheKey, { data: result, storedAt: now });
      pruneCache(now);
      return { ...result, cached: false };
    }
  };
}
