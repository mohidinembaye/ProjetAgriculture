function formatPrediction(row) {
  if (!row) return null;
  const superficieHa = Number(row.superficie_ha);
  const rendementEstimeT = Number(row.rendement_estime_t);
  return {
    id: row.id,
    user_id: row.user_id,
    culture: row.culture,
    region: row.region,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    superficie_ha: superficieHa,
    rendement_unitaire_tha:
      row.rendement_unitaire_tha !== undefined
        ? Number(row.rendement_unitaire_tha)
        : Math.round((rendementEstimeT / Math.max(superficieHa, 0.0001)) * 1000) / 1000,
    rendement_estime_t: rendementEstimeT,
    confiance_min_t: Number(row.confiance_min_t),
    confiance_max_t: Number(row.confiance_max_t),
    meteo_snapshot: row.meteo_snapshot,
    facteurs: row.facteurs,
    created_at: row.created_at
  };
}

function formatDiagnostic(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    culture: row.culture,
    region: row.region,
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    image_bucket: row.image_bucket,
    image_object_key: row.image_object_key,
    image_url: `/api/images/${row.image_bucket}/${row.image_object_key}`,
    maladie_detectee: row.maladie_detectee,
    score_confiance: Number(row.score_confiance),
    recommandations: row.recommandations,
    created_at: row.created_at
  };
}

function formatIrrigationPlan(row) {
  if (!row) return null;
  const volumeMm = Number(row.volume_mm);
  const superficieM2 = row.superficie_m2 !== undefined ? Number(row.superficie_m2) : 1000;
  return {
    id: row.id,
    user_id: row.user_id,
    culture: row.culture,
    humidite_sol_pct: Number(row.humidite_sol_pct),
    superficie_m2: superficieM2,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    besoin_mm: volumeMm,
    volume_mm: volumeMm,
    volume_litres: Math.round(volumeMm * superficieM2),
    creneau_conseille: row.creneau_conseille,
    justification: row.justification,
    meteo_snapshot: row.meteo_snapshot,
    created_at: row.created_at
  };
}

export function createIaStore(pool) {
  return {
    async createPrediction({
      userId,
      culture,
      region,
      latitude,
      longitude,
      superficieHa,
      rendementEstimeT,
      confianceMinT,
      confianceMaxT,
      meteoSnapshot,
      facteurs
    }) {
      const res = await pool.query(
        `INSERT INTO predictions_rendement
         (user_id, culture, region, latitude, longitude, superficie_ha, rendement_estime_t, confiance_min_t, confiance_max_t, meteo_snapshot, facteurs)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb)
         RETURNING *`,
        [
          userId,
          culture,
          region,
          latitude,
          longitude,
          superficieHa,
          rendementEstimeT,
          confianceMinT,
          confianceMaxT,
          JSON.stringify(meteoSnapshot),
          JSON.stringify(facteurs)
        ]
      );
      return formatPrediction(res.rows[0]);
    },

    async listPredictions({ userId, isAdmin = false }) {
      const res = isAdmin
        ? await pool.query('SELECT * FROM predictions_rendement ORDER BY created_at DESC')
        : await pool.query('SELECT * FROM predictions_rendement WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
      return res.rows.map(formatPrediction);
    },

    async findPredictionById(id) {
      const res = await pool.query('SELECT * FROM predictions_rendement WHERE id = $1 LIMIT 1', [id]);
      return formatPrediction(res.rows[0]);
    },

    async createDiagnostic({
      userId,
      culture,
      region = null,
      latitude = null,
      longitude = null,
      imageBucket,
      imageObjectKey,
      maladieDetectee,
      scoreConfiance,
      recommandations
    }) {
      const res = await pool.query(
        `INSERT INTO diagnostics_maladies
         (user_id, culture, region, latitude, longitude, image_bucket, image_object_key, maladie_detectee, score_confiance, recommandations)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
         RETURNING *`,
        [
          userId,
          culture,
          region,
          latitude,
          longitude,
          imageBucket,
          imageObjectKey,
          maladieDetectee,
          scoreConfiance,
          JSON.stringify(recommandations)
        ]
      );
      return formatDiagnostic(res.rows[0]);
    },

    async listDiagnostics({ userId, isAdmin = false }) {
      const res = isAdmin
        ? await pool.query('SELECT * FROM diagnostics_maladies ORDER BY created_at DESC')
        : await pool.query('SELECT * FROM diagnostics_maladies WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
      return res.rows.map(formatDiagnostic);
    },

    async findDiagnosticById(id) {
      const res = await pool.query('SELECT * FROM diagnostics_maladies WHERE id = $1 LIMIT 1', [id]);
      return formatDiagnostic(res.rows[0]);
    },

    async listRecentDiagnostics({ fenetreJours = 7 } = {}) {
      const res = await pool.query(
        `SELECT * FROM diagnostics_maladies
         WHERE created_at >= NOW() - ($1 || ' days')::interval
         ORDER BY created_at DESC`,
        [String(fenetreJours)]
      );
      return res.rows.map(formatDiagnostic);
    },

    async createIrrigationPlan({
      userId,
      culture,
      humiditeSolPct,
      superficieM2 = 1000,
      latitude,
      longitude,
      volumeMm,
      creneauConseille,
      justification,
      meteoSnapshot
    }) {
      const res = await pool.query(
        `INSERT INTO plans_irrigation
         (user_id, culture, humidite_sol_pct, latitude, longitude, volume_mm, creneau_conseille, justification, meteo_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
         RETURNING *`,
        [
          userId,
          culture,
          humiditeSolPct,
          latitude,
          longitude,
          volumeMm,
          creneauConseille,
          justification,
          JSON.stringify(meteoSnapshot)
        ]
      );
      const formatted = formatIrrigationPlan(res.rows[0]);
      formatted.superficie_m2 = superficieM2;
      formatted.volume_litres = Math.round(volumeMm * superficieM2);
      return formatted;
    },

    async listIrrigationPlans({ userId, isAdmin = false }) {
      const res = isAdmin
        ? await pool.query('SELECT * FROM plans_irrigation ORDER BY created_at DESC')
        : await pool.query('SELECT * FROM plans_irrigation WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
      return res.rows.map(formatIrrigationPlan);
    },

    async listHistoriquePrix({ culture, marche = null }) {
      const res = marche
        ? await pool.query(
            `SELECT prix_kg FROM historique_prix
             WHERE UPPER(culture) = UPPER($1) AND LOWER(marche) = LOWER($2)
             ORDER BY date_releve ASC`,
            [culture, marche]
          )
        : await pool.query(
            `SELECT prix_kg FROM historique_prix
             WHERE UPPER(culture) = UPPER($1)
             ORDER BY date_releve ASC`,
            [culture]
          );
      return res.rows.map((r) => Number(r.prix_kg));
    }
  };
}
