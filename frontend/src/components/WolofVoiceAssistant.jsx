import React, { useEffect, useRef, useState } from 'react';
import {
  CloudSun,
  Droplets,
  Leaf,
  Mic,
  Package,
  Send,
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
  { text: 'Naka la taw bi mel tay ci Thiès ?', region: 'Thiès' },
  { text: 'Ñaata la soble di jar ci Dakar ?', region: 'Dakar' },
  { text: 'Naka laa mëna fajee sama tamaate ?', region: 'Thiès' },
  { text: 'Lan mooy ndox mi ma war a suuxal ?', region: 'Saint-Louis' }
];

function buildLocalWolofFallback(question, regionName) {
  const q = (question || '').toLowerCase();
  const base = getRegionBase(regionName);

  if (q.includes('taw') || q.includes('naaj') || q.includes('meteo') || q.includes('météo') || q.includes('pluie')) {
    return {
      intention: 'METEO',
      reponse_wolof: `Ci ${base.region} tay : ${base.temp_actuelle_c}°C (${base.condition_wolof}), taw 7j : ${base.pluie_7j_mm} mm.`,
      reponse_fr: `${base.region} : ${base.temp_actuelle_c}°C (${base.condition_fr}), pluie 7j : ${base.pluie_7j_mm} mm. ${base.conseil_agricole}`,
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
      reponse_wolof: 'Ci Dakar, kilo soble mi ngi jar 465 FCFA, mën na àgg 495 FCFA ci ayu-bés bii.',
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
      reponse_wolof: `Ci ${base.region}, soxla nga 5.5 mm (5 500 L / 1 000 m²) ci suba (06h–08h).`,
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
    reponse_wolof: 'Salaam aleekum. Laaj ma ci météo, njëgu màrse, feebaru garab walla suuxal tool bi.',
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

function LiveDataMiniCard({ donnees }) {
  if (!donnees || typeof donnees !== 'object') return null;

  const boxStyle = {
    marginTop: '0.5rem',
    padding: '0.6rem 0.75rem',
    borderRadius: '10px',
    background: 'var(--surface-container-low)',
    border: '1px solid var(--outline-variant)',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.65rem',
    alignItems: 'center',
    fontSize: '0.78rem',
    color: 'var(--on-surface)'
  };

  if (donnees.type === 'meteo' || donnees.temp_c !== undefined) {
    return (
      <div style={boxStyle}>
        <CloudSun size={14} color="var(--primary)" />
        <strong>{donnees.region || 'Sénégal'}</strong>
        <span className="mono">{donnees.temp_c}°C</span>
        {donnees.pluie_7j_mm !== undefined && <span className="mono">Pluie 7j : {donnees.pluie_7j_mm} mm</span>}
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
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      reponse_wolof: 'Salaam aleekum. Bësal ci micro bi walla tànn ab laaj ci suuf.',
      reponse_fr: 'Appuyez sur le micro ou choisissez une question rapide en Wolof.',
      donnees: null
    }
  ]);

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const listRef = useRef(null);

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
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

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
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', ...normalized }]);
    } catch {
      const fallback = buildLocalWolofFallback(clean, base.region);
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', ...fallback }]);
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
          toast.info('Micro indisponible : sélectionnez une question rapide en Wolof.');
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
        toast.info('Autorisez le micro ou choisissez une question rapide.');
      }
    } else {
      toast.info('Dictée non supportée : utilisez les questions rapides en Wolof.');
    }
  }

  function handleSpeak(msg) {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      toast.info('Synthèse vocale indisponible sur ce navigateur.');
      return;
    }
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(msg.texte_vocal || `${msg.reponse_wolof}. ${msg.reponse_fr}`);
    utterance.lang = 'fr-FR';
    utterance.rate = 0.96;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utterance);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        style={{
          background: '#0E1714',
          color: '#FFFFFF',
          padding: '0.95rem 1.2rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Mic size={18} color="#10B981" />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>Assistant IA Wolof</div>
            <div style={{ fontSize: '0.74rem', color: 'rgba(246,248,247,0.7)' }}>Voix et texte bilingue</div>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            aria-label="Fermer l’assistant Wolof"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: '1px solid rgba(255,255,255,0.16)',
              color: '#FFFFFF',
              borderRadius: '8px',
              minWidth: '34px',
              minHeight: '34px',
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

      <div
        style={{
          padding: '0.95rem 1.15rem',
          background: '#FFFFFF',
          borderBottom: '1px solid var(--outline-variant)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.7rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', justifyContent: 'center' }}>
          <div className="voice-mic-stage">
            {recording && (
              <>
                <span className="voice-ripple" aria-hidden="true" />
                <span className="voice-ripple voice-ripple--2" aria-hidden="true" />
                <span className="voice-ripple voice-ripple--3" aria-hidden="true" />
              </>
            )}
            <button
              type="button"
              className={`voice-mic-btn ${recording ? 'recording' : ''}`}
              onClick={handleToggleMic}
              aria-label={recording ? 'Arrêter' : 'Parler en Wolof'}
            >
              {recording ? <Square size={22} /> : <Mic size={26} />}
            </button>
          </div>
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--on-surface)' }}>
              {recording ? `Écoute active (${recordedSeconds}s)` : 'Waxal ci Wolof'}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--on-surface-variant)' }}>
              {recording ? 'Appuyez pour terminer' : 'Appuyez sur le micro pour parler'}
            </div>
          </div>
        </div>

        {audioClipUrl && <audio controls src={audioClipUrl} style={{ width: '100%', height: '32px' }} />}

        <div className="chip-group" style={{ width: '100%' }}>
          {QUICK_WOLOF_QUESTIONS.map((item) => (
            <button
              key={item.text}
              type="button"
              className="filter-chip"
              style={{ minHeight: '32px', padding: '0.28rem 0.72rem', fontSize: '0.76rem' }}
              disabled={sending}
              onClick={() => submitQuestion(item.text, item.region)}
            >
              {item.text}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={listRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '0.95rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          minHeight: embedded ? '240px' : '195px',
          maxHeight: embedded ? '400px' : '270px',
          background: 'var(--background)'
        }}
      >
        {messages.map((m) =>
          m.role === 'user' ? (
            <div
              key={m.id}
              style={{
                alignSelf: 'flex-end',
                maxWidth: '86%',
                padding: '0.65rem 0.9rem',
                borderRadius: '14px 14px 4px 14px',
                background: 'var(--on-surface)',
                color: '#FFFFFF',
                fontSize: '0.86rem'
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
                padding: '0.8rem 0.95rem',
                borderRadius: '14px 14px 14px 4px',
                background: '#FFFFFF',
                border: '1px solid var(--outline-variant)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                <span className="badge" style={{ color: 'var(--primary)', background: 'var(--emerald-soft)', borderColor: 'var(--emerald-border)' }}>
                  Wolof
                </span>
                <button
                  type="button"
                  onClick={() => handleSpeak(m)}
                  className="btn btn-secondary"
                  style={{ minHeight: '30px', padding: '0.18rem 0.6rem', fontSize: '0.74rem' }}
                >
                  {speakingId === m.id ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  <span>{speakingId === m.id ? 'Arrêter' : 'Déggal'}</span>
                </button>
              </div>

              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--on-surface)' }}>
                {m.reponse_wolof}
              </div>

              <div style={{ marginTop: '0.45rem', paddingTop: '0.45rem', borderTop: '1px solid var(--outline-variant)', fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                {m.reponse_fr}
              </div>

              <LiveDataMiniCard donnees={m.donnees} />
            </div>
          )
        )}

        {sending && (
          <div style={{ fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600 }}>
            Analyse en cours...
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(question);
        }}
        style={{
          padding: '0.75rem 1rem',
          borderTop: '1px solid var(--outline-variant)',
          background: '#FFFFFF',
          display: 'flex',
          gap: '0.5rem',
          alignItems: 'center'
        }}
      >
        <input
          type="text"
          aria-label="Votre question en Wolof ou en Français"
          placeholder="Bindal sa laaj ci Wolof..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          style={{ flex: 1 }}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={sending || !question.trim()}
          aria-label="Envoyer"
          style={{ padding: '0.55rem 0.9rem' }}
        >
          <Send size={15} />
        </button>
      </form>
    </div>
  );
}

export function WolofVoiceAssistant({ mode = 'floating' }) {
  const [open, setOpen] = useState(false);

  if (mode === 'embedded') {
    return (
      <section className="card" style={{ padding: 0, overflow: 'hidden' }} aria-label="Assistant IA Vocal en Wolof">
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
            Laaj IA ci Wolof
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
