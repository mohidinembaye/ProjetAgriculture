import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  CloudSun,
  Droplets,
  Leaf,
  Loader2,
  Mic,
  Package,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  TrendingUp,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { apiRequest, resolveApiUrl } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from './ToastProvider.jsx';
import { getRegionBase } from '../utils/senegalRegions.js';

const QUICK_WOLOF_QUESTIONS = [
  {
    label: 'Taw ci Thiès',
    sub: 'Météo 7j',
    text: 'Naka la taw bi mel tay ci Thiès ?',
    region: 'Thiès',
    icon: CloudSun
  },
  {
    label: 'Njëgu soble',
    sub: 'Marché Dakar',
    text: 'Ñaata la soble di jar ci Dakar ?',
    region: 'Dakar',
    icon: TrendingUp
  },
  {
    label: 'Faj tamaate',
    sub: 'Diagnostic',
    text: 'Naka laa mëna fajee sama tamaate ?',
    region: 'Thiès',
    icon: Leaf
  },
  {
    label: 'Suuxal ndox',
    sub: 'Irrigation',
    text: 'Lan mooy ndox mi ma war a suuxal ?',
    region: 'Saint-Louis',
    icon: Droplets
  }
];

const VOICE_PROFILES = [
  { id: 'wo-galsenai', label: 'Wolof (F)', sub: 'GalsenAI', lang: 'wo', voice: 'galsenai' },
  { id: 'wo-alffa', label: 'Wolof (H)', sub: 'ALFFA', lang: 'wo', voice: 'alffa' },
  { id: 'fr', label: 'Français', sub: 'Claire', lang: 'fr', voice: 'galsenai' }
];

const INTENTION_ICON = {
  METEO: CloudSun,
  PRIX: TrendingUp,
  MALADIE: Leaf,
  IRRIGATION: Droplets,
  RENDEMENT: Leaf,
  BOUTIQUE: Package,
  AIDE: Sparkles
};

function formatTime(ts) {
  try {
    return new Date(ts || Date.now()).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

function buildLocalWolofFallback(question, regionName) {
  const q = (question || '').toLowerCase();
  const base = getRegionBase(regionName);

  if (q.includes('taw') || q.includes('naaj') || q.includes('meteo') || q.includes('météo') || q.includes('pluie')) {
    return {
      intention: 'METEO',
      reponse_wolof: `Ci ${base.region} tay, ${base.condition_wolof}. Tangoor bi ${base.temp_actuelle_c} degrés la.`,
      reponse_fr: `${base.region} : ${base.temp_actuelle_c}°C (${base.condition_fr}), pluie 7j : ${base.pluie_7j_mm} mm.`,
      donnees: {
        type: 'meteo',
        region: base.region,
        temp_c: base.temp_actuelle_c,
        pluie_7j_mm: base.pluie_7j_mm,
        humidite_pct: base.humidite_pct
      }
    };
  }

  if (q.includes('soble') || q.includes('jar') || q.includes('prix') || q.includes('ñaata') || q.includes('naata')) {
    return {
      intention: 'PRIX',
      reponse_wolof: 'Ci Dakar, kilo soble mi ngi jar 465 francs, mën na àgg 495 francs ci ayu-bés bii.',
      reponse_fr: 'Marché de Dakar : oignon à 465 FCFA/kg, projection 495 FCFA/kg (tendance hausse).',
      donnees: {
        type: 'prix',
        culture: 'OIGNON',
        marche: 'Dakar',
        prix_actuel_kg: 465,
        prix_projete_kg: 495,
        tendance: 'HAUSSE'
      }
    };
  }

  if (q.includes('faj') || q.includes('tamaate') || q.includes('feebar') || q.includes('maladie')) {
    return {
      intention: 'MALADIE',
      reponse_wolof: 'Dindi xob yi feebar, suuxal ci suuf ci suba te jëfandikoo bouillie bordelaise walla neem.',
      reponse_fr: 'Retirez les feuilles atteintes, arrosez au pied le matin et appliquez un fongicide préventif.',
      donnees: {
        type: 'traitement',
        culture: 'TOMATE',
        actions: ['Retirer les feuilles tachées', 'Arroser au pied entre 06h et 08h', 'Traitement préventif cuivre / neem']
      }
    };
  }

  if (q.includes('ndox') || q.includes('suuxal') || q.includes('irrig')) {
    return {
      intention: 'IRRIGATION',
      reponse_wolof: `Ci ${base.region}, soxla nga suuxal tool bi ci suba teel, diggante 6 heures ak 8 heures.`,
      reponse_fr: `${base.region} : besoin estimé 5,5 mm (5 500 L / 1 000 m²), créneau conseillé 06h00–08h00.`,
      donnees: {
        type: 'irrigation',
        besoin_mm: 5.5,
        volume_litres: 5500,
        creneau: '06h00 – 08h00'
      }
    };
  }

  return {
    intention: 'AIDE',
    reponse_wolof: 'Salaam aleekum. Laaj ma ci taw bi, njëgu màrse bi, feebaru garab yi walla ndox mi.',
    reponse_fr: 'Posez votre question en Wolof ou Français : météo, prix, maladies ou irrigation.',
    donnees: null
  };
}

function extractStructuredCardData(rawData, intention) {
  if (!rawData || typeof rawData !== 'object') return null;

  if (rawData.meteo && (intention === 'METEO' || (!rawData.plan && !rawData.prediction))) {
    return {
      type: 'meteo',
      region: rawData.region || 'Sénégal',
      temp_c: rawData.meteo.temp_actuelle_c ?? rawData.meteo.temp_moy_c,
      pluie_7j_mm: rawData.meteo.pluie_7j_mm,
      humidite_pct: rawData.meteo.humidite_pct
    };
  }
  if (rawData.prevision) {
    return {
      type: 'prix',
      culture: rawData.prevision.culture || rawData.culture,
      marche: rawData.prevision.marche || rawData.region,
      prix_actuel_kg: rawData.prevision.prix_actuel_kg,
      prix_projete_kg: rawData.prevision.prix_projete_kg,
      tendance: rawData.prevision.tendance
    };
  }
  if (rawData.maladie) {
    return {
      type: 'traitement',
      culture: rawData.maladie.culture || rawData.culture,
      maladie: rawData.maladie.maladie_detectee,
      actions: rawData.maladie.recommandations || []
    };
  }
  if (rawData.plan) {
    return {
      type: 'irrigation',
      besoin_mm: rawData.plan.besoin_mm,
      volume_litres: rawData.plan.volume_litres,
      creneau: rawData.plan.creneau_conseille
    };
  }
  if (rawData.prediction) {
    return {
      type: 'rendement',
      culture: rawData.prediction.culture || rawData.culture,
      rendement_estime_t: rawData.prediction.rendement_estime_t,
      rendement_unitaire_tha: rawData.prediction.rendement_unitaire_tha
    };
  }
  if (Array.isArray(rawData.produits) && rawData.produits.length > 0) {
    return { type: 'boutique', produits: rawData.produits };
  }
  return rawData;
}

function normalizeAssistantResponse(raw, question, regionName) {
  const payload = raw?.reponse || raw?.answer || raw?.assistant || raw || {};
  const wolof = payload.reponse_wolof || payload.wolof || raw?.reponse_wolof || raw?.wolof || '';
  const francais =
    payload.reponse_francais ||
    raw?.reponse_francais ||
    payload.reponse_fr ||
    payload.traduction_fr ||
    raw?.reponse_fr ||
    '';

  if (!wolof && !francais) {
    return buildLocalWolofFallback(question, regionName);
  }

  const intention = payload.intention || raw?.intention || 'CONSEIL';
  const rawDonnees = payload.donnees_associees || raw?.donnees_associees || payload.donnees || raw?.donnees || null;

  return {
    intention,
    reponse_wolof: wolof || francais,
    reponse_fr: francais || wolof,
    texte_vocal: payload.texte_vocal || raw?.texte_vocal || wolof || francais,
    donnees: extractStructuredCardData(rawDonnees, intention)
  };
}

function prepareSpeechText(rawText, lang = 'wo') {
  let out = String(rawText || '');
  if (lang === 'wo') {
    out = out
      .replace(/°C/g, ' degere ')
      .replace(/FCFA\s*\/\s*kg/gi, ' faraŋ ci kilo ')
      .replace(/FCFA/gi, ' faraŋ ')
      .replace(/km\/h/gi, ' kilomet ci waxtu ')
      .replace(/\b(\d+)\s*mm\b/gi, '$1 milimetar')
      .replace(/\b(\d+)\s*m²\b/gi, '$1 metar kaare')
      .replace(/\b(\d+)\s*L\b/gi, '$1 litar')
      .replace(/\b7j\b/gi, 'juróom-ñaari fan')
      .replace(/→/g, ', ba ')
      .replace(/•/g, ', ');
  } else {
    out = out
      .replace(/°C/g, ' degrés ')
      .replace(/FCFA\s*\/\s*kg/gi, ' francs CFA par kilo ')
      .replace(/FCFA/gi, ' francs CFA ')
      .replace(/km\/h/gi, ' kilomètres par heure ')
      .replace(/\b(\d+)\s*mm\b/gi, '$1 millimètres')
      .replace(/\b(\d+)\s*m²\b/gi, '$1 mètres carrés')
      .replace(/\b(\d+)\s*t\/ha\b/gi, '$1 tonnes par hectare')
      .replace(/\b(\d+)\s*L\b/gi, '$1 litres')
      .replace(/\b7j\b/gi, 'sept jours')
      .replace(/(\d{1,2})h\s*[–-]\s*(\d{1,2})h/gi, '$1 heures à $2 heures')
      .replace(/(\d+),(\d+)/g, '$1 virgule $2')
      .replace(/→/g, ' vers ')
      .replace(/•/g, ', ');
  }
  return out.replace(/\s+/g, ' ').trim();
}

function SoundwaveEqualizer({ size = 16 }) {
  return (
    <svg width={size} height={Math.round(size * 0.85)} viewBox="0 0 18 14" fill="none" aria-hidden="true">
      <rect x="1" y="4" width="2.5" height="6" rx="1.25" fill="currentColor">
        <animate attributeName="height" values="4;12;4" dur="0.7s" repeatCount="indefinite" />
        <animate attributeName="y" values="5;1;5" dur="0.7s" repeatCount="indefinite" />
      </rect>
      <rect x="5.5" y="2" width="2.5" height="10" rx="1.25" fill="currentColor">
        <animate attributeName="height" values="12;4;12" dur="0.6s" repeatCount="indefinite" />
        <animate attributeName="y" values="1;5;1" dur="0.6s" repeatCount="indefinite" />
      </rect>
      <rect x="10" y="3" width="2.5" height="8" rx="1.25" fill="currentColor">
        <animate attributeName="height" values="5;13;5" dur="0.8s" repeatCount="indefinite" />
        <animate attributeName="y" values="4.5;0.5;4.5" dur="0.8s" repeatCount="indefinite" />
      </rect>
      <rect x="14.5" y="5" width="2.5" height="4" rx="1.25" fill="currentColor">
        <animate attributeName="height" values="10;3;10" dur="0.65s" repeatCount="indefinite" />
        <animate attributeName="y" values="2;5.5;2" dur="0.65s" repeatCount="indefinite" />
      </rect>
    </svg>
  );
}

function LiveDataMiniCard({ donnees }) {
  if (!donnees || typeof donnees !== 'object') return null;

  const boxStyle = {
    marginTop: '0.6rem',
    padding: '0.52rem 0.7rem',
    borderRadius: '11px',
    background: 'var(--surface-container)',
    border: '1px solid var(--outline-variant)',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.45rem 0.65rem',
    alignItems: 'center',
    fontSize: '0.75rem',
    color: 'var(--on-surface)'
  };

  if (donnees.type === 'meteo' || donnees.temp_c !== undefined) {
    return (
      <div style={boxStyle}>
        <CloudSun size={14} color="var(--primary)" />
        <strong>{donnees.region || 'Sénégal'}</strong>
        <span className="mono">{donnees.temp_c}°C</span>
        {donnees.pluie_7j_mm !== undefined && <span className="mono">{donnees.pluie_7j_mm} mm / 7j</span>}
        {donnees.humidite_pct !== undefined && <span className="mono">{donnees.humidite_pct}%</span>}
      </div>
    );
  }

  if (donnees.type === 'prix' || donnees.prix_actuel_kg !== undefined) {
    return (
      <div style={boxStyle}>
        <TrendingUp size={14} color="var(--primary)" />
        <strong>{donnees.culture} • {donnees.marche}</strong>
        <span className="mono">{donnees.prix_actuel_kg} → {donnees.prix_projete_kg} FCFA/kg</span>
        {donnees.tendance && <span className="badge mono">{donnees.tendance}</span>}
      </div>
    );
  }

  if (donnees.type === 'irrigation' || donnees.besoin_mm !== undefined) {
    return (
      <div style={boxStyle}>
        <Droplets size={14} color="var(--primary)" />
        <strong className="mono">{donnees.besoin_mm} mm</strong>
        {donnees.volume_litres !== undefined && <span className="mono">{donnees.volume_litres} L</span>}
        {donnees.creneau && <span>{donnees.creneau}</span>}
      </div>
    );
  }

  if (donnees.type === 'rendement' && donnees.rendement_estime_t !== undefined) {
    return (
      <div style={boxStyle}>
        <Leaf size={14} color="var(--primary)" />
        <strong>{donnees.culture}</strong>
        <span className="mono">{donnees.rendement_estime_t} t ({donnees.rendement_unitaire_tha} t/ha)</span>
      </div>
    );
  }

  if (donnees.type === 'boutique' && Array.isArray(donnees.produits)) {
    return (
      <div style={boxStyle}>
        <Package size={14} color="var(--primary)" />
        {donnees.produits.slice(0, 2).map((p, idx) => (
          <span key={p.id || idx} className="mono">
            {p.titre} ({p.prix_unitaire} FCFA)
          </span>
        ))}
      </div>
    );
  }

  if (Array.isArray(donnees.actions) && donnees.actions.length > 0) {
    return (
      <div style={{ ...boxStyle, flexDirection: 'column', alignItems: 'flex-start', gap: '0.28rem' }}>
        <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <Leaf size={14} color="var(--primary)" /> {donnees.maladie || donnees.culture}
        </div>
        <ul style={{ margin: 0, paddingLeft: '1.1rem', lineHeight: 1.4 }}>
          {donnees.actions.slice(0, 3).map((a, idx) => (
            <li key={idx}>{a}</li>
          ))}
        </ul>
      </div>
    );
  }

  return null;
}

function createWelcomeMessage() {
  return {
    id: 'welcome',
    role: 'assistant',
    intention: 'AIDE',
    ts: Date.now(),
    reponse_wolof: 'Salaam aleekum! Man la Sunu IA. Laaj ma ci taw bi, njëgu màrse bi, feebaru garab yi walla ndox mi.',
    reponse_fr: 'Posez votre question en Wolof ou en Français. Voix native GalsenAI et ALFFA intégrées.',
    donnees: null
  };
}

function AssistantCore({ embedded = false, onClose = null }) {
  const { user, token } = useAuth();
  const toast = useToast();
  const defaultRegion = user?.region || 'Thiès';

  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordedSeconds, setRecordedSeconds] = useState(0);
  const [audioClipUrl, setAudioClipUrl] = useState(null);
  const [speakingId, setSpeakingId] = useState(null);
  const [speechPaused, setSpeechPaused] = useState(false);
  const [ttsLoadingId, setTtsLoadingId] = useState(null);
  const [activeEngineLabel, setActiveEngineLabel] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [voiceProfileId, setVoiceProfileId] = useState('wo-galsenai');
  const [speechRate, setSpeechRate] = useState(1.0);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [messages, setMessages] = useState([createWelcomeMessage()]);

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const listRef = useRef(null);
  const speechSeqRef = useRef({ activeId: null, cancelled: false });
  const ttsAudioRef = useRef(null);
  const ttsBlobUrlRef = useRef(null);

  const activeProfile = VOICE_PROFILES.find((p) => p.id === voiceProfileId) || VOICE_PROFILES[0];
  const isWelcomeOnly = messages.length === 1 && messages[0].id === 'welcome';

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      stopSpeaking();
    };
  }, []);

  function stopSpeaking() {
    speechSeqRef.current.cancelled = true;
    speechSeqRef.current.activeId = null;
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.pause();
        ttsAudioRef.current.currentTime = 0;
      } catch {}
      ttsAudioRef.current = null;
    }
    if (ttsBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(ttsBlobUrlRef.current);
      } catch {}
      ttsBlobUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setTtsLoadingId(null);
    setSpeakingId(null);
    setSpeechPaused(false);
    setActiveEngineLabel('');
  }

  function handleResetConversation() {
    stopSpeaking();
    setMessages([createWelcomeMessage()]);
    if (audioClipUrl) {
      URL.revokeObjectURL(audioClipUrl);
      setAudioClipUrl(null);
    }
  }

  async function speakMessage(msg) {
    stopSpeaking();
    const profile = activeProfile;
    const rawText = profile.lang === 'wo' ? msg.reponse_wolof || msg.reponse_fr : msg.reponse_fr || msg.reponse_wolof;
    const cleanedText = prepareSpeechText(rawText, profile.lang).slice(0, 560);
    if (!cleanedText) return;

    speechSeqRef.current = { activeId: msg.id, cancelled: false };
    setTtsLoadingId(msg.id);

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(resolveApiUrl('/api/ia/tts'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: cleanedText,
          lang: profile.lang,
          voice: profile.voice
        })
      });

      if (!res.ok) throw new Error('TTS unavailable');
      if (speechSeqRef.current.cancelled || speechSeqRef.current.activeId !== msg.id) return;

      const engineHeader = res.headers.get('x-tts-engine') || '';
      if (engineHeader.includes('galsenai')) setActiveEngineLabel('Wolof • GalsenAI');
      else if (engineHeader.includes('alffa')) setActiveEngineLabel('Wolof • ALFFA');
      else if (engineHeader.includes('fallback')) setActiveEngineLabel('Repli FR');
      else setActiveEngineLabel('Français');

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      ttsBlobUrlRef.current = url;

      const audio = new Audio(url);
      audio.playbackRate = speechRate;
      ttsAudioRef.current = audio;

      audio.onplay = () => {
        setTtsLoadingId(null);
        setSpeakingId(msg.id);
        setSpeechPaused(false);
      };
      audio.onended = () => {
        if (ttsBlobUrlRef.current === url) {
          URL.revokeObjectURL(url);
          ttsBlobUrlRef.current = null;
        }
        ttsAudioRef.current = null;
        setSpeakingId(null);
        setSpeechPaused(false);
        setActiveEngineLabel('');
      };
      audio.onerror = () => {
        stopSpeaking();
        toast.info('Lecture audio indisponible.');
      };

      await audio.play();
    } catch {
      if (speechSeqRef.current.cancelled || speechSeqRef.current.activeId !== msg.id) return;
      stopSpeaking();
      toast.info('La synthèse vocale est momentanément indisponible.');
    }
  }

  function handleSpeak(msg) {
    if (speakingId === msg.id || ttsLoadingId === msg.id) {
      stopSpeaking();
      return;
    }
    speakMessage(msg);
  }

  function handleTogglePause() {
    if (!ttsAudioRef.current || !speakingId) return;
    if (speechPaused) {
      ttsAudioRef.current.play().catch(() => {});
      setSpeechPaused(false);
    } else {
      ttsAudioRef.current.pause();
      setSpeechPaused(true);
    }
  }

  async function submitQuestion(textToAsk, regionOverride = null) {
    const clean = (textToAsk ?? question).trim();
    if (!clean || sending) return;

    const base = getRegionBase(regionOverride || defaultRegion);
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean, ts: Date.now() }]);
    setQuestion('');
    setSending(true);

    try {
      const res = await apiRequest('/api/ia/assistant-wolof', {
        method: 'POST',
        token: token || undefined,
        body: {
          question: clean,
          langue: 'wo',
          region: base.region,
          latitude: base.latitude,
          longitude: base.longitude
        }
      });
      const normalized = normalizeAssistantResponse(res, clean, base.region);
      const assistantMsg = { id: `a-${Date.now()}`, role: 'assistant', ts: Date.now(), ...normalized };
      setMessages((prev) => [...prev, assistantMsg]);
      if (autoSpeak) speakMessage(assistantMsg);
    } catch {
      const fallback = buildLocalWolofFallback(clean, base.region);
      const assistantMsg = { id: `a-${Date.now()}`, role: 'assistant', ts: Date.now(), ...fallback };
      setMessages((prev) => [...prev, assistantMsg]);
      if (autoSpeak) speakMessage(assistantMsg);
    } finally {
      setSending(false);
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    setRecording(false);
  }

  async function handleToggleMic() {
    if (recording) {
      stopRecording();
      return;
    }

    const SpeechRecognition =
      typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (SpeechRecognition) {
      try {
        const rec = new SpeechRecognition();
        rec.lang = 'fr-FR';
        rec.interimResults = true;
        rec.continuous = false;
        let finalTranscript = '';

        rec.onstart = () => {
          setRecording(true);
          setRecordedSeconds(0);
          timerRef.current = setInterval(() => setRecordedSeconds((s) => s + 1), 1000);
        };

        rec.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) finalTranscript += transcript;
            else interim += transcript;
          }
          setQuestion((finalTranscript || interim).trim());
        };

        rec.onerror = () => {
          stopRecording();
          toast.info('Micro indisponible : sélectionnez une question rapide.');
        };

        rec.onend = () => {
          stopRecording();
          if (finalTranscript.trim()) submitQuestion(finalTranscript.trim());
        };

        recognitionRef.current = rec;
        rec.start();
        return;
      } catch {}
    }

    if (navigator?.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        audioChunksRef.current = [];

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          if (audioClipUrl) URL.revokeObjectURL(audioClipUrl);
          setAudioClipUrl(URL.createObjectURL(blob));
          toast.success('Audio enregistré.');
        };

        mediaRecorderRef.current = recorder;
        recorder.start();
        setRecording(true);
        setRecordedSeconds(0);
        timerRef.current = setInterval(() => setRecordedSeconds((s) => s + 1), 1000);
      } catch {
        toast.info('Autorisez le micro ou utilisez les questions rapides.');
      }
    } else {
      toast.info('Dictée non supportée : utilisez les questions rapides.');
    }
  }

  return (
    <div className="sunu-chat-root">
      {/* En-tête premium */}
      <div className="sunu-chat-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.68rem', minWidth: 0 }}>
          <div className={`sunu-chat-avatar ${speakingId || ttsLoadingId || recording ? 'sunu-chat-avatar--active' : ''}`}>
            <Leaf size={18} aria-hidden="true" />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span>Sunu IA</span>
              <span
                className="mono"
                style={{
                  fontSize: '0.6rem',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  padding: '0.12rem 0.42rem',
                  borderRadius: '9999px',
                  background: 'rgba(16, 185, 129, 0.16)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  color: '#34D399'
                }}
              >
                WOLOF
              </span>
              {speakingId && (
                <span style={{ color: '#34D399', display: 'inline-flex', alignItems: 'center' }}>
                  <SoundwaveEqualizer size={15} />
                </span>
              )}
              {ttsLoadingId && <Loader2 size={13} color="#34D399" className="spin-icon" />}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'rgba(246,248,247,0.72)', display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '1px' }}>
              <span className="pulse-dot" style={{ width: '6px', height: '6px', background: recording ? '#F87171' : '#10B981' }} />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {ttsLoadingId
                  ? 'Génération voix Wolof...'
                  : speakingId
                  ? activeEngineLabel || 'Lecture active'
                  : recording
                  ? `Écoute en cours (${recordedSeconds}s)`
                  : `${activeProfile.label} • ${activeProfile.sub}`}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexShrink: 0 }}>
          {!isWelcomeOnly && (
            <button
              type="button"
              className="sunu-chat-icon-btn"
              aria-label="Nouvelle conversation"
              title="Nouvelle conversation"
              onClick={handleResetConversation}
            >
              <RotateCcw size={14} />
            </button>
          )}
          <button
            type="button"
            className={`sunu-chat-icon-btn ${showSettings ? 'sunu-chat-icon-btn--active' : ''}`}
            aria-label="Réglages de la voix"
            aria-expanded={showSettings}
            onClick={() => setShowSettings((v) => !v)}
          >
            <SlidersHorizontal size={14} />
          </button>
          {onClose && (
            <button
              type="button"
              className="sunu-chat-icon-btn"
              aria-label="Fermer Sunu IA"
              onClick={() => {
                stopSpeaking();
                onClose();
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Sélecteur segmenté de voix */}
      <div className="sunu-voice-strip">
        <div className="sunu-voice-segmented" role="group" aria-label="Choix de la voix">
          {VOICE_PROFILES.map((p) => {
            const active = p.id === voiceProfileId;
            return (
              <button
                key={p.id}
                type="button"
                className={`sunu-voice-seg-btn ${active ? 'active' : ''}`}
                aria-pressed={active}
                onClick={() => setVoiceProfileId(p.id)}
              >
                <span style={{ fontSize: '0.73rem', fontWeight: 700 }}>{p.label}</span>
                <span className="mono" style={{ fontSize: '0.62rem', opacity: active ? 0.85 : 0.7 }}>{p.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Réglages avancés */}
      {showSettings && (
        <div className="sunu-chat-settings">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <span style={{ fontWeight: 700, color: 'var(--on-surface-variant)' }}>Vitesse</span>
            {[0.85, 1.0, 1.15].map((r) => (
              <button
                key={r}
                type="button"
                className={`filter-chip mono ${speechRate === r ? 'active' : ''}`}
                style={{ minHeight: '24px', padding: '0.1rem 0.48rem', fontSize: '0.69rem' }}
                onClick={() => {
                  setSpeechRate(r);
                  if (ttsAudioRef.current) ttsAudioRef.current.playbackRate = r;
                }}
              >
                {r}×
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`filter-chip ${autoSpeak ? 'active' : ''}`}
            style={{ minHeight: '24px', padding: '0.1rem 0.58rem', fontSize: '0.69rem' }}
            onClick={() => setAutoSpeak((v) => !v)}
          >
            {autoSpeak ? 'Auto-lecture ON' : 'Auto-lecture OFF'}
          </button>
        </div>
      )}

      {/* Fil de conversation */}
      <div
        ref={listRef}
        className="sunu-chat-feed"
        style={{
          minHeight: embedded ? '290px' : undefined,
          maxHeight: embedded ? '450px' : undefined
        }}
      >
        {isWelcomeOnly ? (
          <div className="sunu-welcome-card surface-enter">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div className="sunu-welcome-orb">
                <Sparkles size={20} aria-hidden="true" />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--on-surface)' }}>
                  Salaam aleekum
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--on-surface-variant)' }}>
                  Votre conseiller agricole vocal en Wolof
                </div>
              </div>
            </div>

            <div style={{ fontSize: '0.84rem', lineHeight: 1.48, color: 'var(--on-surface)' }}>
              {messages[0].reponse_wolof}
            </div>

            <div className="sunu-msg-fr-quote" style={{ marginTop: 0 }}>
              {messages[0].reponse_fr}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
              <button
                type="button"
                className={`sunu-audio-pill ${speakingId === 'welcome' ? 'sunu-audio-pill--active' : ''}`}
                onClick={() => handleSpeak(messages[0])}
              >
                {ttsLoadingId === 'welcome' ? (
                  <Loader2 size={12} className="spin-icon" />
                ) : speakingId === 'welcome' ? (
                  <VolumeX size={12} />
                ) : (
                  <Volume2 size={12} />
                )}
                <span>{ttsLoadingId === 'welcome' ? 'Voix...' : speakingId === 'welcome' ? 'Stop' : 'Déggal'}</span>
              </button>
            </div>

            <div className="sunu-quick-grid">
              {QUICK_WOLOF_QUESTIONS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.text}
                    type="button"
                    className="sunu-quick-tile"
                    disabled={sending}
                    onClick={() => submitQuestion(item.text, item.region)}
                  >
                    <span className="sunu-quick-tile-icon">
                      <Icon size={14} aria-hidden="true" />
                    </span>
                    <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                      <span style={{ fontSize: '0.76rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.label}
                      </span>
                      <span style={{ fontSize: '0.65rem', color: 'var(--on-surface-variant)' }}>
                        {item.sub}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            if (m.role === 'user') {
              return (
                <div key={m.id} className="sunu-msg-user surface-enter">
                  <div className="sunu-msg-user-bubble">{m.text}</div>
                  <span className="sunu-msg-time mono">{formatTime(m.ts)}</span>
                </div>
              );
            }

            const IntentIcon = INTENTION_ICON[m.intention] || Sparkles;
            const isSpeakingThis = speakingId === m.id;
            const isLoadingThis = ttsLoadingId === m.id;

            return (
              <div key={m.id} className="sunu-msg-assistant-row surface-enter">
                <div className="sunu-msg-assistant-mini-avatar" aria-hidden="true">
                  <Leaf size={13} />
                </div>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                  <div className={`sunu-msg-assistant-card ${isSpeakingThis ? 'sunu-msg-assistant-card--speaking' : ''}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.45rem', marginBottom: '0.45rem' }}>
                      <span
                        className="mono"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.28rem',
                          fontSize: '0.64rem',
                          fontWeight: 700,
                          color: 'var(--primary)',
                          background: 'rgba(16, 185, 129, 0.1)',
                          border: '1px solid rgba(16, 185, 129, 0.24)',
                          padding: '0.15rem 0.48rem',
                          borderRadius: '9999px',
                          textTransform: 'uppercase'
                        }}
                      >
                        <IntentIcon size={11} aria-hidden="true" />
                        <span>{m.intention || 'WOLOF'}</span>
                      </span>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem' }}>
                        {isSpeakingThis && (
                          <button
                            type="button"
                            onClick={handleTogglePause}
                            aria-label={speechPaused ? 'Reprendre' : 'Pause'}
                            className="sunu-audio-pill"
                            style={{ width: '26px', padding: 0, justifyContent: 'center' }}
                          >
                            {speechPaused ? <Play size={11} /> : <Pause size={11} />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSpeak(m)}
                          className={`sunu-audio-pill ${isSpeakingThis ? 'sunu-audio-pill--active' : ''}`}
                        >
                          {isLoadingThis ? (
                            <Loader2 size={11} className="spin-icon" />
                          ) : isSpeakingThis ? (
                            <VolumeX size={11} />
                          ) : (
                            <Volume2 size={11} />
                          )}
                          <span>{isLoadingThis ? 'Voix...' : isSpeakingThis ? 'Stop' : 'Déggal'}</span>
                        </button>
                      </div>
                    </div>

                    <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--on-surface)', lineHeight: 1.48 }}>
                      {m.reponse_wolof}
                    </div>

                    <div className="sunu-msg-fr-quote">{m.reponse_fr}</div>

                    <LiveDataMiniCard donnees={m.donnees} />

                    {isSpeakingThis && !speechPaused && <div className="sunu-msg-progress" aria-hidden="true" />}
                  </div>
                  <span className="sunu-msg-time mono">{formatTime(m.ts)}</span>
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div className="sunu-msg-assistant-row surface-enter" aria-live="polite">
            <div className="sunu-msg-assistant-mini-avatar" aria-hidden="true">
              <Leaf size={13} />
            </div>
            <div className="sunu-typing-dots" aria-label="Sunu IA réfléchit">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>

      {audioClipUrl && (
        <div style={{ padding: '0.35rem 0.9rem', background: 'var(--surface-container-lowest)', borderTop: '1px solid var(--outline-variant)' }}>
          <audio controls src={audioClipUrl} style={{ width: '100%', height: '30px' }} />
        </div>
      )}

      {/* Raccourcis compacts une fois la discussion lancée */}
      {!isWelcomeOnly && (
        <div className="sunu-quick-bar">
          {QUICK_WOLOF_QUESTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.text}
                type="button"
                className="sunu-quick-chip"
                disabled={sending}
                onClick={() => submitQuestion(item.text, item.region)}
              >
                <Icon size={12} color="var(--primary)" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Barre de saisie moderne avec micro intégré */}
      <form
        className="sunu-composer-wrap"
        style={{ borderTop: isWelcomeOnly ? '1px solid var(--outline-variant)' : 'none', paddingTop: isWelcomeOnly ? '0.68rem' : '0.45rem' }}
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(question);
        }}
      >
        <div className={`sunu-composer ${recording ? 'sunu-composer--recording' : ''}`}>
          <button
            type="button"
            className={`sunu-mic-btn ${recording ? 'sunu-mic-btn--recording' : ''}`}
            onClick={handleToggleMic}
            aria-label={recording ? 'Arrêter' : 'Parler en Wolof'}
          >
            {recording ? <Square size={13} /> : <Mic size={16} />}
          </button>

          <input
            type="text"
            aria-label="Votre question en Wolof ou en Français"
            placeholder={recording ? `Parlez maintenant (${recordedSeconds}s)...` : 'Laaj ci Wolof walla Français...'}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              padding: '0.42rem 0.3rem',
              fontSize: '0.85rem',
              outline: 'none',
              boxShadow: 'none',
              minHeight: '36px'
            }}
          />

          <button
            type="submit"
            disabled={sending || !question.trim()}
            aria-label="Envoyer"
            className={`sunu-send-btn ${!sending && question.trim() ? 'sunu-send-btn--ready' : ''}`}
          >
            <ArrowUp size={17} />
          </button>
        </div>
      </form>
    </div>
  );
}

export function WolofVoiceAssistant({ mode = 'floating' }) {
  const [open, setOpen] = useState(false);

  if (mode === 'embedded') {
    return (
      <section
        className="card"
        style={{ padding: 0, overflow: 'hidden', borderRadius: '22px', border: '1px solid rgba(15, 107, 70, 0.16)' }}
        aria-label="Assistant IA Vocal en Wolof"
      >
        <AssistantCore embedded={true} />
      </section>
    );
  }

  return (
    <>
      {open && (
        <aside className="wolof-drawer" aria-label="Assistant IA Wolof">
          <AssistantCore embedded={false} onClose={() => setOpen(false)} />
        </aside>
      )}

      {!open && (
        <div className="wolof-fab-wrap">
          <button type="button" className="wolof-fab-label" onClick={() => setOpen(true)}>
            <span className="pulse-dot" style={{ width: '7px', height: '7px', background: '#10B981' }} />
            <span>Sunu IA • Wolof</span>
          </button>
          <button
            type="button"
            className="wolof-fab-btn"
            aria-label="Ouvrir l’assistant vocal IA en Wolof"
            onClick={() => setOpen(true)}
          >
            <Mic size={24} />
          </button>
        </div>
      )}
    </>
  );
}
