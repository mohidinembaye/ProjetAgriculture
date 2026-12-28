/**
 * Données géographiques et normaliseurs météo des 6 zones agricoles du Sénégal (ZÉRO emoji).
 */
export const SENEGAL_CENTER = [14.6, -14.8];
export const SENEGAL_DEFAULT_ZOOM = 7;

export const SENEGAL_ZONES = [
  {
    region: 'Dakar',
    nom_wolof: 'Ndakaaru',
    zone_agro: 'Cap-Vert & Niayes Sud',
    latitude: 14.7167,
    longitude: -17.4677,
    cultures_phares: ['OIGNON', 'TOMATE', 'MANGUE'],
    temp_actuelle_c: 27.4,
    temp_max_c: 30.2,
    pluie_7j_mm: 8.5,
    humidite_pct: 71,
    vent_kmh: 21,
    condition_fr: 'Brise côtière & éclaircies',
    condition_wolof: 'Ngelaw bu sedd te naaj bi rafet',
    conseil_agricole: 'Conditions favorables aux livraisons maraîchères.',
    iconType: 'cloud-sun',
    source: 'fallback'
  },
  {
    region: 'Thiès',
    nom_wolof: 'Cees',
    zone_agro: 'Niayes — Maraîchage',
    latitude: 14.7886,
    longitude: -16.926,
    cultures_phares: ['MANGUE', 'TOMATE', 'OIGNON'],
    temp_actuelle_c: 29.8,
    temp_max_c: 33.4,
    pluie_7j_mm: 14.2,
    humidite_pct: 61,
    vent_kmh: 17,
    condition_fr: 'Ensoleillé',
    condition_wolof: 'Naaj bu rafet ak niir yu ndaw',
    conseil_agricole: 'Arrosage conseillé entre 06h et 08h.',
    iconType: 'sun',
    source: 'fallback'
  },
  {
    region: 'Saint-Louis',
    nom_wolof: 'Ndar',
    zone_agro: 'Vallée du Fleuve',
    latitude: 16.0179,
    longitude: -16.4896,
    cultures_phares: ['RIZ', 'OIGNON', 'TOMATE'],
    temp_actuelle_c: 31.2,
    temp_max_c: 35.1,
    pluie_7j_mm: 4.0,
    humidite_pct: 52,
    vent_kmh: 23,
    condition_fr: 'Sec et venteux',
    condition_wolof: 'Tangoor bu am ngelaw ci Waalo',
    conseil_agricole: 'Surveillez le niveau d’eau des casiers rizicoles.',
    iconType: 'wind',
    source: 'fallback'
  },
  {
    region: 'Louga',
    nom_wolof: 'Luga',
    zone_agro: 'Zone Sylvo-Pastorale',
    latitude: 15.6144,
    longitude: -16.2287,
    cultures_phares: ['OIGNON', 'MIL', 'ARACHIDE'],
    temp_actuelle_c: 33.5,
    temp_max_c: 37.2,
    pluie_7j_mm: 2.5,
    humidite_pct: 42,
    vent_kmh: 19,
    condition_fr: 'Chaud et sec',
    condition_wolof: 'Naaj bu tàng te wow',
    conseil_agricole: 'Paillage recommandé pour limiter l’évaporation.',
    iconType: 'hot',
    source: 'fallback'
  },
  {
    region: 'Kaolack',
    nom_wolof: 'Kawolax',
    zone_agro: 'Bassin Arachidier',
    latitude: 14.1519,
    longitude: -16.0726,
    cultures_phares: ['ARACHIDE', 'MIL', 'MAIS'],
    temp_actuelle_c: 32.1,
    temp_max_c: 35.8,
    pluie_7j_mm: 16.4,
    humidite_pct: 55,
    vent_kmh: 14,
    condition_fr: 'Averses locales',
    condition_wolof: 'Naaj ak taw bu ndaw ci Saloum',
    conseil_agricole: 'Bonne fenêtre pour le sarclage et le suivi arachide.',
    iconType: 'drizzle',
    source: 'fallback'
  },
  {
    region: 'Ziguinchor',
    nom_wolof: 'Sigiicoor',
    zone_agro: 'Casamance Fruitière',
    latitude: 12.5681,
    longitude: -16.2719,
    cultures_phares: ['MANGUE', 'RIZ', 'MAIS'],
    temp_actuelle_c: 28.6,
    temp_max_c: 31.5,
    pluie_7j_mm: 34.8,
    humidite_pct: 79,
    vent_kmh: 12,
    condition_fr: 'Humide & averses',
    condition_wolof: 'Taw bu baax ci Kasamaas',
    conseil_agricole: 'Vérifiez le drainage et inspectez le feuillage.',
    iconType: 'rain',
    source: 'fallback'
  }
];

export function getRegionBase(regionName) {
  if (!regionName) return SENEGAL_ZONES[1];
  const lower = String(regionName).trim().toLowerCase();
  return (
    SENEGAL_ZONES.find(
      (z) =>
        z.region.toLowerCase() === lower ||
        lower.includes(z.region.toLowerCase()) ||
        z.region.toLowerCase().includes(lower)
    ) || SENEGAL_ZONES[1]
  );
}

export function findNearestRegion(lat, lon) {
  const numLat = Number(lat);
  const numLon = Number(lon);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLon)) return SENEGAL_ZONES[1];

  let nearest = SENEGAL_ZONES[0];
  let bestDist = Infinity;

  for (const z of SENEGAL_ZONES) {
    const dLat = z.latitude - numLat;
    const dLon = z.longitude - numLon;
    const dist = dLat * dLat + dLon * dLon;
    if (dist < bestDist) {
      bestDist = dist;
      nearest = z;
    }
  }
  return nearest;
}

export function inferWeatherIconType(tempC, pluieMm, ventKmh = 16) {
  if (pluieMm >= 20) return 'rain';
  if (pluieMm >= 6) return 'drizzle';
  if (ventKmh >= 26) return 'wind';
  if (tempC >= 35) return 'hot';
  if (tempC >= 30) return 'sun';
  return 'cloud-sun';
}

export function inferConditionWolof(tempC, pluieMm) {
  if (pluieMm >= 20) return 'Taw bu baax ci gox bi';
  if (pluieMm >= 6) return 'Taw bu ndaw';
  if (tempC >= 35) return 'Naaj bu tàng te wow';
  return 'Naaj bu rafet';
}

export function normalizeZoneWeather(raw, idx = 0) {
  const regionName = raw?.region || raw?.nom || raw?.name || SENEGAL_ZONES[idx]?.region || 'Thiès';
  const base = getRegionBase(regionName);
  const m = raw?.meteo || raw?.current || raw || {};

  const tempActuelle = Number(
    m.temp_actuelle_c ?? m.temperature_c ?? m.temperature ?? m.temp_moy_c ?? base.temp_actuelle_c
  );
  const tempMax = Number(m.temp_max_c ?? m.temperature_max_c ?? tempActuelle + 3.2);
  const pluie7j = Number(m.pluie_7j_mm ?? m.precipitation_7j_mm ?? m.pluie_mm ?? base.pluie_7j_mm);
  const humidite = Number(m.humidite_pct ?? m.humidite ?? m.humidity_pct ?? base.humidite_pct);
  const vent = Number(m.vent_kmh ?? m.vent ?? m.wind_kmh ?? base.vent_kmh);

  const safeTemp = Number.isFinite(tempActuelle) ? Math.round(tempActuelle * 10) / 10 : base.temp_actuelle_c;
  const safeMax = Number.isFinite(tempMax) ? Math.round(tempMax * 10) / 10 : base.temp_max_c;
  const safeRain = Number.isFinite(pluie7j) ? Math.round(pluie7j * 10) / 10 : base.pluie_7j_mm;
  const safeHum = Number.isFinite(humidite) ? Math.round(humidite) : base.humidite_pct;
  const safeWind = Number.isFinite(vent) ? Math.round(vent) : base.vent_kmh;

  return {
    ...base,
    region: regionName,
    nom_wolof: raw?.nom_wolof || base.nom_wolof || regionName,
    niveau_risque: raw?.niveau_risque || m.niveau_risque || 'FAIBLE',
    latitude: Number.isFinite(Number(raw?.latitude ?? raw?.lat)) ? Number(raw.latitude ?? raw.lat) : base.latitude,
    longitude: Number.isFinite(Number(raw?.longitude ?? raw?.lon)) ? Number(raw.longitude ?? raw.lon) : base.longitude,
    temp_actuelle_c: safeTemp,
    temp_max_c: safeMax,
    pluie_7j_mm: safeRain,
    pluie_24h_mm: Number.isFinite(Number(m.pluie_24h_mm)) ? Number(m.pluie_24h_mm) : Math.round((safeRain / 7) * 10) / 10,
    humidite_pct: safeHum,
    vent_kmh: safeWind,
    condition_fr: raw?.condition_fr || m.condition_fr || raw?.condition || m.condition || base.condition_fr,
    condition_wolof: raw?.condition_wolof || m.condition_wolof || inferConditionWolof(safeTemp, safeRain),
    conseil_agricole: raw?.conseil_agricole || raw?.conseil || m.conseil_agricole || base.conseil_agricole,
    iconType: inferWeatherIconType(safeTemp, safeRain, safeWind),
    source: raw?.source || m.source || 'fallback',
    previsions_7j: normalizeSevenDayForecast(
      raw?.previsions_7j || raw?.previsions || raw?.forecast_7d || raw?.daily || m.previsions_7j,
      safeTemp,
      safeRain
    )
  };
}

export function normalizeSevenDayForecast(rawDaily, baseTemp = 30, pluie7j = 12) {
  const dayNames = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const todayIdx = new Date().getDay();

  if (Array.isArray(rawDaily) && rawDaily.length > 0) {
    return rawDaily.slice(0, 7).map((item, i) => {
      const label =
        item.jour_label ||
        item.jour ||
        (item.date
          ? new Date(item.date).toLocaleDateString('fr-FR', { weekday: 'short' })
          : dayNames[(todayIdx + i) % 7]);
      const tMax = Number(item.temp_max_c ?? item.temperature_max ?? item.temp_c ?? item.temp_moy_c ?? baseTemp);
      const tMin = Number(item.temp_min_c ?? item.temperature_min ?? Math.max(16, tMax - 6));
      const rain = Number(item.pluie_mm ?? item.precipitation_mm ?? item.pluie ?? 0);
      return {
        jour: String(label).replace('.', ''),
        temp_max_c: Math.round(tMax * 10) / 10,
        temp_min_c: Math.round(tMin * 10) / 10,
        pluie_mm: Math.round(Math.max(0, rain) * 10) / 10
      };
    });
  }

  const offsets = [0, 0.8, 1.4, -0.5, -1.1, 0.4, 0.9];
  const rainWeights = [0.1, 0.05, 0.28, 0.22, 0.15, 0.08, 0.12];
  return offsets.map((delta, i) => {
    const label = i === 0 ? 'Auj.' : dayNames[(todayIdx + i) % 7];
    const tMax = Math.round((baseTemp + 2.2 + delta) * 10) / 10;
    const tMin = Math.round((baseTemp - 4.2 + delta * 0.5) * 10) / 10;
    const rain = Math.round(pluie7j * rainWeights[i] * 10) / 10;
    return {
      jour: label,
      temp_max_c: tMax,
      temp_min_c: tMin,
      pluie_mm: rain
    };
  });
}
