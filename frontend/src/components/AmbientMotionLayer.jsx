import React from 'react';

const MOTES = [
  { left: '8%', size: 8, delay: '0s', dur: '18s', opacity: 0.22 },
  { left: '22%', size: 5, delay: '-5s', dur: '22s', opacity: 0.16 },
  { left: '38%', size: 10, delay: '-11s', dur: '26s', opacity: 0.14 },
  { left: '54%', size: 6, delay: '-3s', dur: '20s', opacity: 0.2 },
  { left: '68%', size: 9, delay: '-9s', dur: '24s', opacity: 0.15 },
  { left: '81%', size: 5, delay: '-14s', dur: '19s', opacity: 0.18 },
  { left: '92%', size: 7, delay: '-7s', dur: '23s', opacity: 0.16 }
];

export function AmbientMotionLayer() {
  return (
    <div className="ambient-motion-layer" aria-hidden="true">
      {/* Orbes lumineux émeraude à dérive lente */}
      <div className="ambient-orb-bg ambient-orb-bg--1" />
      <div className="ambient-orb-bg ambient-orb-bg--2" />
      <div className="ambient-orb-bg ambient-orb-bg--3" />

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
          strokeWidth="1.2"
          strokeDasharray="10 14"
        />
        <path
          className="topo-line topo-line--2"
          d="M-40 220 C 260 90, 520 280, 860 150 S 1260 80, 1520 200"
          stroke="#10B981"
          strokeWidth="1"
          strokeDasharray="6 18"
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
          strokeWidth="1.1"
          strokeDasharray="12 16"
        />
      </svg>

      {/* Grille géométrique ultra-légère */}
      <div className="ambient-dot-grid" />

      {/* Particules / feuilles minimalistes en ascension lente */}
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
              opacity: m.opacity
            }}
          >
            {idx % 2 === 0 ? (
              <path
                d="M8 1C12 1 15 4 15 8C15 12 11 15 8 15C4 15 1 12 1 8C1 4 4 1 8 1Z"
                fill="#10B981"
              />
            ) : (
              <path
                d="M2 14C2 7 7 2 14 2C14 9 9 14 2 14Z"
                stroke="#0F6B46"
                strokeWidth="1.6"
                fill="rgba(16, 185, 129, 0.22)"
              />
            )}
          </svg>
        ))}
      </div>
    </div>
  );
}
