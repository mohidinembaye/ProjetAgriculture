import React, { useEffect, useState } from 'react';

const MOTES = [
  { left: '4%', size: 11, delay: '0s', dur: '16s', opacity: 0.34, shape: 'leaf' },
  { left: '10%', size: 7, delay: '-4s', dur: '19s', opacity: 0.28, shape: 'dot' },
  { left: '17%', size: 13, delay: '-8s', dur: '21s', opacity: 0.3, shape: 'leaf' },
  { left: '24%', size: 6, delay: '-2s', dur: '15s', opacity: 0.35, shape: 'drop' },
  { left: '31%', size: 10, delay: '-11s', dur: '23s', opacity: 0.24, shape: 'diamond' },
  { left: '38%', size: 12, delay: '-6s', dur: '18s', opacity: 0.32, shape: 'leaf' },
  { left: '44%', size: 7, delay: '-13s', dur: '20s', opacity: 0.28, shape: 'dot' },
  { left: '51%', size: 11, delay: '-3s', dur: '17s', opacity: 0.34, shape: 'drop' },
  { left: '58%', size: 8, delay: '-9s', dur: '22s', opacity: 0.26, shape: 'diamond' },
  { left: '64%', size: 13, delay: '-14s', dur: '24s', opacity: 0.3, shape: 'leaf' },
  { left: '70%', size: 6, delay: '-5s', dur: '16s', opacity: 0.34, shape: 'dot' },
  { left: '76%', size: 10, delay: '-10s', dur: '19s', opacity: 0.28, shape: 'drop' },
  { left: '82%', size: 12, delay: '-1s', dur: '20s', opacity: 0.32, shape: 'leaf' },
  { left: '88%', size: 8, delay: '-7s', dur: '18s', opacity: 0.3, shape: 'diamond' },
  { left: '94%', size: 10, delay: '-12s', dur: '22s', opacity: 0.28, shape: 'leaf' }
];

function MoteShape({ shape }) {
  if (shape === 'leaf') {
    return (
      <path
        d="M2 14C2 7 7 2 14 2C14 9 9 14 2 14Z"
        stroke="#0F6B46"
        strokeWidth="1.5"
        fill="rgba(16, 185, 129, 0.3)"
      />
    );
  }
  if (shape === 'drop') {
    return (
      <path
        d="M8 1.5C8 1.5 13.5 7 13.5 10.5C13.5 13.5 11 15 8 15C5 15 2.5 13.5 2.5 10.5C2.5 7 8 1.5 8 1.5Z"
        fill="rgba(16, 185, 129, 0.34)"
      />
    );
  }
  if (shape === 'diamond') {
    return (
      <path
        d="M8 1L14.5 8L8 15L1.5 8Z"
        fill="rgba(16, 185, 129, 0.26)"
        stroke="#10B981"
        strokeWidth="1"
      />
    );
  }
  return <circle cx="8" cy="8" r="5" fill="#10B981" />;
}

export function AmbientMotionLayer() {
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      if (max <= 0) {
        setScrollPct(0);
        return;
      }
      setScrollPct(Math.min(100, Math.max(0, (window.scrollY / max) * 100)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      {/* Barre de progression de lecture animée en haut */}
      <div className="scroll-progress-bar" aria-hidden="true">
        <div className="scroll-progress-fill" style={{ width: `${scrollPct}%` }} />
      </div>

      <div className="ambient-motion-layer" aria-hidden="true">
        {/* Aurore émeraude diagonale vivante */}
        <div className="ambient-aurora" />

        {/* Orbes lumineux émeraude à dérive ample */}
        <div className="ambient-orb-bg ambient-orb-bg--1" />
        <div className="ambient-orb-bg ambient-orb-bg--2" />
        <div className="ambient-orb-bg ambient-orb-bg--3" />

        {/* Anneaux radar concentriques en pulsation lente */}
        <div className="ambient-radar ambient-radar--tr">
          <span />
          <span />
          <span />
        </div>
        <div className="ambient-radar ambient-radar--bl">
          <span />
          <span />
        </div>

        {/* Courbes topographiques agricoles animées (SVG pur) */}
        <svg
          className="ambient-topo-svg ambient-topo-svg--top"
          viewBox="0 0 1440 260"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            className="topo-line topo-line--1"
            d="M-60 180 C 220 40, 480 260, 780 120 S 1220 30, 1500 160"
            stroke="#0F6B46"
            strokeWidth="1.5"
            strokeDasharray="14 14"
          />
          <path
            className="topo-line topo-line--2"
            d="M-40 220 C 260 90, 520 280, 860 150 S 1260 80, 1520 200"
            stroke="#10B981"
            strokeWidth="1.3"
            strokeDasharray="8 16"
          />
        </svg>

        <svg
          className="ambient-topo-svg ambient-topo-svg--bottom"
          viewBox="0 0 1440 220"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            className="topo-line topo-line--3"
            d="M-40 60 C 280 200, 560 20, 900 130 S 1260 190, 1500 80"
            stroke="#0F6B46"
            strokeWidth="1.4"
            strokeDasharray="14 14"
          />
        </svg>

        {/* Grille géométrique */}
        <div className="ambient-dot-grid" />

        {/* Feuilles, gouttes et particules en ascension continue */}
        <div className="ambient-motes">
          {MOTES.map((m, idx) => (
            <svg
              key={idx}
              className="ambient-mote"
              width={m.size}
              height={m.size}
              viewBox="0 0 16 16"
              fill="none"
              style={{
                left: m.left,
                animationDelay: m.delay,
                animationDuration: m.dur,
                '--mote-opacity': m.opacity
              }}
            >
              <MoteShape shape={m.shape} />
            </svg>
          ))}
        </div>
      </div>
    </>
  );
}
