import React, { useEffect, useState } from 'react';

/**
 * Image intelligente 2026 :
 * - Priorise les vraies photos MinIO (/api/images/produits|signalements|diagnostics/...).
 * - Gère l'authentification Bearer transparente pour les buckets privés (signalements, diagnostics).
 * - Transition fade-in fluide + shimmer pendant le chargement + repli automatique vers /images/*.jpg.
 */
export function SmartImage({
  src,
  fallbackSrc = '/images/hero_senegal_harvest.jpg',
  alt = '',
  token = null,
  className = '',
  imgClassName = '',
  style,
  imgStyle
}) {
  const [resolvedSrc, setResolvedSrc] = useState(src || fallbackSrc);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = null;
    setLoaded(false);

    if (!src) {
      setResolvedSrc(fallbackSrc);
      return undefined;
    }

    const isPrivateMinio =
      typeof src === 'string' &&
      (src.startsWith('/api/images/signalements/') || src.startsWith('/api/images/diagnostics/'));

    if (isPrivateMinio && token) {
      fetch(src, { headers: { Authorization: `Bearer ${token}` } })
        .then((res) => {
          if (!res.ok) throw new Error('MinIO private fetch failed');
          return res.blob();
        })
        .then((blob) => {
          if (!active) return;
          objectUrl = URL.createObjectURL(blob);
          setResolvedSrc(objectUrl);
        })
        .catch(() => {
          if (active) setResolvedSrc(fallbackSrc);
        });
    } else {
      setResolvedSrc(src);
    }

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, fallbackSrc, token]);

  return (
    <div className={`smart-image-wrap ${loaded ? '' : 'loading'} ${className}`} style={style}>
      <img
        src={resolvedSrc}
        alt={alt}
        loading="lazy"
        className={`smart-image-el ${loaded ? 'loaded' : ''} ${imgClassName}`}
        style={imgStyle}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (resolvedSrc !== fallbackSrc) {
            setResolvedSrc(fallbackSrc);
          } else {
            setLoaded(true);
          }
        }}
      />
    </div>
  );
}
