function toPublicProduit(row) {
  const stock = Number(row.stock_disponible);
  const seuil = Number(row.seuil_alerte);
  return {
    id: row.id,
    titre: row.titre,
    categorie: row.categorie,
    description: row.description ?? null,
    region: row.region,
    unite: row.unite,
    prix_unitaire: Number(row.prix_unitaire),
    stock_disponible: stock,
    seuil_alerte: seuil,
    est_en_vente: Boolean(row.est_en_vente),
    alerte_seuil_bas: stock <= seuil,
    image_url: row.image_object_key ? `/api/images/produits/${row.image_object_key}` : null,
    created_at: row.created_at
  };
}

export function createProduitStore(pool) {
  return {
    async listPublic({ categorie, region, enStock, q } = {}) {
      const conditions = ['est_en_vente = TRUE'];
      const params = [];

      if (categorie) {
        params.push(categorie);
        conditions.push(`LOWER(categorie) = LOWER($${params.length})`);
      }
      if (region) {
        params.push(region);
        conditions.push(`LOWER(region) = LOWER($${params.length})`);
      }
      if (enStock) {
        conditions.push('stock_disponible > 0');
      }
      if (q) {
        params.push(`%${q}%`);
        conditions.push(`(titre ILIKE $${params.length} OR COALESCE(description, '') ILIKE $${params.length})`);
      }

      const { rows } = await pool.query(
        `SELECT id, titre, categorie, description, region, unite, prix_unitaire,
                stock_disponible, seuil_alerte, est_en_vente, image_bucket, image_object_key, created_at
         FROM produits_boutique
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC`,
        params
      );
      return rows.map(toPublicProduit);
    },

    async findPublicById(id) {
      const { rows } = await pool.query(
        `SELECT id, titre, categorie, description, region, unite, prix_unitaire,
                stock_disponible, seuil_alerte, est_en_vente, image_bucket, image_object_key, created_at
         FROM produits_boutique
         WHERE id = $1 AND est_en_vente = TRUE
         LIMIT 1`,
        [id]
      );
      return rows[0] ? toPublicProduit(rows[0]) : null;
    },

    async findById(id) {
      const { rows } = await pool.query('SELECT * FROM produits_boutique WHERE id = $1 LIMIT 1', [id]);
      return rows[0] || null;
    },

    async listAll() {
      const { rows } = await pool.query(
        'SELECT * FROM produits_boutique ORDER BY created_at DESC'
      );
      return rows.map((r) => ({
        ...r,
        prix_unitaire: Number(r.prix_unitaire),
        stock_disponible: Number(r.stock_disponible),
        seuil_alerte: Number(r.seuil_alerte),
        alerte_seuil_bas: Number(r.stock_disponible) <= Number(r.seuil_alerte)
      }));
    },

    async listAlertesSeuil() {
      const { rows } = await pool.query(
        `SELECT * FROM produits_boutique
         WHERE stock_disponible <= seuil_alerte
         ORDER BY stock_disponible ASC`
      );
      return rows.map((r) => ({
        ...r,
        prix_unitaire: Number(r.prix_unitaire),
        stock_disponible: Number(r.stock_disponible),
        seuil_alerte: Number(r.seuil_alerte),
        alerte_seuil_bas: true
      }));
    },

    async updateAdmin(id, fields) {
      const sets = [];
      const params = [];

      if (fields.prix_unitaire !== undefined) {
        params.push(Number(fields.prix_unitaire));
        sets.push(`prix_unitaire = $${params.length}`);
      }
      if (fields.seuil_alerte !== undefined) {
        params.push(Number(fields.seuil_alerte));
        sets.push(`seuil_alerte = $${params.length}`);
      }
      if (fields.est_en_vente !== undefined) {
        params.push(Boolean(fields.est_en_vente));
        sets.push(`est_en_vente = $${params.length}`);
      }
      if (sets.length === 0) return null;

      sets.push('updated_at = NOW()');
      params.push(id);

      const { rows } = await pool.query(
        `UPDATE produits_boutique SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
        params
      );
      if (!rows[0]) return null;
      const r = rows[0];
      return {
        ...r,
        prix_unitaire: Number(r.prix_unitaire),
        stock_disponible: Number(r.stock_disponible),
        seuil_alerte: Number(r.seuil_alerte),
        alerte_seuil_bas: Number(r.stock_disponible) <= Number(r.seuil_alerte)
      };
    }
  };
}
