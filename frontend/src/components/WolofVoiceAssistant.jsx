import React, { useEffect, useRef, useState } from 'react';
import {
  CloudSun,
  Droplets,
  Leaf,
  Loader2,
  Mic,
  Package,
  Pause,
  Play,
  Send,
  SlidersHorizontal,
  Square,
  TrendingUp,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from './ToastProvider.jsx';
import { getRegionBase } from '../utils/senegalRegions.js';

const QUICK_WOLOF_QUESTIONS = [
  { label: 'Taw ci Thiès', text: 'Naka la taw bi mel tay ci Thiès ?', region: 'Thiès', icon: CloudSun },
  { label: 'Njëgu soble', text: 'Ñaata la soble di jar ci Dakar ?', region: 'Dakar', icon: TrendingUp },
  { label: 'Faj tamaate', text: 'Naka laa mëna fajee sama tamaate ?', region: 'Thiès', icon: Leaf },
  { label: 'Suuxal ndox', text: 'Lan mooy ndox mi ma war a suuxal ?', region: 'Saint-Louis', icon: Droplets }
];

const VOICE_PROFILES = [
  { id: 'wo-galsenai', label: 'Wolof (F)', sub: 'GalsenAI', lang: 'wo', voice: 'galsenai' },
  { id: 'wo-alffa', label: 'Wolof (H)', sub: 'ALFFA', lang: 'wo', voice: 'alffa' },
  { id: 'fr', label: 'Français', sub: 'Claire', lang: 'fr', voice: 'galsenai' }
];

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

function SoundwaveEqualizer() {
  return (
    <svg width="16" height="14" viewBox="0 0 18 14" fill="none" aria-hidden="true">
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

function BotAvatar({ active = false }) {
  return (
    <div
      style={{
        width: '36px',
        height: '36px',
        borderRadius: '12px',
        background: active ? 'linear-gradient(135deg, #10B981, #0F6B46)' : 'rgba(16, 185, 129, 0.16)',
        border: '1px solid rgba(16, 185, 129, 0.45)',
        color: active ? '#FFFFFF' : '#10B981',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        transition: 'background 200ms ease, transform 200ms ease'
      }}
    >
      <Leaf size={18} aria-hidden="true" />
    </div>
  );
}

function LiveDataMiniCard({ donnees }) {
  if (!donnees || typeof donnees !== 'object') return null;

  const boxStyle = {
    marginTop: '0.55rem',
    padding: '0.55rem 0.72rem',
    borderRadius: '10px',
    background: '#F4F7F5',
    border: '1px solid var(--outline-variant)',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.55rem',
    alignItems: 'center',
    fontSize: '0.76rem',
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
      <div style={{ ...boxStyle, flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}>
        <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <Leaf size={14} color="var(--primary)" /> {donnees.maladie || donnees.culture}
        </div>
        <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
          {donnees.actions.slice(0, 3).map((a, idx) => (
            <li key={idx}>{a}</li>
          ))}
        </ul>
      </div>
    );
  }

  return null;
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
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      intention: 'AIDE',
      reponse_wolof: 'Salaam aleekum! Man la Sunu IA. Laaj ma ci taw bi, njëgu màrse bi, feebaru garab yi walla ndox mi.',
      reponse_fr: 'Bonjour ! Posez votre question en Wolof ou en Français (voix native GalsenAI / ALFFA).',
      donnees: null
    }
  ]);

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const listRef = useRef(null);
  const speechSeqRef = useRef({ activeId: null, cancelled: false });
  const ttsAudioRef = useRef(null);
  const ttsBlobUrlRef = useRef(null);

  const activeProfile = VOICE_PROFILES.find((p) => p.id === voiceProfileId) || VOICE_PROFILES[0];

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

      const res = await fetch('/api/ia/tts', {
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
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }]);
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
      const assistantMsg = { id: `a-${Date.now()}`, role: 'assistant', ...normalized };
      setMessages((prev) => [...prev, assistantMsg]);
      if (autoSpeak) speakMessage(assistantMsg);
    } catch {
      const fallback = buildLocalWolofFallback(clean, base.region);
      const assistantMsg = { id: `a-${Date.now()}`, role: 'assistant', ...fallback };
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
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#F6F8F7' }}>
      {/* En-tête premium sobre */}
      <div
        style={{
          background: 'linear-gradient(135deg, #091310 0%, #0F261D 100%)',
          color: '#FFFFFF',
          padding: '1rem 1.15rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          borderBottom: '1px solid rgba(16, 185, 129, 0.2)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
          <BotAvatar active={Boolean(speakingId || ttsLoadingId || recording)} />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span>Sunu IA</span>
              {speakingId && (
                <span style={{ color: '#10B981', display: 'inline-flex', alignItems: 'center' }}>
                  <SoundwaveEqualizer />
                </span>
              )}
              {ttsLoadingId && <Loader2 size={14} color="#10B981" className="spin-icon" />}
            </div>
            <div style={{ fontSize: '0.73rem', color: 'rgba(246,248,247,0.72)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span className="pulse-dot" style={{ width: '6px', height: '6px', background: '#10B981' }} />
              <span>
                {ttsLoadingId
                  ? 'Génération voix Wolof...'
                  : speakingId
                  ? activeEngineLabel || 'Lecture active'
                  : recording
                  ? `Écoute (${recordedSeconds}s)...`
                  : `${activeProfile.label} • ${activeProfile.sub}`}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <button
            type="button"
            aria-label="Réglages de la voix"
            aria-expanded={showSettings}
            onClick={() => setShowSettings((v) => !v)}
            style={{
              background: showSettings ? 'rgba(16,185,129,0.22)' : 'rgba(255,255,255,0.06)',
              border: showSettings ? '1px solid #10B981' : '1px solid rgba(255,255,255,0.14)',
              color: showSettings ? '#10B981' : '#FFFFFF',
              borderRadius: '10px',
              width: '34px',
              height: '34px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <SlidersHorizontal size={15} />
          </button>
          {onClose && (
            <button
              type="button"
              aria-label="Fermer Sunu IA"
              onClick={() => {
                stopSpeaking();
                onClose();
              }}
              style={{
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#FFFFFF',
                borderRadius: '10px',
                width: '34px',
                height: '34px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Sélecteur rapide de voix native Wolof / FR */}
      <div
        style={{
          padding: '0.55rem 0.9rem',
          background: '#FFFFFF',
          borderBottom: '1px solid var(--outline-variant)',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '0.4rem'
        }}
      >
        {VOICE_PROFILES.map((p) => {
          const active = p.id === voiceProfileId;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setVoiceProfileId(p.id)}
              style={{
                borderRadius: '10px',
                border: active ? '1.5px solid var(--primary)' : '1px solid var(--outline-variant)',
                background: active ? 'rgba(15, 107, 70, 0.08)' : '#F8FAF9',
                color: active ? 'var(--primary)' : 'var(--on-surface-variant)',
                padding: '0.35rem 0.4rem',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                lineHeight: 1.15
              }}
            >
              <span style={{ fontSize: '0.75rem', fontWeight: 700 }}>{p.label}</span>
              <span className="mono" style={{ fontSize: '0.64rem', opacity: 0.78 }}>{p.sub}</span>
            </button>
          );
        })}
      </div>

      {/* Panneau de réglages avancés */}
      {showSettings && (
        <div
          style={{
            padding: '0.65rem 1rem',
            background: '#EEF3F0',
            borderBottom: '1px solid var(--outline-variant)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            fontSize: '0.75rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <span style={{ fontWeight: 700, color: 'var(--on-surface-variant)' }}>Vitesse</span>
            {[0.85, 1.0, 1.15].map((r) => (
              <button
                key={r}
                type="button"
                className={`filter-chip mono ${speechRate === r ? 'active' : ''}`}
                style={{ minHeight: '24px', padding: '0.1rem 0.5rem', fontSize: '0.7rem' }}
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
            style={{ minHeight: '24px', padding: '0.1rem 0.6rem', fontSize: '0.7rem' }}
            onClick={() => setAutoSpeak((v) => !v)}
          >
            {autoSpeak ? 'Auto-lecture ON' : 'Auto-lecture OFF'}
          </button>
        </div>
      )}

      {/* Fil de conversation */}
      <div
        ref={listRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
          minHeight: embedded ? '260px' : '240px',
          maxHeight: embedded ? '420px' : '320px'
        }}
      >
        {messages.map((m) =>
          m.role === 'user' ? (
            <div
              key={m.id}
              className="surface-enter"
              style={{
                alignSelf: 'flex-end',
                maxWidth: '84%',
                padding: '0.68rem 0.95rem',
                borderRadius: '16px 16px 4px 16px',
                background: '#0E1714',
                color: '#FFFFFF',
                fontSize: '0.86rem',
                lineHeight: 1.45,
                boxShadow: '0 4px 12px rgba(14, 23, 20, 0.14)'
              }}
            >
              {m.text}
            </div>
          ) : (
            <div
              key={m.id}
              className="surface-enter"
              style={{
                alignSelf: 'flex-start',
                maxWidth: '94%',
                padding: '0.85rem 1rem',
                borderRadius: '16px 16px 16px 4px',
                background: '#FFFFFF',
                border: '1px solid var(--outline-variant)',
                boxShadow: '0 4px 14px rgba(14, 23, 20, 0.05)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.45rem' }}>
                <span
                  className="mono"
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: 'var(--primary)',
                    background: 'rgba(16, 185, 129, 0.1)',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    padding: '0.16rem 0.5rem',
                    borderRadius: '9999px',
                    textTransform: 'uppercase'
                  }}
                >
                  {m.intention || 'WOLOF'}
                </span>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  {speakingId === m.id && (
                    <button
                      type="button"
                      onClick={handleTogglePause}
                      aria-label={speechPaused ? 'Reprendre' : 'Pause'}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '28px',
                        height: '28px',
                        borderRadius: '9999px',
                        border: '1px solid var(--outline-variant)',
                        background: '#F6F8F7',
                        color: 'var(--on-surface)',
                        cursor: 'pointer'
                      }}
                    >
                      {speechPaused ? <Play size={12} /> : <Pause size={12} />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSpeak(m)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.32rem',
                      height: '28px',
                      padding: '0 0.65rem',
                      borderRadius: '9999px',
                      border: speakingId === m.id ? '1px solid var(--primary)' : '1px solid var(--outline-variant)',
                      background: speakingId === m.id ? 'var(--primary)' : '#F6F8F7',
                      color: speakingId === m.id ? '#FFFFFF' : 'var(--on-surface)',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {ttsLoadingId === m.id ? (
                      <Loader2 size={12} className="spin-icon" />
                    ) : speakingId === m.id ? (
                      <VolumeX size={12} />
                    ) : (
                      <Volume2 size={12} />
                    )}
                    <span>{ttsLoadingId === m.id ? 'Voix...' : speakingId === m.id ? 'Stop' : 'Déggal'}</span>
                  </button>
                </div>
              </div>

              <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--on-surface)', lineHeight: 1.45 }}>
                {m.reponse_wolof}
              </div>

              <div style={{ marginTop: '0.45rem', paddingTop: '0.45rem', borderTop: '1px solid var(--outline-variant)', fontSize: '0.8rem', color: 'var(--on-surface-variant)', lineHeight: 1.4 }}>
                {m.reponse_fr}
              </div>

              <LiveDataMiniCard donnees={m.donnees} />
            </div>
          )
        )}

        {sending && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600, paddingLeft: '0.25rem' }}>
            <Loader2 size={14} className="spin-icon" />
            <span>Sunu IA analyse...</span>
          </div>
        )}
      </div>

      {audioClipUrl && (
        <div style={{ padding: '0.4rem 1rem', background: '#FFFFFF', borderTop: '1px solid var(--outline-variant)' }}>
          <audio controls src={audioClipUrl} style={{ width: '100%', height: '30px' }} />
        </div>
      )}

      {/* Raccourcis visuels compacts */}
      <div
        style={{
          padding: '0.55rem 0.9rem',
          background: '#FFFFFF',
          borderTop: '1px solid var(--outline-variant)',
          display: 'flex',
          gap: '0.4rem',
          overflowX: 'auto'
        }}
      >
        {QUICK_WOLOF_QUESTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.text}
              type="button"
              disabled={sending}
              onClick={() => submitQuestion(item.text, item.region)}
              style={{
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.32rem',
                padding: '0.32rem 0.68rem',
                borderRadius: '9999px',
                border: '1px solid var(--outline-variant)',
                background: '#F6F8F7',
                color: 'var(--on-surface)',
                fontSize: '0.73rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Icon size={12} color="var(--primary)" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Barre de saisie moderne avec micro intégré */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(question);
        }}
        style={{
          padding: '0.65rem 0.85rem 0.85rem',
          background: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem'
        }}
      >
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.25rem 0.3rem 0.25rem 0.45rem',
            borderRadius: '9999px',
            border: recording ? '1.5px solid #10B981' : '1px solid var(--outline-variant)',
            background: '#F6F8F7',
            boxShadow: recording ? '0 0 0 4px rgba(16,185,129,0.16)' : 'none',
            transition: 'box-shadow 180ms ease, border-color 180ms ease'
          }}
        >
          <button
            type="button"
            onClick={handleToggleMic}
            aria-label={recording ? 'Arrêter' : 'Parler en Wolof'}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '9999px',
              border: 'none',
              background: recording ? '#B91C1C' : '#0E1714',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              cursor: 'pointer'
            }}
          >
            {recording ? <Square size={14} /> : <Mic size={16} />}
          </button>

          <input
            type="text"
            aria-label="Votre question en Wolof ou en Français"
            placeholder={recording ? 'Parlez maintenant...' : 'Laaj ci Wolof walla Français...'}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              padding: '0.45rem 0.35rem',
              fontSize: '0.86rem',
              outline: 'none',
              boxShadow: 'none',
              minHeight: '36px'
            }}
          />

          <button
            type="submit"
            disabled={sending || !question.trim()}
            aria-label="Envoyer"
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '9999px',
              border: 'none',
              background: !sending && question.trim() ? 'var(--primary)' : 'var(--outline-variant)',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              cursor: !sending && question.trim() ? 'pointer' : 'default',
              transition: 'background 150ms ease'
            }}
          >
            <Send size={15} />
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
      <section className="card" style={{ padding: 0, overflow: 'hidden', borderRadius: '20px' }} aria-label="Assistant IA Vocal en Wolof">
        <AssistantCore embedded={true} />
      </section>
    );
  }

  return (
    <>
      {open && (
        <aside
          className="wolof-drawer"
          aria-label="Assistant IA Wolof"
          style={{
            width: 'min(420px, calc(100vw - 24px))',
            borderRadius: '22px',
            overflow: 'hidden',
            boxShadow: '0 24px 60px rgba(14, 23, 20, 0.28)',
            border: '1px solid rgba(15, 107, 70, 0.22)'
          }}
        >
          <AssistantCore embedded={false} onClose={() => setOpen(false)} />
        </aside>
      )}

      {!open && (
        <div className="wolof-fab-wrap">
          <button type="button" className="wolof-fab-label" onClick={() => setOpen(true)}>
            Sunu IA • Wolof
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
