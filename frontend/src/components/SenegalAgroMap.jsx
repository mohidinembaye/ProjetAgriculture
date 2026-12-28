import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CloudSun, Compass, Globe, Map as MapIcon, MapPin, Package, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import {
  SENEGAL_CENTER,
  SENEGAL_DEFAULT_ZOOM,
  SENEGAL_ZONES,
  findNearestRegion,
  getRegionBase,
  normalizeZoneWeather
} from '../utils/senegalRegions.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getInlineWeatherSvg(iconType, color = '#10B981') {
  switch (iconType) {
    case 'rain':
    case 'drizzle':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19v2"/><path d="M12 19v2"/><path d="M16 19v2"/></svg>`;
    case 'wind':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>`;
    case 'hot':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/></svg>`;
    case 'cloud-sun':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/></svg>`;
    default:
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
  }
}

const PIN_BOX_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>';

function getAlertStyle(typeAlerte) {
  switch (typeAlerte) {
    case 'SECHERESSE':
      return { color: '#B45309', fillColor: '#B45309', fillOpacity: 0.16, dashArray: '6 4' };
    case 'MALADIE_ZONE':
      return { color: '#B91C1C', fillColor: '#B91C1C', fillOpacity: 0.18, dashArray: null };
    case 'METEO_DANGEREUSE':
      return { color: '#0E1714', fillColor: '#0E1714', fillOpacity: 0.16, dashArray: '4 4' };
    default:
      return { color: '#0F6B46', fillColor: '#10B981', fillOpacity: 0.16, dashArray: '4 4' };
  }
}

export function SenegalAgroMap({
  zones: externalZones = null,
  produits = [],
  signalements = [],
  alertes = [],
  selectedRegion = '',
  onRegionSelect = null,
  selectable = false,
  selectedPosition = null,
  onSelectLocation = null,
  height = '400px',
  zoom = SENEGAL_DEFAULT_ZOOM,
  title = 'Carte Météo & Zones Agricoles'
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const layersRef = useRef(null);
  const [zones, setZones] = useState(externalZones || SENEGAL_ZONES);
  const [liveSource, setLiveSource] = useState(false);
  const [mapStyle, setMapStyle] = useState('street'); // 'street' | 'satellite'

  useEffect(() => {
    if (Array.isArray(externalZones) && externalZones.length > 0) {
      setZones(externalZones);
      setLiveSource(externalZones.some((z) => z.source === 'live'));
      return;
    }

    let cancelled = false;
    apiRequest('/api/meteo/zones')
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res) ? res : res?.zones || res?.data || [];
        if (list.length > 0) {
          const normalized = list.map((z, idx) => normalizeZoneWeather(z, idx));
          setZones(normalized);
          setLiveSource(normalized.some((z) => z.source === 'live'));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [externalZones]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: SENEGAL_CENTER,
      zoom,
      scrollWheelZoom: false,
      zoomControl: true
    });

    const initialTiles = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 18
      }
    );

    initialTiles.on('tileerror', () => {
      if (!map._topoFallbackAdded) {
        map._topoFallbackAdded = true;
        L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
          {
            attribution: 'Tiles &copy; Esri',
            maxZoom: 18
          }
        ).addTo(map);
      }
    });

    initialTiles.addTo(map);
    tileLayerRef.current = initialTiles;

    layersRef.current = {
      zones: L.layerGroup().addTo(map),
      items: L.layerGroup().addTo(map),
      alerts: L.layerGroup().addTo(map),
      selection: L.layerGroup().addTo(map)
    };

    mapRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 180);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        map.invalidateSize();
      });
      observer.observe(containerRef.current);
    }

    return () => {
      clearTimeout(timer);
      if (observer) observer.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layersRef.current = null;
    };
  }, [zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const url =
      mapStyle === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

    if (tileLayerRef.current && tileLayerRef.current._url === url) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const nextLayer = L.tileLayer(url, {
      attribution: 'Tiles &copy; Esri',
      maxZoom: 18
    });
    nextLayer.addTo(map);
    nextLayer.bringToBack();
    tileLayerRef.current = nextLayer;
  }, [mapStyle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    function handleMapClick(e) {
      if (!selectable || typeof onSelectLocation !== 'function') return;
      const lat = Number(e.latlng.lat.toFixed(5));
      const lon = Number(e.latlng.lng.toFixed(5));
      const nearest = findNearestRegion(lat, lon);
      onSelectLocation({
        latitude: lat,
        longitude: lon,
        region: nearest.region
      });
    }

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
    };
  }, [selectable, onSelectLocation]);

  useEffect(() => {
    const group = layersRef.current?.zones;
    if (!group) return;
    group.clearLayers();

    zones.forEach((zone) => {
      const isSelected =
        selectedRegion && zone.region.toLowerCase() === selectedRegion.toLowerCase();

      const weatherSvg = getInlineWeatherSvg(zone.iconType, isSelected ? '#FFFFFF' : '#10B981');
      const icon = L.divIcon({
        className: 'agro-custom-div-icon',
        html: `<div class="map-zone-marker ${isSelected ? 'selected' : ''}">
          ${weatherSvg}
          <span>${escapeHtml(zone.region)}</span>
          <span style="font-family:var(--font-mono);opacity:0.9">${Math.round(zone.temp_actuelle_c)}°C</span>
        </div>`,
        iconSize: [122, 32],
        iconAnchor: [61, 16]
      });

      const popupHtml = `
        <div style="font-family:var(--font-sans);min-width:230px;">
          <div style="background:#0E1714;color:#FFFFFF;padding:11px 13px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div>
              <strong style="font-size:14px;">${escapeHtml(zone.region)}</strong>
              <div style="font-size:11px;color:rgba(246,248,247,0.7);">${escapeHtml(zone.condition_fr)}</div>
            </div>
            <span style="font-family:var(--font-mono);font-size:16px;font-weight:700;color:#10B981;">${escapeHtml(
              zone.temp_actuelle_c
            )}°C</span>
          </div>
          <div style="padding:11px 13px;background:#FFFFFF;color:#0E1714;display:grid;gap:8px;">
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;text-align:center;">
              <div style="background:#F6F8F7;border-radius:8px;padding:6px 4px;">
                <div style="font-size:10px;color:#596A63;font-weight:700;">PLUIE 7J</div>
                <div style="font-family:var(--font-mono);font-weight:700;font-size:12px;">${escapeHtml(zone.pluie_7j_mm)} mm</div>
              </div>
              <div style="background:#F6F8F7;border-radius:8px;padding:6px 4px;">
                <div style="font-size:10px;color:#596A63;font-weight:700;">HUMIDITÉ</div>
                <div style="font-family:var(--font-mono);font-weight:700;font-size:12px;">${escapeHtml(zone.humidite_pct)}%</div>
              </div>
              <div style="background:#F6F8F7;border-radius:8px;padding:6px 4px;">
                <div style="font-size:10px;color:#596A63;font-weight:700;">VENT</div>
                <div style="font-family:var(--font-mono);font-weight:700;font-size:12px;">${escapeHtml(zone.vent_kmh)} km/h</div>
              </div>
            </div>
            <div style="font-size:11.5px;color:#0F6B46;font-weight:600;">Wolof : ${escapeHtml(zone.condition_wolof)}</div>
            <div style="font-size:11.5px;color:#596A63;border-top:1px solid #E2E8E5;padding-top:6px;">${escapeHtml(zone.conseil_agricole)}</div>
          </div>
        </div>
      `;

      const marker = L.marker([zone.latitude, zone.longitude], { icon }).bindPopup(popupHtml);
      marker.on('click', () => {
        if (typeof onRegionSelect === 'function') {
          onRegionSelect(isSelected ? '' : zone.region);
        }
        if (selectable && typeof onSelectLocation === 'function') {
          onSelectLocation({
            latitude: zone.latitude,
            longitude: zone.longitude,
            region: zone.region
          });
        }
      });
      marker.addTo(group);
    });
  }, [zones, selectedRegion, onRegionSelect, selectable, onSelectLocation]);

  useEffect(() => {
    const group = layersRef.current?.items;
    if (!group) return;
    group.clearLayers();

    const offsetMap = new Map();
    const allItems = [
      ...produits.map((p) => ({ kind: 'produit', item: p })),
      ...signalements.map((s) => ({ kind: 'signalement', item: s }))
    ];

    allItems.forEach(({ kind, item }) => {
      const base = getRegionBase(item.region);
      const rawLat = Number(item.latitude);
      const rawLon = Number(item.longitude);
      const hasExactCoords = Number.isFinite(rawLat) && Number.isFinite(rawLon) && (rawLat !== 0 || rawLon !== 0);

      const bucketKey = hasExactCoords ? `${rawLat.toFixed(2)},${rawLon.toFixed(2)}` : base.region;
      const count = offsetMap.get(bucketKey) || 0;
      offsetMap.set(bucketKey, count + 1);
      const angle = count * 1.15;
      const radius = hasExactCoords ? count * 0.03 : 0.14 + count * 0.07;

      const lat = (hasExactCoords ? rawLat : base.latitude) + Math.cos(angle) * radius;
      const lon = (hasExactCoords ? rawLon : base.longitude) + Math.sin(angle) * radius;

      const pinIcon = L.divIcon({
        className: 'agro-product-div-icon',
        html: `<div class="map-product-pin">${PIN_BOX_SVG}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      const titleText = escapeHtml(item.titre || 'Lot agricole');
      const regionText = escapeHtml(item.region || base.region);
      const metaLine =
        kind === 'produit'
          ? `${escapeHtml(item.prix_unitaire)} FCFA/${escapeHtml(item.unite || 'kg')} • ${escapeHtml(item.stock_disponible)} ${escapeHtml(item.unite || 'kg')}`
          : `${escapeHtml(item.statut || 'SIGNALE')} • ${escapeHtml(item.quantite_estimee ?? item.quantite_collectee ?? '')} ${escapeHtml(item.unite || 'kg')}`;

      L.marker([lat, lon], { icon: pinIcon })
        .bindPopup(
          `<div style="padding:10px 12px;font-family:var(--font-sans);background:#FFFFFF;color:#0E1714;">
            <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#0F6B46;">${regionText}</div>
            <div style="font-weight:700;font-size:13.5px;margin-top:2px;">${titleText}</div>
            <div style="font-family:var(--font-mono);font-size:11.5px;color:#596A63;margin-top:3px;">${metaLine}</div>
          </div>`
        )
        .addTo(group);
    });
  }, [produits, signalements]);

  useEffect(() => {
    const group = layersRef.current?.alerts;
    if (!group) return;
    group.clearLayers();

    alertes.forEach((alerte) => {
      const base = getRegionBase(alerte.region);
      const lat = Number.isFinite(Number(alerte.latitude)) && Number(alerte.latitude) !== 0
        ? Number(alerte.latitude)
        : base.latitude;
      const lon = Number.isFinite(Number(alerte.longitude)) && Number(alerte.longitude) !== 0
        ? Number(alerte.longitude)
        : base.longitude;

      const style = getAlertStyle(alerte.type_alerte);
      const radiusMeters = (Number(alerte.rayon_km) > 0 ? Number(alerte.rayon_km) : 20) * 1000;

      L.circle([lat, lon], {
        radius: radiusMeters,
        color: style.color,
        weight: 2,
        fillColor: style.fillColor,
        fillOpacity: style.fillOpacity,
        dashArray: style.dashArray
      })
        .bindPopup(
          `<div style="font-family:var(--font-sans);min-width:220px;">
            <div style="background:${style.color};color:#FFFFFF;padding:8px 12px;font-weight:700;font-size:12px;">
              ${escapeHtml(alerte.type_alerte)} • ${escapeHtml(alerte.severite || 'ALERTE')}
            </div>
            <div style="padding:10px 12px;background:#FFFFFF;color:#0E1714;">
              <div style="font-weight:700;font-size:13px;">${escapeHtml(alerte.titre)}</div>
              <div style="font-size:12px;color:#596A63;margin-top:4px;">${escapeHtml(alerte.message)}</div>
              <div style="font-family:var(--font-mono);font-size:11px;color:#0F6B46;margin-top:5px;">
                Rayon ${Math.round(radiusMeters / 1000)} km • ${escapeHtml(alerte.region || base.region)}
              </div>
            </div>
          </div>`
        )
        .addTo(group);
    });
  }, [alertes]);

  useEffect(() => {
    const group = layersRef.current?.selection;
    if (!group) return;
    group.clearLayers();

    if (!selectable || !selectedPosition) return;
    const lat = Number(selectedPosition.latitude);
    const lon = Number(selectedPosition.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

    const pin = L.divIcon({
      className: 'agro-select-div-icon',
      html: '<div class="map-select-pin"></div>',
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    });

    L.marker([lat, lon], { icon: pin }).addTo(group);
  }, [selectable, selectedPosition]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Compass size={17} color="var(--primary)" aria-hidden="true" />
          <strong style={{ fontSize: '0.95rem', color: 'var(--on-surface)' }}>{title}</strong>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <div
            role="group"
            aria-label="Fond de carte"
            style={{
              display: 'inline-flex',
              padding: '2px',
              borderRadius: '9999px',
              border: '1px solid var(--outline-variant)',
              background: 'var(--surface-container-low)'
            }}
          >
            <button
              type="button"
              onClick={() => setMapStyle('street')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                border: 'none',
                borderRadius: '9999px',
                padding: '4px 10px',
                fontSize: '0.74rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: mapStyle === 'street' ? 'var(--primary)' : 'transparent',
                color: mapStyle === 'street' ? '#FFFFFF' : 'var(--on-surface-variant)'
              }}
            >
              <MapIcon size={12} aria-hidden="true" />
              <span>Plan</span>
            </button>
            <button
              type="button"
              onClick={() => setMapStyle('satellite')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                border: 'none',
                borderRadius: '9999px',
                padding: '4px 10px',
                fontSize: '0.74rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: mapStyle === 'satellite' ? 'var(--primary)' : 'transparent',
                color: mapStyle === 'satellite' ? '#FFFFFF' : 'var(--on-surface-variant)'
              }}
            >
              <Globe size={12} aria-hidden="true" />
              <span>Satellite</span>
            </button>
          </div>
          <span className="badge mono">
            <CloudSun size={13} color="var(--primary)" aria-hidden="true" />
            <span>{liveSource ? 'Météo Live' : '6 Zones'}</span>
          </span>
        </div>
      </div>

      <div className="agro-map-frame">
        <div ref={containerRef} className="agro-map-canvas" style={{ height }} aria-label={title} />

        <div className="map-floating-legend">
          <div className="map-legend-pill">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <CloudSun size={13} color="#10B981" /> 6 zones
            </span>
            {produits.length > 0 && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Package size={13} color="#10B981" /> {produits.length} lots
              </span>
            )}
            {alertes.length > 0 && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <ShieldAlert size={13} color="#10B981" /> {alertes.length} alertes (20 km)
              </span>
            )}
          </div>

          {selectable && selectedPosition && (
            <div className="map-legend-pill mono">
              <MapPin size={12} color="#10B981" />
              <span>
                {Number(selectedPosition.latitude).toFixed(4)}, {Number(selectedPosition.longitude).toFixed(4)}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
