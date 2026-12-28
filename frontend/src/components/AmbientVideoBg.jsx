import React, { useEffect, useRef, useState } from 'react';

const DEFAULT_AGRI_VIDEO = '/videos/hero-harvest.mp4';

/**
 * Arrière-plan immersif sobre :
 * - Base sombre #0E1714, photo agricole Ken Burns + vidéo ambiante optionnelle.
 * - Halo émeraude discret et grille fine minimaliste.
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
      <div className="ambient-bg-grid" aria-hidden="true" />
      <div className={`ambient-orb ambient-orb--emerald ${paused ? 'ambient-paused' : ''}`} aria-hidden="true" />
      <div className={`ambient-orb ambient-orb--soft ${paused ? 'ambient-paused' : ''}`} aria-hidden="true" />
      {children}
    </div>
  );
}
