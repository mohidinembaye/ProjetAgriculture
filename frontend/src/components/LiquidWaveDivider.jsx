import React from 'react';

/**
 * Vague liquide multi-couches (SVG parallax 60fps).
 * S'adapte automatiquement au mode clair et au mode sombre via var(--background).
 */
export function LiquidWaveDivider({ variant = 'hero' }) {
  const isFooter = variant === 'footer';
  const fillFinal = isFooter ? 'var(--wave-footer-bg)' : 'var(--background)';
  const clipId = isFooter ? 'gentle-wave-footer' : 'gentle-wave-hero';

  return (
    <div
      className={`liquid-wave-wrap ${isFooter ? 'liquid-wave-wrap--footer' : 'liquid-wave-wrap--hero'}`}
      aria-hidden="true"
    >
      <svg
        className="liquid-wave-svg"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 24 150 28"
        preserveAspectRatio="none"
        shapeRendering="auto"
      >
        <defs>
          <path
            id={clipId}
            d="M-160 44c30 0 58-18 88-18s 58 18 88 18 58-18 88-18 58 18 88 18 v44h-352z"
          />
        </defs>
        <g className="liquid-wave-parallax">
          <use href={`#${clipId}`} x="48" y="0" fill="rgba(16, 185, 129, 0.24)" />
          <use href={`#${clipId}`} x="48" y="3" fill="rgba(15, 107, 70, 0.34)" />
          <use href={`#${clipId}`} x="48" y="5" fill="rgba(16, 185, 129, 0.18)" />
          <use href={`#${clipId}`} x="48" y="7" fill={fillFinal} />
        </g>
      </svg>
    </div>
  );
}
