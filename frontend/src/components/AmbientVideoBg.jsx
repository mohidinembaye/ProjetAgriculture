import React, { useEffect, useRef, useState } from 'react';

const DEFAULT_AGRI_VIDEO =
  'https://cdn.coverr.co/videos/coverr-aerial-view-of-green-fields-1575/1080p.mp4';

/**
 * Arrière-plan vidéo agricole immersif (2026) :
 * - Image poster locale animée par `ambient-drift` (16s) pour fonctionner même hors-ligne.
 * - Balise <video autoPlay muted loop playsInline> superposée avec repli silencieux en cas d'erreur réseau.
 * - Voile sombre dégradé pour garantir un contraste WCAG AA/AAA du texte.
 */
export function AmbientVideoBg({
  poster,
  alt = 'Paysage agricole sénégalais',
  videoSrc = DEFAULT_AGRI_VIDEO,
  paused = false,
  variant = 'hero',
  className = '',
  children
}) {
  const videoRef = useRef(null);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || videoFailed) return;
    if (paused) {
      el.pause();
    } else {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    }
  }, [paused, videoFailed]);

  return (
    <div className={`ambient-bg-container ${className}`}>
      <img
        src={poster}
        alt={alt}
        className={`ambient-bg-media ambient-drift ${paused ? 'ambient-paused' : ''}`}
      />
      {!videoFailed && videoSrc && (
        <video
          ref={videoRef}
          className="ambient-bg-media"
          autoPlay
          muted
          loop
          playsInline
          poster={poster}
          aria-hidden="true"
          onError={() => setVideoFailed(true)}
        >
          <source src={videoSrc} type="video/mp4" />
        </video>
      )}
      <div
        className={`ambient-bg-overlay ${variant === 'vertical' ? 'ambient-bg-overlay--vertical' : ''}`}
        aria-hidden="true"
      />
      {children}
    </div>
  );
}
