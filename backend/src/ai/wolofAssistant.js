import { AppError } from '../utils/errors.js';
import { SENEGAL_ZONES, findZoneByRegion, validateCoordinates } from '../adapters/weatherAdapter.js';
import { predictYield } from './yieldPredictor.js';
import { forecastPrice } from './priceForecaster.js';
import { optimizeIrrigation } from './irrigationOptimizer.js';
import { DISEASE_CATALOG } from './diseaseDetector.js';

const MAX_QUESTION_LENGTH = 1000;

export const CROP_LABELS = {
  TOMATE: { wolof: 'tamaate', fr: 'tomate' },
  OIGNON: { wolof: 'soble', fr: 'oignon' },
  MAIS: { wolof: 'mboq', fr: 'maïs' },
  RIZ: { wolof: 'ceeb (maalo)', fr: 'riz' },
  ARACHIDE: { wolof: 'gerte', fr: 'arachide' },
  MIL: { wolof: 'dugub', fr: 'mil' },
  MANGUE: { wolof: 'màngo', fr: 'mangue' }
};

const DISEASE_WOLOF_TIPS = {
  TOMATE:
    'Dindi xob yi feebar (Mildiou) te lakk leen. Jëfandikoo garab bu am cuivre (bouillie bordelaise) ci suba te bañ di suuxal kaw xob yi ci ngoon.',
  MAIS:
    'Wàññi feebar bi (Helminthosporiose) ak toxal mbey (gerte walla ñebbe) ci at mi di ñëw, te setal tool bi ginnaaw góob.',
  MIL:
    'Buddi garab yi am feebar (Mildiou du mil) te faj jiwu yi bala ngay ji.',
  RIZ:
    'Yemalaale engrais azote bi ngir bañ Pyriculariose te bàyyi ndox mi yem ci tool bi.',
  ARACHIDE:
    'Defal rotation 3 at bala ngay jëlaat gerte ci benn tool bi te jëfandikoo garab fongicide su xob yi tàmbalee am tàkk (Cercosporiose).',
  OIGNON:
    'Suuxal ci goutte-à-goutte ngir bañ ndox di tooy ci xob yi (Alternariose) te dindi xob yi yaxu.',
  MANGUE:
    'Dagg bantan yi dee ngir ngelaw di jaar ci biir garab gi te aar tóor-tóor yi ci jamonoy taw (Anthracnose).'
};

const INTENT_RULES = [
  {
    intent: 'MALADIE',
    keywords: [
      { word: 'feebar', weight: 3 },
      { word: 'faj', weight: 2.5 },
      { word: 'xob', weight: 2 },
      { word: 'yaxu', weight: 2 },
      { word: 'garab', weight: 1.5 },
      { word: 'maladie', weight: 3 },
      { word: 'maladies', weight: 3 },
      { word: 'mildiou', weight: 3 },
      { word: 'anthracnose', weight: 3 },
      { word: 'alternariose', weight: 3 },
      { word: 'pyriculariose', weight: 3 },
      { word: 'cercosporiose', weight: 3 },
      { word: 'helminthosporiose', weight: 3 },
      { word: 'feuille', weight: 2 },
      { word: 'feuilles', weight: 2 },
      { word: 'tache', weight: 2 },
      { word: 'taches', weight: 2 },
      { word: 'traiter', weight: 2.5 },
      { word: 'traitement', weight: 2.5 },
      { word: 'soigner', weight: 2.5 },
      { word: 'diagnostic', weight: 2.5 },
      { word: 'parasite', weight: 2.5 },
      { word: 'champignon', weight: 2.5 },
      { word: 'jaunissement', weight: 2 }
    ]
  },
  {
    intent: 'IRRIGATION',
    keywords: [
      { word: 'ndox', weight: 3 },
      { word: 'suuxal', weight: 3.5 },
      { word: 'soxal', weight: 2.5 },
      { word: 'roose', weight: 2.5 },
      { word: 'irrigation', weight: 3.5 },
      { word: 'irriguer', weight: 3.5 },
      { word: 'arroser', weight: 3.5 },
      { word: 'arrosage', weight: 3.5 },
      { word: 'eau', weight: 2 },
      { word: 'humidite', weight: 2 },
      { word: 'goutte', weight: 2 },
      { word: 'litre', weight: 2 },
      { word: 'litres', weight: 2 },
      { word: 'creneau', weight: 1.5 }
    ]
  },
  {
    intent: 'PRIX',
    keywords: [
      { word: 'jar', weight: 3 },
      { word: 'njeg', weight: 3.5 },
      { word: 'jaay', weight: 3 },
      { word: 'marse', weight: 2.5 },
      { word: 'prix', weight: 3.5 },
      { word: 'vendre', weight: 3 },
      { word: 'vente', weight: 2.5 },
      { word: 'marche', weight: 2.5 },
      { word: 'fcfa', weight: 2.5 },
      { word: 'tarif', weight: 2.5 },
      { word: 'cout', weight: 2 },
      { word: 'tendance', weight: 2 },
      { word: 'kilo', weight: 1.5 },
      { word: 'cours', weight: 1.5 }
    ]
  },
  {
    intent: 'RENDEMENT',
    keywords: [
      { word: 'goob', weight: 3.5 },
      { word: 'rendement', weight: 3.5 },
      { word: 'recolte', weight: 3 },
      { word: 'hectare', weight: 3 },
      { word: 'hectares', weight: 3 },
      { word: 'ha', weight: 2 },
      { word: 'ton', weight: 2.5 },
      { word: 'tonne', weight: 2.5 },
      { word: 'tonnes', weight: 2.5 },
      { word: 'superficie', weight: 2.5 },
      { word: 'production', weight: 2 },
      { word: 'estimer', weight: 2 },
      { word: 'prediction', weight: 2.5 },
      { word: 'mbey', weight: 1.5 }
    ]
  },
  {
    intent: 'METEO',
    keywords: [
      { word: 'taw', weight: 3.5 },
      { word: 'naaj', weight: 3.5 },
      { word: 'ngelaw', weight: 3 },
      { word: 'niir', weight: 2.5 },
      { word: 'tang', weight: 2 },
      { word: 'sedd', weight: 2 },
      { word: 'meteo', weight: 3.5 },
      { word: 'pluie', weight: 3 },
      { word: 'pluies', weight: 3 },
      { word: 'soleil', weight: 2.5 },
      { word: 'temperature', weight: 3 },
      { word: 'climat', weight: 2.5 },
      { word: 'vent', weight: 2.5 },
      { word: 'orage', weight: 3 },
      { word: 'secheresse', weight: 3 },
      { word: 'temps', weight: 2 },
      { word: 'prevision', weight: 2 }
    ]
  },
  {
    intent: 'BOUTIQUE',
    keywords: [
      { word: 'boutique', weight: 3.5 },
      { word: 'butik', weight: 3.5 },
      { word: 'jend', weight: 3.5 },
      { word: 'acheter', weight: 3.5 },
      { word: 'achat', weight: 3 },
      { word: 'commander', weight: 3 },
      { word: 'commande', weight: 2.5 },
      { word: 'produit', weight: 2.5 },
      { word: 'produits', weight: 2.5 },
      { word: 'stock', weight: 2.5 },
      { word: 'catalogue', weight: 2.5 },
      { word: 'disponible', weight: 2 },
      { word: 'panier', weight: 2.5 }
    ]
  }
];

const WOLOF_LEXICON = new Set([
  'naka', 'lan', 'mooy', 'la', 'laa', 'ci', 'bi', 'yi', 'gi', 'ji', 'wi', 'mi', 'si', 'ki',
  'ak', 'bu', 'yu', 'te', 'ngir', 'ndax', 'naata', 'tey', 'suba', 'sama', 'sunu', 'am', 'amna',
  'nanu', 'koy', 'war', 'men', 'def', 'wax', 'baax', 'na', 'di', 'dafa', 'dina', 'walla', 'fi',
  'foofu', 'tool', 'mbey', 'baykat', 'salam', 'salaam', 'aleekum', 'nanga', 'jamm', 'jerejef',
  'taw', 'naaj', 'ngelaw', 'niir', 'jar', 'njeg', 'jaay', 'feebar', 'faj', 'xob', 'ndox',
  'suuxal', 'soxal', 'goob', 'jend', 'tamaate', 'soble', 'mboq', 'mbaxal', 'ceeb', 'maalo',
  'gerte', 'dugub', 'mango', 'cees', 'ndar', 'ndakaaru', 'luga', 'kawolax', 'sigiicoor', 'butik'
]);

const FRENCH_LEXICON = new Set([
  'quel', 'quelle', 'quels', 'quelles', 'comment', 'combien', 'pourquoi', 'quand', 'ou',
  'bonjour', 'bonsoir', 'salut', 'merci', 'svp', 'demain', 'aujourd', 'hui',
  'est', 'sont', 'fait', 'faire', 'faut', 'peux', 'puis', 'veux', 'dois',
  'le', 'les', 'du', 'des', 'un', 'une', 'au', 'aux', 'dans', 'pour', 'avec', 'sur', 'mon', 'ma', 'mes',
  'meteo', 'pluie', 'temps', 'soleil', 'temperature', 'vent', 'secheresse',
  'prix', 'vendre', 'vente', 'marche', 'tendance',
  'maladie', 'maladies', 'feuille', 'feuilles', 'traiter', 'traitement', 'soigner', 'diagnostic',
  'irrigation', 'irriguer', 'arroser', 'arrosage', 'eau', 'humidite', 'sol',
  'rendement', 'recolte', 'superficie', 'parcelle', 'champ', 'production',
  'acheter', 'achat', 'commander', 'produit', 'produits', 'catalogue', 'disponible',
  'tomate', 'tomates', 'oignon', 'oignons', 'riz', 'arachide', 'arachides', 'mil', 'mangue', 'mangues'
]);

const REGION_PATTERNS = [
  { region: 'Dakar', tokens: ['dakar', 'ndakaaru', 'ndakaru', 'cap-vert', 'cap vert'] },
  { region: 'Thiès', tokens: ['thies', 'cees', 'niayes', 'mbour', 'tivaouane'] },
  { region: 'Saint-Louis', tokens: ['saint-louis', 'saint louis', 'st-louis', 'ndar', 'podor', 'dagana', 'vallee'] },
  { region: 'Louga', tokens: ['louga', 'luga', 'potou', 'linguere', 'kebemer'] },
  { region: 'Kaolack', tokens: ['kaolack', 'kawolax', 'kaolak', 'saloum', 'fatick', 'kaffrine'] },
  { region: 'Ziguinchor', tokens: ['ziguinchor', 'sigiicoor', 'casamance', 'sedhiou', 'kolda', 'bignona'] }
];

export function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function tokenize(normText) {
  return normText
    .replace(/[^a-z0-9'-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function validateQuestion(question) {
  if (typeof question !== 'string' || question.trim().length === 0) {
    throw new AppError(400, 'La question est obligatoire et ne peut pas être vide', 'INVALID_QUESTION');
  }
  const trimmed = question.trim();
  if (trimmed.length > MAX_QUESTION_LENGTH) {
    throw new AppError(
      400,
      `La question ne doit pas dépasser ${MAX_QUESTION_LENGTH} caractères`,
      'QUESTION_TOO_LONG'
    );
  }
  return trimmed;
}

export function detectLanguage(rawQuestion) {
  const norm = normalizeText(rawQuestion);
  const tokens = tokenize(norm);

  let wolofScore = 0;
  let frenchScore = 0;

  for (const tok of tokens) {
    if (WOLOF_LEXICON.has(tok)) wolofScore += 1;
    if (FRENCH_LEXICON.has(tok)) frenchScore += 1;
  }

  // Indices orthographiques spécifiques au wolof (ñ, ë, ó, à)
  if (/[ñëó]/i.test(rawQuestion)) {
    wolofScore += 2;
  }

  if (wolofScore > 0 && frenchScore === 0) return 'wolof';
  if (frenchScore > 0 && wolofScore === 0) return 'francais';
  if (wolofScore >= frenchScore * 2 && wolofScore > 0) return 'wolof';
  if (frenchScore >= wolofScore * 2 && frenchScore > 0) return 'francais';
  if (wolofScore > 0 && frenchScore > 0) return 'mixte';
  return 'wolof';
}

export function detectIntent(rawQuestion) {
  const norm = normalizeText(rawQuestion);
  const tokens = tokenize(norm);
  const tokenSet = new Set(tokens);

  let bestIntent = 'AIDE';
  let bestScore = 0;

  for (const rule of INTENT_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (tokenSet.has(kw.word)) {
        score += kw.weight;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIntent = rule.intent;
    }
  }

  return bestIntent;
}

export function detectCrop(rawQuestion) {
  const lowerRaw = String(rawQuestion || '').toLowerCase();
  const norm = normalizeText(rawQuestion);
  const tokens = tokenize(norm);
  const tokenSet = new Set(tokens);

  if (tokenSet.has('tamaate') || tokenSet.has('tamate') || tokenSet.has('tomate') || tokenSet.has('tomates')) {
    return 'TOMATE';
  }
  if (tokenSet.has('soble') || tokenSet.has('sooble') || tokenSet.has('oignon') || tokenSet.has('oignons')) {
    return 'OIGNON';
  }
  if (tokenSet.has('ceeb') || tokenSet.has('maalo') || tokenSet.has('malo') || tokenSet.has('riz')) {
    return 'RIZ';
  }
  if (
    tokenSet.has('gerte') ||
    tokenSet.has('guerte') ||
    tokenSet.has('arachide') ||
    tokenSet.has('arachides') ||
    tokenSet.has('cacahuete')
  ) {
    return 'ARACHIDE';
  }
  if (tokenSet.has('dugub') || tokenSet.has('souna') || tokenSet.has('mil') || tokenSet.has('millet')) {
    return 'MIL';
  }
  if (tokenSet.has('mango') || tokenSet.has('mangue') || tokenSet.has('mangues') || tokenSet.has('manguier')) {
    return 'MANGUE';
  }
  // Pour MAÏS : éviter le faux positif avec la conjonction française "mais"
  if (tokenSet.has('mboq') || tokenSet.has('mbaxal') || /\bma[ïî]s\b/i.test(lowerRaw)) {
    return 'MAIS';
  }
  if (
    /\b(du|de|le|culture|prix|rendement|recolte|maladie|champ|parcelle|stock|ha|hectare|tonnes?|arroser|irriguer)\s+mais\b/.test(
      norm
    )
  ) {
    return 'MAIS';
  }

  return null;
}

export function detectRegion(rawQuestion) {
  const norm = normalizeText(rawQuestion);
  const padded = ` ${norm.replace(/[^a-z0-9-]+/g, ' ')} `;

  for (const entry of REGION_PATTERNS) {
    for (const tok of entry.tokens) {
      if (padded.includes(` ${tok} `)) {
        return findZoneByRegion(entry.region);
      }
    }
  }
  return null;
}

export function extractNumericHints(rawQuestion) {
  const norm = normalizeText(rawQuestion).replace(/,/g, '.');
  const hints = {};

  const haMatch = norm.match(/(\d+(?:\.\d+)?)\s*(?:ha|hectares?)\b/);
  if (haMatch) {
    const val = Number(haMatch[1]);
    if (Number.isFinite(val) && val > 0 && val <= 10000) hints.superficie_ha = val;
  }

  const m2Match = norm.match(/(\d+(?:\.\d+)?)\s*(?:m2|m²|metres?\s*carres?)\b/);
  if (m2Match) {
    const val = Number(m2Match[1]);
    if (Number.isFinite(val) && val > 0 && val <= 1_000_000) hints.superficie_m2 = val;
  }

  const humMatch = norm.match(/(\d+(?:\.\d+)?)\s*%/);
  if (humMatch) {
    const val = Number(humMatch[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 100) hints.humidite_sol_pct = val;
  }

  const daysMatch = norm.match(/(\d+)\s*(?:jours?|j|fan)\b/);
  if (daysMatch) {
    const val = Number(daysMatch[1]);
    if (Number.isFinite(val) && val >= 1 && val <= 90) hints.horizon_jours = val;
  }

  return hints;
}

function cleanForTts(text) {
  return String(text || '')
    .replace(/°C/g, ' degrés')
    .replace(/\s+/g, ' ')
    .trim();
}

function defaultSuggestionsForIntent(intent) {
  const catalog = {
    METEO: [
      'Ñaata ndox laa war a suuxal sama tamaate tey ?',
      'Ñaata la soble di jar ci Ndakaaru ?',
      'Naka taw bi ci Louga ak Saint-Louis ?'
    ],
    PRIX: [
      'Ñaata la gerte di jar ci Kaolack ?',
      'Naka taw bi ci Cees tey ?',
      'Lan mooy am ci boutique bi ngir jënd ceeb ?'
    ],
    MALADIE: [
      'Sama xob yi soble am nañu feebar, naka laa koy faj ?',
      'Ñaata ndox laa war a suuxal sama tamaate ?',
      'Naka taw bi ci Cees tey ?'
    ],
    IRRIGATION: [
      'Naka taw bi ak naaj bi ci Cees tey ?',
      'Ñaata ton mboq laa mën a góob ci 2 hectare ?',
      'Sama xob yi tamaate am nañu feebar, naka laa koy faj ?'
    ],
    RENDEMENT: [
      'Ñaata la mboq di jar ci Kaolack ?',
      'Naka taw bi ci Kaolack tey ?',
      'Ñaata ndox laa war a suuxal sama dugub ?'
    ],
    BOUTIQUE: [
      'Ñaata la màngo di jar ci Sigiicoor ?',
      'Naka taw bi ci Ndakaaru tey ?',
      'Ñaata ton ceeb laa mën a góob ci Ndar ?'
    ],
    AIDE: [
      'Naka taw bi ak naaj bi ci Cees tey ?',
      'Ñaata la soble di jar ci Ndakaaru ?',
      'Sama xob yi tamaate am nañu feebar, naka laa koy faj ?',
      'Ñaata ndox laa war a suuxal sama tamaate ci Ndar ?'
    ]
  };
  return catalog[intent] || catalog.AIDE;
}

export async function processWolofQuestion({
  question,
  region: explicitRegion = null,
  latitude: explicitLat = null,
  longitude: explicitLon = null,
  langue: preferredLang = null,
  user = null,
  services = {}
}) {
  const questionOriginale = validateQuestion(question);
  const langueDetectee = detectLanguage(questionOriginale);
  const intention = detectIntent(questionOriginale);
  const detectedCrop = detectCrop(questionOriginale);
  const detectedZone = detectRegion(questionOriginale);
  const hints = extractNumericHints(questionOriginale);

  const fallbackZone =
    detectedZone ||
    findZoneByRegion(explicitRegion) ||
    findZoneByRegion(user?.region) ||
    findZoneByRegion(intention === 'PRIX' ? 'Dakar' : 'Thiès') ||
    SENEGAL_ZONES[1];

  const hasExplicitLat = explicitLat !== null && explicitLat !== undefined;
  const hasExplicitLon = explicitLon !== null && explicitLon !== undefined;

  let lat = fallbackZone.latitude;
  let lon = fallbackZone.longitude;
  if (hasExplicitLat || hasExplicitLon) {
    const validated = validateCoordinates(explicitLat, explicitLon);
    if (!detectedZone) {
      lat = validated.lat;
      lon = validated.lon;
    }
  }
  const regionName = fallbackZone.region;
  const regionWolof = fallbackZone.nom_wolof;

  const { weatherAdapter, iaStore, produitStore } = services;

  let reponseWolof = '';
  let reponseFrancais = '';
  let donneesAssociees = {};

  if (intention === 'METEO') {
    const meteo = await weatherAdapter.getWeather({ latitude: lat, longitude: lon });
    const temp = meteo.temp_actuelle_c ?? meteo.temp_moy_c;
    const condWo = meteo.condition_wolof || 'Naaj bu rafet';
    const condFr = meteo.condition || 'Ensoleillé';

    reponseWolof =
      `Ci ${regionWolof} (${regionName}), tey jamono dafa mel ni : ${condWo}. ` +
      `Tàngoor bi mi ngi ci ${temp} °C (max ${meteo.temp_max_c} °C), taw ci 7 fan yi di ñëw : ${meteo.pluie_7j_mm} mm, ngelaw : ${meteo.vent_kmh} km/h. ` +
      (meteo.pluie_7j_mm < 5 && meteo.temp_max_c > 35
        ? 'Moytul ndox mi : suuxal sa tool ci suba teel (6h ba 8h).'
        : 'Jamono baax na ngir liggéey ci tool bi.');

    reponseFrancais =
      `À ${regionName}, la météo actuelle est : ${condFr} (${temp} °C, max ${meteo.temp_max_c} °C, ` +
      `pluie cumulée 7j : ${meteo.pluie_7j_mm} mm, vent : ${meteo.vent_kmh} km/h). ${meteo.conseil_agricole}`;

    donneesAssociees = {
      region: regionName,
      ...(detectedCrop ? { culture: detectedCrop } : {}),
      meteo
    };
  } else if (intention === 'PRIX') {
    const crop = detectedCrop || fallbackZone.cultures_phares[0] || 'OIGNON';
    const labels = CROP_LABELS[crop] || { wolof: crop.toLowerCase(), fr: crop.toLowerCase() };
    const horizon = hints.horizon_jours || 7;

    let historique = null;
    if (iaStore?.listHistoriquePrix) {
      const dbSeries = await iaStore.listHistoriquePrix({ culture: crop, marche: regionName });
      if (dbSeries.length >= 2) historique = dbSeries;
    }

    const prevision = forecastPrice({
      culture: crop,
      marche: regionName,
      horizon_jours: horizon,
      historique_prix: historique
    });

    const tendanceWolof =
      prevision.tendance === 'HAUSSE'
        ? 'day yokku (hausse)'
        : prevision.tendance === 'BAISSE'
          ? 'day wàññiku (baisse)'
          : 'dafa yem (stable)';

    const conseilVenteWolof = prevision.vente_favorable
      ? 'Jamono bu baax la ngir jaay sa mbey !'
      : 'Mën nga xaar tuuti walla nga denc sa mbey ba njëg bi yokku.';

    reponseWolof =
      `Ci marse bu ${regionWolof} (${regionName}), kilo ${labels.wolof} mi ngi jar tey ${prevision.prix_actuel_kg} FCFA. ` +
      `Ci ${horizon} fan yi di ñëw, njëg bi ${tendanceWolof} ba ${prevision.prix_projete_kg} FCFA/kg. ${conseilVenteWolof}`;

    reponseFrancais =
      `Sur le marché de ${regionName}, le prix actuel (${labels.fr}) est de ${prevision.prix_actuel_kg} FCFA/kg ` +
      `avec une projection à J+${horizon} de ${prevision.prix_projete_kg} FCFA/kg (tendance ${prevision.tendance}). ${prevision.recommandation}`;

    donneesAssociees = {
      culture: crop,
      region: regionName,
      prevision
    };
  } else if (intention === 'MALADIE') {
    const crop = detectedCrop || 'TOMATE';
    const labels = CROP_LABELS[crop] || { wolof: crop.toLowerCase(), fr: crop.toLowerCase() };
    const profile = DISEASE_CATALOG[crop] || DISEASE_CATALOG.TOMATE;
    const wolofTip = DISEASE_WOLOF_TIPS[crop] || DISEASE_WOLOF_TIPS.TOMATE;

    reponseWolof =
      `Ci mbeyum ${labels.wolof}, feebar bi gën a faral di dal xob yi mooy ${profile.maladie_detectee}. ` +
      `${wolofTip} Mën nga jël nataal (photo) ci xob bi ngir IA bi seet ko ci "Diagnostic Maladies".`;

    reponseFrancais =
      `Pour la culture de ${labels.fr}, la maladie la plus fréquente est : ${profile.maladie_detectee} ` +
      `(indice de référence ${Math.round(profile.score_confiance * 100)}%). Recommandations : ${profile.recommandations.join(' ')}`;

    donneesAssociees = {
      culture: crop,
      region: regionName,
      maladie: {
        culture: crop,
        ...profile
      }
    };
  } else if (intention === 'IRRIGATION') {
    const crop = detectedCrop || 'TOMATE';
    const labels = CROP_LABELS[crop] || { wolof: crop.toLowerCase(), fr: crop.toLowerCase() };
    const meteo = await weatherAdapter.getWeather({ latitude: lat, longitude: lon });
    const humiditeSol = hints.humidite_sol_pct ?? 35;
    const superficieM2 = hints.superficie_m2 ?? (hints.superficie_ha ? Math.round(hints.superficie_ha * 10000) : 1000);

    const plan = optimizeIrrigation({
      culture: crop,
      humidite_sol_pct: humiditeSol,
      superficie_m2: superficieM2,
      pluie_prevue_mm: meteo.pluie_24h_mm ?? 0,
      temperature_max: meteo.temp_max_c ?? meteo.temp_moy_c ?? 30
    });

    reponseWolof =
      plan.besoin_mm > 0
        ? `Ngir suuxal sa ${labels.wolof} ci ${regionWolof} (${superficieM2} m², tooyaayu suuf ${humiditeSol}%), ` +
          `soxla nga ${plan.besoin_mm} mm walla ${plan.volume_litres} liitar ndox. Waxtu wi gën a baax mooy ${plan.creneau_conseille}.`
        : `Suuf si ci ${regionWolof} tooy na ba pare (${humiditeSol}%) walla taw dina wàcc : soxlawoo suuxal sa ${labels.wolof} tey.`;

    reponseFrancais =
      `Plan d'irrigation pour ${labels.fr} à ${regionName} (${superficieM2} m²) : ` +
      `${plan.besoin_mm} mm (${plan.volume_litres} L), créneau conseillé ${plan.creneau_conseille}. ${plan.justification}`;

    donneesAssociees = {
      culture: crop,
      region: regionName,
      plan,
      meteo
    };
  } else if (intention === 'RENDEMENT') {
    const crop = detectedCrop || fallbackZone.cultures_phares[0] || 'MAIS';
    const labels = CROP_LABELS[crop] || { wolof: crop.toLowerCase(), fr: crop.toLowerCase() };
    const superficieHa = hints.superficie_ha ?? 2;
    const meteo = await weatherAdapter.getWeather({ latitude: lat, longitude: lon });

    const prediction = predictYield({
      culture: crop,
      superficie_ha: superficieHa,
      region: regionName,
      latitude: lat,
      longitude: lon,
      meteo_snapshot: meteo
    });

    reponseWolof =
      `Ci ${superficieHa} hectare ${labels.wolof} ci ${regionWolof} (${regionName}), ` +
      `mën nga góob lu tollu ci ${prediction.rendement_estime_t} ton ` +
      `(${prediction.rendement_unitaire_tha} ton/ha, ci diggante ${prediction.confiance_min_t} ak ${prediction.confiance_max_t} ton).`;

    reponseFrancais =
      `Estimation de rendement pour ${superficieHa} ha de ${labels.fr} à ${regionName} : ` +
      `${prediction.rendement_estime_t} tonnes (${prediction.rendement_unitaire_tha} t/ha, intervalle [${prediction.confiance_min_t}, ${prediction.confiance_max_t}] t).`;

    donneesAssociees = {
      culture: crop,
      region: regionName,
      prediction,
      meteo
    };
  } else if (intention === 'BOUTIQUE') {
    const allProduits = produitStore?.listPublic
      ? await produitStore.listPublic({ enStock: true })
      : [];

    let matching = allProduits;
    if (detectedCrop) {
      const labels = CROP_LABELS[detectedCrop];
      const needleFr = normalizeText(labels?.fr || detectedCrop);
      const filtered = allProduits.filter((p) => {
        const txt = normalizeText(`${p.titre} ${p.categorie} ${p.description || ''}`);
        return txt.includes(needleFr) || txt.includes(detectedCrop.toLowerCase());
      });
      if (filtered.length > 0) matching = filtered;
    }

    const top = matching.slice(0, 4);
    if (top.length > 0) {
      const listWo = top.map((p) => `${p.titre} (${p.prix_unitaire} FCFA/${p.unite})`).join(', ');
      reponseWolof =
        `Ci boutique ProjetAgricole, am nañu ${matching.length} produit yu baax te jàppandi tey : ${listWo}. ` +
        'Mën nga jënd ci boutique bi ak livraison ci Senegaal yépp.';
      reponseFrancais =
        `${matching.length} produit(s) agricole(s) disponible(s) en boutique actuellement : ${listWo}. ` +
        'Consultez la boutique pour passer commande en direct des producteurs.';
    } else {
      reponseWolof =
        'Ci jamono jii amul produit bu bees ci boutique bi, waaye mën nga seet ci yenn jamono walla nga duggal sa rékolt.';
      reponseFrancais =
        'Aucun produit en stock ne correspond actuellement à votre recherche en boutique. Revenez bientôt ou parcourez le catalogue complet.';
    }

    donneesAssociees = {
      ...(detectedCrop ? { culture: detectedCrop } : {}),
      region: regionName,
      total: matching.length,
      produits: top
    };
  } else {
    reponseWolof =
      'Salaam aleekum ! Maa ngi tudd Assistant IA ProjetAgricole. Mën naa la dimbali ci Wolof walla ci Français ngir : ' +
      'taw ak naaj (météo), njëgu marse (prix), feebaru xob yi (maladies), suuxal tool bi (irrigation), góob (rendement) ak boutique bi.';
    reponseFrancais =
      'Bonjour ! Je suis l’assistant agricole IA bilingue Wolof / Français de ProjetAgricole. ' +
      'Posez-moi vos questions sur la météo, les prix du marché, les maladies des plantes, l’irrigation, les rendements ou la boutique.';
    donneesAssociees = {
      region: regionName,
      zones_disponibles: SENEGAL_ZONES.map((z) => z.region)
    };
  }

  const useFrenchVoice =
    preferredLang === 'fr' || (preferredLang !== 'wo' && langueDetectee === 'francais');
  const texteVocal = cleanForTts(useFrenchVoice ? reponseFrancais : reponseWolof);

  return {
    intention,
    langue_detectee: langueDetectee,
    question_originale: questionOriginale,
    reponse_wolof: reponseWolof,
    reponse_francais: reponseFrancais,
    texte_vocal: texteVocal,
    donnees_associees: donneesAssociees,
    suggestions_wolof: defaultSuggestionsForIntent(intention)
  };
}
