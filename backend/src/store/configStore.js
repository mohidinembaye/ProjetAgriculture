export const DEFAULT_SEUILS = [
  { cle: 'stock_bas_defaut', valeur_num: 10, unite: 'unites', description: 'Seuil alerte stock bas par défaut (Q06)' },
  { cle: 'secheresse_pluie_7j_mm', valeur_num: 5, unite: 'mm', description: 'Pluie 7 jours minimale avant alerte sécheresse (Q06)' },
  { cle: 'secheresse_temp_max_c', valeur_num: 35, unite: 'C', description: 'Température maximale avant alerte sécheresse (Q06)' },
  { cle: 'maladie_min_diagnostics', valeur_num: 3, unite: 'cas', description: 'Nombre minimal de diagnostics pour alerte épidémique (Q06)' },
  { cle: 'maladie_rayon_km', valeur_num: 20, unite: 'km', description: 'Rayon géographique détection foyer maladie (Q06)' },
  { cle: 'maladie_fenetre_jours', valeur_num: 7, unite: 'jours', description: 'Fenêtre temporelle agrégation maladie (Q06)' },
  { cle: 'commission_collecte_pct', valeur_num: 8, unite: '%', description: 'Taux de commission prélevé à la collecte producteur' }
];

export function createConfigStore(pool) {
  async function ensureDefaults() {
    for (const s of DEFAULT_SEUILS) {
      await pool.query(
        `INSERT INTO config_seuils (cle, valeur_num, unite, description)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (cle) DO NOTHING`,
        [s.cle, s.valeur_num, s.unite, s.description]
      );
    }
  }

  return {
    async listSeuils() {
      await ensureDefaults();
      const { rows } = await pool.query('SELECT * FROM config_seuils ORDER BY cle ASC');
      return rows.map((r) => ({ ...r, valeur_num: Number(r.valeur_num) }));
    },

    async getSeuil(cle) {
      await ensureDefaults();
      const { rows } = await pool.query('SELECT * FROM config_seuils WHERE cle = $1 LIMIT 1', [cle]);
      return rows[0] ? { ...rows[0], valeur_num: Number(rows[0].valeur_num) } : null;
    },

    async updateSeuil(cle, valeurNum, updatedBy = null) {
      await ensureDefaults();
      const { rows } = await pool.query(
        `UPDATE config_seuils
         SET valeur_num = $1, updated_by = $2, updated_at = NOW()
         WHERE cle = $3
         RETURNING *`,
        [valeurNum, updatedBy, cle]
      );
      return rows[0] ? { ...rows[0], valeur_num: Number(rows[0].valeur_num) } : null;
    }
  };
}
