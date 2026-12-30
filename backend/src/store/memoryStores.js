import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';
import { DEFAULT_SEUILS } from './configStore.js';
import { ALLOWED_STATUT_TRANSITIONS, NON_CANCELLABLE_STATUTS } from './commandeStore.js';

function toPublicProduit(p) {
  const stock = Number(p.stock_disponible);
  const seuil = Number(p.seuil_alerte);
  return {
    id: p.id,
    titre: p.titre,
    categorie: p.categorie,
    description: p.description ?? null,
    region: p.region,
    unite: p.unite,
    prix_unitaire: Number(p.prix_unitaire),
    stock_disponible: stock,
    seuil_alerte: seuil,
    est_en_vente: Boolean(p.est_en_vente),
    alerte_seuil_bas: stock <= seuil,
    image_url: p.image_object_key ? `/api/images/produits/${p.image_object_key}` : null,
    created_at: p.created_at
  };
}

export function createMemoryStores() {
  const users = new Map();
  const signalements = new Map();
  const produits = new Map();
  const mouvements = [];
  const commandes = new Map();
  const audits = [];
  const predictions = new Map();
  const diagnostics = new Map();
  const irrigationPlans = new Map();
  const alertes = new Map();
  const alerteLectures = new Map(); // key: `${alerteId}:${userId}`
  const historiquePrix = [];
  const imageRecords = new Map(); // key: `${bucket}/${objectKey}`
  const paiementsCommandes = new Map();
  const paiementsAgriculteurs = new Map();
  const authOtps = [];
  const seuils = new Map(
    DEFAULT_SEUILS.map((s) => [s.cle, { ...s, updated_by: null, updated_at: new Date().toISOString() }])
  );

  // Verrou atomique séquentiel pour simuler SELECT ... FOR UPDATE en mémoire
  let txQueue = Promise.resolve();
  function withLock(fn) {
    const run = txQueue.then(fn, fn);
    txQueue = run.catch(() => {});
    return run;
  }

  return {
    userStore: {
      async findByEmail(email) {
        if (!email) return null;
        const lower = email.toLowerCase();
        for (const u of users.values()) {
          if (u.email && u.email.toLowerCase() === lower) return { ...u };
        }
        return null;
      },
      async findByTelephone(telephone) {
        if (!telephone) return null;
        for (const u of users.values()) {
          if (u.telephone && u.telephone === telephone) return { ...u };
        }
        return null;
      },
      async findById(id) {
        const u = users.get(id);
        return u ? { ...u } : null;
      },
      async create({
        email = null,
        passwordHash = null,
        telephone = null,
        telephoneVerifie = false,
        pinHash = null,
        nom,
        role,
        region = null,
        latitude = null,
        longitude = null
      }) {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const user = {
          id,
          email: email ? email.toLowerCase() : null,
          password_hash: passwordHash,
          telephone,
          telephone_verifie: Boolean(telephoneVerifie),
          pin_hash: pinHash,
          failed_login_attempts: 0,
          locked_until: null,
          nom,
          role,
          region,
          latitude,
          longitude,
          is_active: true,
          created_at: now,
          updated_at: now
        };
        users.set(id, user);
        return { ...user };
      },
      async recordFailedLogin(id, { maxAttempts = 5, lockMinutes = 15 } = {}) {
        const u = users.get(id);
        if (!u) return null;
        u.failed_login_attempts = (u.failed_login_attempts || 0) + 1;
        if (u.failed_login_attempts >= maxAttempts) {
          u.locked_until = new Date(Date.now() + lockMinutes * 60 * 1000).toISOString();
        }
        u.updated_at = new Date().toISOString();
        return { ...u };
      },
      async resetFailedLogins(id) {
        const u = users.get(id);
        if (!u) return null;
        u.failed_login_attempts = 0;
        u.locked_until = null;
        u.updated_at = new Date().toISOString();
        return { ...u };
      },
      async createOtp({ telephone, purpose, otpHash, expiresAt }) {
        const otp = {
          id: crypto.randomUUID(),
          telephone,
          purpose,
          otp_hash: otpHash,
          attempts: 0,
          expires_at: expiresAt instanceof Date ? expiresAt.toISOString() : expiresAt,
          consumed_at: null,
          created_at: new Date().toISOString()
        };
        authOtps.push(otp);
        return { ...otp };
      },
      async findLatestOtp({ telephone, purpose }) {
        for (let i = authOtps.length - 1; i >= 0; i -= 1) {
          const o = authOtps[i];
          if (o.telephone === telephone && o.purpose === purpose && !o.consumed_at) {
            return { ...o };
          }
        }
        return null;
      },
      async incrementOtpAttempts(id) {
        const o = authOtps.find((x) => x.id === id);
        if (o) o.attempts += 1;
      },
      async consumeOtp(id) {
        const o = authOtps.find((x) => x.id === id);
        if (o) o.consumed_at = new Date().toISOString();
      },
      async listAll() {
        return Array.from(users.values()).map(({ password_hash: _ph, pin_hash: _pin, ...rest }) => ({ ...rest }));
      },
      async updateRole(id, role) {
        const u = users.get(id);
        if (!u) return null;
        u.role = role;
        u.updated_at = new Date().toISOString();
        const { password_hash: _ph, pin_hash: _pin, ...rest } = u;
        return { ...rest };
      },
      async updateStatus(id, isActive) {
        const u = users.get(id);
        if (!u) return null;
        u.is_active = Boolean(isActive);
        u.updated_at = new Date().toISOString();
        const { password_hash: _ph, pin_hash: _pin, ...rest } = u;
        return { ...rest };
      },
      async countActiveAdmins() {
        let count = 0;
        for (const u of users.values()) {
          if (u.role === 'ADMIN' && u.is_active) count += 1;
        }
        return count;
      },
      async updateProfile(id, { nom, region }) {
        const u = users.get(id);
        if (!u) return null;
        u.nom = nom;
        u.region = region;
        u.updated_at = new Date().toISOString();
        const { password_hash: _ph, pin_hash: _pin, ...rest } = u;
        return { ...rest };
      }
    },

    signalementStore: {
      async create({
        clientId,
        titre,
        categorie,
        description = null,
        quantiteEstimee,
        unite = 'kg',
        prixSouhaite,
        region,
        latitude,
        longitude,
        imageKeys = []
      }) {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const sig = {
          id,
          client_id: clientId,
          agent_id: null,
          titre,
          categorie,
          description,
          quantite_estimee: Number(quantiteEstimee),
          quantite_collectee: null,
          unite,
          prix_souhaite: Number(prixSouhaite),
          region,
          latitude: Number(latitude),
          longitude: Number(longitude),
          statut: 'SIGNALE',
          motif_rejet: null,
          image_keys: [...imageKeys],
          assigned_at: null,
          collected_at: null,
          published_at: null,
          created_at: now,
          updated_at: now
        };
        signalements.set(id, sig);
        return { ...sig };
      },
      async findById(id) {
        const s = signalements.get(id);
        return s ? { ...s } : null;
      },
      async listAll() {
        return Array.from(signalements.values())
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
          .map((s) => ({ ...s }));
      },
      async listByClientId(clientId) {
        return Array.from(signalements.values())
          .filter((s) => s.client_id === clientId)
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
          .map((s) => ({ ...s }));
      },
      async updateByOwner({ id, titre, categorie, description, quantiteEstimee, unite, prixSouhaite, region }) {
        const s = signalements.get(id);
        if (!s) throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
        s.titre = titre;
        s.categorie = categorie;
        s.description = description;
        s.quantite_estimee = quantiteEstimee;
        s.unite = unite;
        s.prix_souhaite = prixSouhaite;
        s.region = region;
        s.updated_at = new Date().toISOString();
        return { ...s };
      },
      async assigner({ id, agentId }) {
        return withLock(async () => {
          const s = signalements.get(id);
          if (!s) throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
          if (s.statut !== 'SIGNALE') {
            throw new AppError(409, `Transition illégale depuis ${s.statut}`, 'INVALID_TRANSITION');
          }
          const now = new Date().toISOString();
          s.statut = 'ASSIGNE';
          s.agent_id = agentId;
          s.assigned_at = now;
          s.updated_at = now;
          return { ...s };
        });
      },
      async collecter({ id, agentId, quantiteCollectee, prixUnitaire, seuilAlerte = 10 }) {
        return withLock(async () => {
          const s = signalements.get(id);
          if (!s) throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
          if (s.statut !== 'ASSIGNE') {
            throw new AppError(409, `Transition illégale depuis ${s.statut}`, 'INVALID_TRANSITION');
          }
          const now = new Date().toISOString();
          const q = quantiteCollectee !== undefined ? Number(quantiteCollectee) : Number(s.quantite_estimee);
          const prix = prixUnitaire !== undefined ? Number(prixUnitaire) : (s.prix_souhaite > 0 ? s.prix_souhaite : 1);

          s.statut = 'COLLECTE_STOCKEE';
          s.quantite_collectee = q;
          s.agent_id = s.agent_id || agentId;
          s.collected_at = now;
          s.updated_at = now;

          const prodId = crypto.randomUUID();
          const firstKey = s.image_keys?.[0] || null;
          const prod = {
            id: prodId,
            signalement_id: s.id,
            agent_id: agentId,
            titre: s.titre,
            categorie: s.categorie,
            description: s.description,
            region: s.region,
            unite: s.unite,
            prix_unitaire: prix,
            stock_disponible: q,
            seuil_alerte: Number(seuilAlerte),
            est_en_vente: false,
            image_bucket: firstKey ? 'signalements' : null,
            image_object_key: firstKey,
            created_at: now,
            updated_at: now
          };
          produits.set(prodId, prod);

          const mvt = {
            id: crypto.randomUUID(),
            produit_id: prodId,
            produit_titre: prod.titre,
            acteur_id: agentId,
            type_mouvement: 'ENTREE',
            quantite_delta: q,
            stock_avant: 0,
            stock_apres: q,
            reference_type: 'SIGNALEMENT',
            reference_id: s.id,
            motif: 'Collecte signalement',
            created_at: now
          };
          mouvements.push(mvt);

          return { signalement: { ...s }, produit: { ...prod }, mouvement: { ...mvt } };
        });
      },
      async rejeter({ id, agentId, motifRejet }) {
        return withLock(async () => {
          const s = signalements.get(id);
          if (!s) throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
          if (s.statut !== 'SIGNALE' && s.statut !== 'ASSIGNE') {
            throw new AppError(409, `Transition illégale depuis ${s.statut}`, 'INVALID_TRANSITION');
          }
          const now = new Date().toISOString();
          s.statut = 'REJETE';
          s.motif_rejet = motifRejet;
          s.agent_id = s.agent_id || agentId;
          s.updated_at = now;
          return { ...s };
        });
      },
      async publier({ id, prixUnitaire }) {
        return withLock(async () => {
          const s = signalements.get(id);
          if (!s) throw new AppError(404, 'Signalement introuvable', 'NOT_FOUND');
          if (s.statut !== 'COLLECTE_STOCKEE') {
            throw new AppError(409, `Transition illégale depuis ${s.statut}`, 'INVALID_TRANSITION');
          }
          let prod = null;
          for (const p of produits.values()) {
            if (p.signalement_id === id) {
              prod = p;
              break;
            }
          }
          if (!prod) throw new AppError(409, 'Produit associé introuvable', 'PRODUCT_MISSING');

          const now = new Date().toISOString();
          s.statut = 'EN_VENTE';
          s.published_at = now;
          s.updated_at = now;

          prod.prix_unitaire = Number(prixUnitaire);
          prod.est_en_vente = true;
          prod.updated_at = now;

          return { signalement: { ...s }, produit: { ...prod } };
        });
      }
    },

    produitStore: {
      async listPublic({ categorie, region, enStock, q } = {}) {
        return Array.from(produits.values())
          .filter((p) => p.est_en_vente)
          .filter((p) => !categorie || p.categorie.toLowerCase() === categorie.toLowerCase())
          .filter((p) => !region || p.region.toLowerCase() === region.toLowerCase())
          .filter((p) => !enStock || p.stock_disponible > 0)
          .filter(
            (p) =>
              !q ||
              p.titre.toLowerCase().includes(q.toLowerCase()) ||
              (p.description || '').toLowerCase().includes(q.toLowerCase())
          )
          .map(toPublicProduit);
      },
      async findPublicById(id) {
        const p = produits.get(id);
        if (!p || !p.est_en_vente) return null;
        return toPublicProduit(p);
      },
      async findById(id) {
        const p = produits.get(id);
        return p ? { ...p } : null;
      },
      async listAll() {
        return Array.from(produits.values()).map((p) => ({
          ...p,
          alerte_seuil_bas: p.stock_disponible <= p.seuil_alerte
        }));
      },
      async listAlertesSeuil() {
        return Array.from(produits.values())
          .filter((p) => p.stock_disponible <= p.seuil_alerte)
          .map((p) => ({ ...p, alerte_seuil_bas: true }));
      },
      async updateAdmin(id, fields) {
        const p = produits.get(id);
        if (!p) return null;
        if (fields.prix_unitaire !== undefined) {
          p.prix_unitaire = Number(fields.prix_unitaire);
        }
        if (fields.seuil_alerte !== undefined) {
          p.seuil_alerte = Number(fields.seuil_alerte);
        }
        if (fields.est_en_vente !== undefined) {
          p.est_en_vente = Boolean(fields.est_en_vente);
        }
        p.updated_at = new Date().toISOString();
        return {
          ...p,
          alerte_seuil_bas: p.stock_disponible <= p.seuil_alerte
        };
      }
    },

    stockStore: {
      async listMouvements(produitId = null) {
        const list = produitId
          ? mouvements.filter((m) => m.produit_id === produitId)
          : mouvements;
        return [...list].reverse().map((m) => ({ ...m }));
      },
      async listByActor(acteurId, limit = 200, produitId = null) {
        const maxLimit = Math.min(Math.max(Number(limit) || 200, 1), 1000);
        const list = mouvements.filter(
          (m) => m.acteur_id === acteurId && (!produitId || m.produit_id === produitId)
        );
        return [...list].reverse().slice(0, maxLimit).map((m) => ({ ...m }));
      },
      async createAjustement({ produitId, acteurId, typeMouvement, quantiteDelta, motif }) {
        return withLock(async () => {
          const p = produits.get(produitId);
          if (!p) throw new AppError(404, 'Produit introuvable', 'NOT_FOUND');
          const stockAvant = Number(p.stock_disponible);
          const stockApres = Number((stockAvant + quantiteDelta).toFixed(2));
          if (stockApres < 0) {
            throw new AppError(409, 'Stock insuffisant pour cet ajustement', 'INSUFFICIENT_STOCK');
          }
          const now = new Date().toISOString();
          p.stock_disponible = stockApres;
          p.updated_at = now;

          const mvt = {
            id: crypto.randomUUID(),
            produit_id: produitId,
            produit_titre: p.titre,
            acteur_id: acteurId,
            type_mouvement: typeMouvement,
            quantite_delta: quantiteDelta,
            stock_avant: stockAvant,
            stock_apres: stockApres,
            reference_type: 'AJUSTEMENT_MANUEL',
            reference_id: produitId,
            motif,
            created_at: now
          };
          mouvements.push(mvt);
          return { produit: { ...p }, mouvement: { ...mvt } };
        });
      }
    },

    commandeStore: {
      async createCommandeAtomic({
        clientId,
        items,
        destinataireNom = null,
        telephone = null,
        region = null,
        adresseLivraison = null,
        modePaiement = 'LIVRAISON',
        statutPaiement = 'A_LA_LIVRAISON'
      }) {
        return withLock(async () => {
          const prepared = [];
          let montantTotal = 0;

          for (const item of items) {
            const p = produits.get(item.produitId);
            if (!p) throw new AppError(404, `Produit introuvable: ${item.produitId}`, 'NOT_FOUND');
            if (!p.est_en_vente) {
              throw new AppError(409, `Produit non disponible à la vente: ${p.titre}`, 'PRODUCT_NOT_FOR_SALE');
            }
            if (p.stock_disponible < item.quantite) {
              throw new AppError(
                409,
                `Stock insuffisant pour "${p.titre}" (disponible: ${p.stock_disponible})`,
                'INSUFFICIENT_STOCK',
                { produit_id: p.id, stock_disponible: p.stock_disponible, quantite_demandee: item.quantite }
              );
            }
            const sousTotal = Number((p.prix_unitaire * item.quantite).toFixed(2));
            montantTotal = Number((montantTotal + sousTotal).toFixed(2));
            prepared.push({
              prod: p,
              quantite: item.quantite,
              prixUnitaire: p.prix_unitaire,
              sousTotal,
              stockAvant: p.stock_disponible,
              stockApres: Number((p.stock_disponible - item.quantite).toFixed(2))
            });
          }

          const now = new Date().toISOString();
          const cmdId = crypto.randomUUID();
          const cmd = {
            id: cmdId,
            client_id: clientId,
            statut: 'CONFIRMEE',
            montant_total: montantTotal,
            destinataire_nom: destinataireNom,
            telephone,
            region,
            adresse_livraison: adresseLivraison,
            mode_paiement: modePaiement,
            statut_paiement: statutPaiement,
            livreur_id: null,
            motif_annulation: null,
            prepared_at: null,
            shipped_at: null,
            delivered_at: null,
            received_at: null,
            created_at: now
          };

          const lignes = [];
          const createdMvts = [];
          const alertesSeuilBas = [];

          for (const line of prepared) {
            line.prod.stock_disponible = line.stockApres;
            line.prod.updated_at = now;

            const ligne = {
              id: crypto.randomUUID(),
              commande_id: cmdId,
              produit_id: line.prod.id,
              produit_titre: line.prod.titre,
              unite: line.prod.unite,
              quantite: line.quantite,
              prix_unitaire: line.prixUnitaire,
              sous_total: line.sousTotal
            };
            lignes.push(ligne);

            const mvt = {
              id: crypto.randomUUID(),
              produit_id: line.prod.id,
              produit_titre: line.prod.titre,
              acteur_id: clientId,
              type_mouvement: 'SORTIE',
              quantite_delta: -line.quantite,
              stock_avant: line.stockAvant,
              stock_apres: line.stockApres,
              reference_type: 'COMMANDE',
              reference_id: cmdId,
              motif: 'Commande client',
              created_at: now
            };
            mouvements.push(mvt);
            createdMvts.push({ ...mvt });

            if (line.stockApres <= line.prod.seuil_alerte) {
              alertesSeuilBas.push({
                produit_id: line.prod.id,
                titre: line.prod.titre,
                stock_disponible: line.stockApres,
                seuil_alerte: line.prod.seuil_alerte
              });
            }
          }

          commandes.set(cmdId, { ...cmd, lignes });
          return {
            commande: { ...cmd },
            lignes,
            mouvements: createdMvts,
            alerte_seuil_bas: alertesSeuilBas.length > 0,
            alertes_seuil_bas: alertesSeuilBas
          };
        });
      },
      async findById(id) {
        const c = commandes.get(id);
        if (!c) return null;
        const client = users.get(c.client_id);
        return {
          ...c,
          client_nom: client?.nom ?? null,
          client_email: client?.email ?? null,
          lignes: c.lignes.map((l) => ({ ...l }))
        };
      },
      async listAll() {
        return Array.from(commandes.values())
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((c) => {
            const client = users.get(c.client_id);
            return {
              ...c,
              client_nom: client?.nom ?? null,
              client_email: client?.email ?? null,
              lignes: c.lignes.map((l) => ({ ...l }))
            };
          });
      },
      async listByClientId(clientId) {
        return Array.from(commandes.values())
          .filter((c) => c.client_id === clientId)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((c) => ({ ...c, lignes: c.lignes.map((l) => ({ ...l })) }));
      },
      async updateStatutAtomic({ commandeId, nouveauStatut, acteurId }) {
        return withLock(async () => {
          const c = commandes.get(commandeId);
          if (!c) throw new AppError(404, 'Commande introuvable', 'NOT_FOUND');

          const allowedNext = ALLOWED_STATUT_TRANSITIONS[c.statut] || [];
          if (!allowedNext.includes(nouveauStatut)) {
            throw new AppError(
              409,
              `Transition de statut invalide : ${c.statut} -> ${nouveauStatut}`,
              'INVALID_TRANSITION'
            );
          }

          const now = new Date().toISOString();
          c.statut = nouveauStatut;
          if (nouveauStatut === 'EN_PREPARATION') {
            c.prepared_at = now;
          } else if (nouveauStatut === 'EXPEDIEE') {
            c.livreur_id = c.livreur_id || acteurId;
            c.shipped_at = now;
          } else if (nouveauStatut === 'LIVREE') {
            c.livreur_id = c.livreur_id || acteurId;
            c.delivered_at = now;
            c.statut_paiement = 'PAYE';
          } else if (nouveauStatut === 'RECEPTION_CONFIRMEE') {
            c.received_at = now;
            c.statut_paiement = 'PAYE';
          }

          return { ...c, lignes: c.lignes.map((l) => ({ ...l })) };
        });
      },
      async annulerCommandeAtomic({ commandeId, acteurId, motifAnnulation = null }) {
        return withLock(async () => {
          const c = commandes.get(commandeId);
          if (!c) throw new AppError(404, 'Commande introuvable', 'NOT_FOUND');
          if (c.statut === 'ANNULEE') {
            throw new AppError(409, 'Cette commande est déjà annulée', 'ALREADY_CANCELLED');
          }
          if (NON_CANCELLABLE_STATUTS.has(c.statut)) {
            throw new AppError(
              409,
              `Impossible d'annuler une commande au statut ${c.statut}`,
              'INVALID_TRANSITION'
            );
          }
          const now = new Date().toISOString();
          c.statut = 'ANNULEE';
          c.motif_annulation = motifAnnulation;
          if (c.statut_paiement === 'PAYE') {
            c.statut_paiement = 'REMBOURSE';
          }

          const createdMvts = [];
          for (const l of c.lignes) {
            const p = produits.get(l.produit_id);
            const stockAvant = p.stock_disponible;
            const stockApres = Number((stockAvant + l.quantite).toFixed(2));
            p.stock_disponible = stockApres;
            p.updated_at = now;

            const mvt = {
              id: crypto.randomUUID(),
              produit_id: p.id,
              produit_titre: p.titre,
              acteur_id: acteurId,
              type_mouvement: 'RETOUR',
              quantite_delta: l.quantite,
              stock_avant: stockAvant,
              stock_apres: stockApres,
              reference_type: 'ANNULATION_COMMANDE',
              reference_id: c.id,
              motif: 'Annulation commande',
              created_at: now
            };
            mouvements.push(mvt);
            createdMvts.push({ ...mvt });
          }

          const { lignes: _l, ...cmdOnly } = c;
          return { commande: { ...cmdOnly }, mouvements: createdMvts };
        });
      }
    },

    configStore: {
      async listSeuils() {
        return Array.from(seuils.values()).map((s) => ({ ...s }));
      },
      async getSeuil(cle) {
        const s = seuils.get(cle);
        return s ? { ...s } : null;
      },
      async updateSeuil(cle, valeurNum, updatedBy = null) {
        const s = seuils.get(cle);
        if (!s) return null;
        s.valeur_num = Number(valeurNum);
        s.updated_by = updatedBy;
        s.updated_at = new Date().toISOString();
        return { ...s };
      }
    },

    auditStore: {
      async record({ acteurId = null, acteurRole = null, action, entiteType, entiteId = null, resultat, ipAddress = null, details = {} }) {
        const entry = {
          id: audits.length + 1,
          acteur_id: acteurId,
          acteur_role: acteurRole,
          action,
          entite_type: entiteType,
          entite_id: entiteId,
          resultat,
          ip_address: ipAddress,
          details,
          created_at: new Date().toISOString()
        };
        audits.push(entry);
        return { ...entry };
      },
      async list() {
        return [...audits].reverse();
      },
      async listByActor(acteurId, limit = 200) {
        const maxLimit = Math.min(Math.max(Number(limit) || 200, 1), 1000);
        return [...audits]
          .reverse()
          .filter((a) => a.acteur_id === acteurId)
          .slice(0, maxLimit);
      }
    },

    imageMetaStore: {
      async register({ bucket, objectKey, ownerId, mimeType, sizeBytes, isPublic = false }) {
        const record = { bucket, objectKey, ownerId, mimeType, sizeBytes, isPublic };
        imageRecords.set(`${bucket}/${objectKey}`, record);
        return { ...record };
      },
      async findByKey(bucket, objectKey) {
        for (const p of produits.values()) {
          if (
            p.est_en_vente &&
            p.image_object_key === objectKey &&
            (bucket === 'produits' || bucket === p.image_bucket)
          ) {
            return {
              bucket,
              actualBucket: p.image_bucket || bucket,
              objectKey,
              ownerId: p.agent_id,
              isPublic: true
            };
          }
        }
        const rec = imageRecords.get(`${bucket}/${objectKey}`);
        if (rec) return { ...rec };
        if (bucket === 'signalements') {
          for (const s of signalements.values()) {
            if (Array.isArray(s.image_keys) && s.image_keys.includes(objectKey)) {
              return {
                bucket,
                objectKey,
                ownerId: s.client_id,
                isPublic: false
              };
            }
          }
        }
        for (const d of diagnostics.values()) {
          if (d.image_bucket === bucket && d.image_object_key === objectKey) {
            return {
              bucket,
              objectKey,
              ownerId: d.user_id,
              isPublic: false
            };
          }
        }
        return null;
      }
    },

    iaStore: {
      async createPrediction({
        userId,
        culture,
        region,
        latitude,
        longitude,
        superficieHa,
        rendementUnitaireTha,
        rendementEstimeT,
        confianceMinT,
        confianceMaxT,
        meteoSnapshot,
        facteurs
      }) {
        const id = crypto.randomUUID();
        const record = {
          id,
          user_id: userId,
          culture,
          region,
          latitude: Number(latitude),
          longitude: Number(longitude),
          superficie_ha: Number(superficieHa),
          rendement_unitaire_tha:
            rendementUnitaireTha !== undefined
              ? Number(rendementUnitaireTha)
              : Math.round((Number(rendementEstimeT) / Math.max(Number(superficieHa), 0.0001)) * 1000) / 1000,
          rendement_estime_t: Number(rendementEstimeT),
          confiance_min_t: Number(confianceMinT),
          confiance_max_t: Number(confianceMaxT),
          meteo_snapshot: meteoSnapshot,
          facteurs,
          created_at: new Date().toISOString()
        };
        predictions.set(id, record);
        return { ...record };
      },

      async listPredictions({ userId, isAdmin = false }) {
        const list = Array.from(predictions.values()).filter((p) => isAdmin || p.user_id === userId);
        return list.sort((a, b) => b.created_at.localeCompare(a.created_at)).map((p) => ({ ...p }));
      },

      async findPredictionById(id) {
        const p = predictions.get(id);
        return p ? { ...p } : null;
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
        const id = crypto.randomUUID();
        const record = {
          id,
          user_id: userId,
          culture,
          region,
          latitude: latitude !== null && latitude !== undefined ? Number(latitude) : null,
          longitude: longitude !== null && longitude !== undefined ? Number(longitude) : null,
          image_bucket: imageBucket,
          image_object_key: imageObjectKey,
          image_url: `/api/images/${imageBucket}/${imageObjectKey}`,
          maladie_detectee: maladieDetectee,
          score_confiance: Number(scoreConfiance),
          recommandations: [...recommandations],
          created_at: new Date().toISOString()
        };
        diagnostics.set(id, record);
        return { ...record };
      },

      async listDiagnostics({ userId, isAdmin = false }) {
        const list = Array.from(diagnostics.values()).filter((d) => isAdmin || d.user_id === userId);
        return list.sort((a, b) => b.created_at.localeCompare(a.created_at)).map((d) => ({ ...d }));
      },

      async findDiagnosticById(id) {
        const d = diagnostics.get(id);
        return d ? { ...d } : null;
      },

      async listRecentDiagnostics({ fenetreJours = 7 } = {}) {
        const cutoff = Date.now() - Number(fenetreJours) * 24 * 60 * 60 * 1000;
        return Array.from(diagnostics.values())
          .filter((d) => new Date(d.created_at).getTime() >= cutoff)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((d) => ({ ...d }));
      },

      async createIrrigationPlan({
        userId,
        culture,
        humiditeSolPct,
        etatSol = null,
        superficieM2 = 1000,
        latitude,
        longitude,
        volumeMm,
        creneauConseille,
        justification,
        meteoSnapshot
      }) {
        const id = crypto.randomUUID();
        const record = {
          id,
          user_id: userId,
          culture,
          humidite_sol_pct: Number(humiditeSolPct),
          etat_sol: etatSol,
          superficie_m2: Number(superficieM2),
          latitude: Number(latitude),
          longitude: Number(longitude),
          besoin_mm: Number(volumeMm),
          volume_mm: Number(volumeMm),
          volume_litres: Math.round(Number(volumeMm) * Number(superficieM2)),
          creneau_conseille: creneauConseille,
          justification,
          meteo_snapshot: meteoSnapshot,
          created_at: new Date().toISOString()
        };
        irrigationPlans.set(id, record);
        return { ...record };
      },

      async listIrrigationPlans({ userId, isAdmin = false }) {
        const list = Array.from(irrigationPlans.values()).filter((p) => isAdmin || p.user_id === userId);
        return list.sort((a, b) => b.created_at.localeCompare(a.created_at)).map((p) => ({ ...p }));
      },

      async listHistoriquePrix({ culture, marche = null }) {
        return historiquePrix
          .filter(
            (h) =>
              h.culture.toUpperCase() === culture.toUpperCase() &&
              (!marche || h.marche.toLowerCase() === marche.toLowerCase())
          )
          .sort((a, b) => String(a.date_releve || '').localeCompare(String(b.date_releve || '')))
          .map((h) => Number(h.prix_kg));
      }
    },

    alerteStore: {
      async create({
        userId = null,
        typeAlerte,
        severite,
        region,
        latitude = null,
        longitude = null,
        rayonKm = 20,
        titre,
        message,
        metadata = {}
      }) {
        const id = crypto.randomUUID();
        const record = {
          id,
          user_id: userId,
          type_alerte: typeAlerte,
          severite,
          region,
          latitude: latitude !== null && latitude !== undefined ? Number(latitude) : null,
          longitude: longitude !== null && longitude !== undefined ? Number(longitude) : null,
          rayon_km: Number(rayonKm ?? 20),
          titre,
          message,
          metadata: { ...metadata },
          est_lue: false,
          lue: false,
          created_at: new Date().toISOString()
        };
        alertes.set(id, record);
        return { ...record };
      },

      async listForUser({ userId, region = null, nonLues = false, typeAlerte = null, severite = null, isAdmin = false }) {
        const severityOrder = { CRITIQUE: 1, HAUTE: 2, AVERTISSEMENT: 3, INFO: 4 };
        return Array.from(alertes.values())
          .filter((a) => {
            if (!isAdmin) {
              const isOwn = a.user_id === userId;
              const isZone = a.user_id === null && (!region || a.region.toLowerCase() === region.toLowerCase());
              if (!isOwn && !isZone) return false;
            }
            const estLue = userId ? alerteLectures.has(`${a.id}:${userId}`) : false;
            if (nonLues && estLue) return false;
            if (typeAlerte && a.type_alerte !== typeAlerte) return false;
            if (severite && a.severite !== severite) return false;
            return true;
          })
          .sort((a, b) => {
            const diff = (severityOrder[a.severite] ?? 9) - (severityOrder[b.severite] ?? 9);
            return diff !== 0 ? diff : b.created_at.localeCompare(a.created_at);
          })
          .map((a) => {
            const estLue = userId ? alerteLectures.has(`${a.id}:${userId}`) : false;
            return { ...a, est_lue: estLue, lue: estLue };
          });
      },

      async findById(id, userId = null) {
        const a = alertes.get(id);
        if (!a) return null;
        const estLue = userId ? alerteLectures.has(`${a.id}:${userId}`) : false;
        return { ...a, est_lue: estLue, lue: estLue };
      },

      async markAsRead(id, userId) {
        const a = alertes.get(id);
        if (!a) return null;
        if (userId) {
          const key = `${id}:${userId}`;
          if (!alerteLectures.has(key)) {
            alerteLectures.set(key, new Date().toISOString());
          }
        }
        const estLue = userId ? alerteLectures.has(`${id}:${userId}`) : false;
        return { ...a, est_lue: estLue, lue: estLue };
      },

      async existsRecentSimilar({ typeAlerte, region, maladie = null, withinHours = 6 }) {
        const cutoff = Date.now() - Number(withinHours) * 60 * 60 * 1000;
        const normRegion = String(region || '').toLowerCase();
        const normMaladie = maladie ? String(maladie).toLowerCase() : null;
        for (const a of alertes.values()) {
          if (a.type_alerte !== typeAlerte) continue;
          if (String(a.region || '').toLowerCase() !== normRegion) continue;
          if (new Date(a.created_at).getTime() < cutoff) continue;
          if (normMaladie !== null && String(a.metadata?.maladie || '').toLowerCase() !== normMaladie) continue;
          return true;
        }
        return false;
      }
    },

    marcheStore: {
      async upsertReleve({ culture, marche, region, prixKg, dateReleve, agentId = null, commentaire = null }) {
        const normCulture = String(culture).toUpperCase();
        const normMarche = String(marche).trim();
        const normRegion = String(region).trim();
        const now = new Date().toISOString();

        const existing = historiquePrix.find(
          (h) =>
            h.culture.toUpperCase() === normCulture &&
            h.marche.toLowerCase() === normMarche.toLowerCase() &&
            h.date_releve === dateReleve
        );

        if (existing) {
          existing.region = normRegion;
          existing.prix_kg = Number(prixKg);
          existing.agent_id = agentId;
          existing.commentaire = commentaire;
          existing.updated_at = now;
          return { ...existing };
        }

        const record = {
          id: crypto.randomUUID(),
          culture: normCulture,
          marche: normMarche,
          region: normRegion,
          prix_kg: Number(prixKg),
          date_releve: dateReleve,
          agent_id: agentId,
          commentaire,
          created_at: now,
          updated_at: now
        };
        historiquePrix.push(record);
        return { ...record };
      },

      async listReleves({ culture = null, region = null, marche = null, limit = 100 } = {}) {
        const maxLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
        return historiquePrix
          .filter((h) => !culture || h.culture.toUpperCase() === culture.toUpperCase())
          .filter((h) => !region || h.region.toLowerCase() === region.toLowerCase())
          .filter((h) => !marche || h.marche.toLowerCase() === marche.toLowerCase())
          .sort((a, b) => {
            const d = b.date_releve.localeCompare(a.date_releve);
            return d !== 0 ? d : String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at));
          })
          .slice(0, maxLimit)
          .map((h) => ({ ...h }));
      }
    },

    paiementStore: {
      async create({
        commandeId,
        fournisseur,
        montant,
        referenceExterne = null,
        idempotencyKey,
        statut = 'INITIE',
        checkoutUrl = null
      }) {
        const id = crypto.randomUUID();
        const record = {
          id,
          commande_id: commandeId,
          fournisseur,
          montant: Number(montant),
          reference_externe: referenceExterne,
          idempotency_key: idempotencyKey,
          statut,
          checkout_url: checkoutUrl,
          webhook_payload: {},
          paid_at: null,
          created_at: new Date().toISOString()
        };
        paiementsCommandes.set(id, record);
        return { ...record };
      },
      async findById(id) {
        const p = paiementsCommandes.get(id);
        return p ? { ...p } : null;
      },
      async findByIdempotencyKey(key) {
        for (const p of paiementsCommandes.values()) {
          if (p.idempotency_key === key) return { ...p };
        }
        return null;
      },
      async findByReference(reference) {
        for (const p of paiementsCommandes.values()) {
          if (p.reference_externe === reference) return { ...p };
        }
        return null;
      },
      async listByCommandeId(commandeId) {
        return Array.from(paiementsCommandes.values())
          .filter((p) => p.commande_id === commandeId)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((p) => ({ ...p }));
      },
      async markWebhookSuccessAtomic({ paiementId, webhookPayload = {} }) {
        return withLock(async () => {
          const p = paiementsCommandes.get(paiementId);
          if (!p) return null;
          if (p.statut === 'SUCCES') {
            return { paiement: { ...p }, alreadyPaid: true };
          }
          p.statut = 'SUCCES';
          p.webhook_payload = webhookPayload || {};
          p.paid_at = new Date().toISOString();

          const c = commandes.get(p.commande_id);
          if (c) {
            c.statut_paiement = 'PAYE';
          }
          return { paiement: { ...p }, alreadyPaid: false };
        });
      }
    },

    paiementAgriStore: {
      async create({
        numeroRecu,
        signalementId,
        agriculteurId,
        agentCollecteurId,
        quantiteCollectee,
        unite,
        prixAchatUnitaire,
        montantBrut,
        tauxCommissionPct,
        montantCommission,
        montantNetProducteur
      }) {
        for (const pa of paiementsAgriculteurs.values()) {
          if (pa.signalement_id === signalementId) {
            return { ...pa };
          }
        }
        const id = crypto.randomUUID();
        const record = {
          id,
          numero_recu: numeroRecu,
          signalement_id: signalementId,
          agriculteur_id: agriculteurId,
          agent_collecteur_id: agentCollecteurId,
          quantite_collectee: Number(quantiteCollectee),
          unite,
          prix_achat_unitaire: Number(prixAchatUnitaire),
          montant_brut: Number(montantBrut),
          taux_commission_pct: Number(tauxCommissionPct),
          montant_commission: Number(montantCommission),
          montant_net_producteur: Number(montantNetProducteur),
          statut: 'A_DECAISSER',
          mode_paiement: null,
          reference_paiement: null,
          decaisse_par: null,
          decaisse_at: null,
          note_paiement: null,
          paye_par: null,
          paid_at: null,
          created_at: new Date().toISOString()
        };
        paiementsAgriculteurs.set(id, record);
        return { ...record };
      },
      async findById(id) {
        const pa = paiementsAgriculteurs.get(id);
        return pa ? { ...pa } : null;
      },
      async findBySignalementId(signalementId) {
        for (const pa of paiementsAgriculteurs.values()) {
          if (pa.signalement_id === signalementId) return { ...pa };
        }
        return null;
      },
      async nextSequenceNumber(year) {
        const prefix = `REC-${year}-`;
        let count = 0;
        for (const pa of paiementsAgriculteurs.values()) {
          if (String(pa.numero_recu).startsWith(prefix)) count += 1;
        }
        return count + 1;
      },
      async listByAgriculteurId(agriculteurId) {
        return Array.from(paiementsAgriculteurs.values())
          .filter((pa) => pa.agriculteur_id === agriculteurId)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((pa) => ({ ...pa }));
      },
      async listByAgentCollecteurId(agentCollecteurId) {
        return Array.from(paiementsAgriculteurs.values())
          .filter((pa) => pa.agent_collecteur_id === agentCollecteurId)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((pa) => {
            const agri = users.get(pa.agriculteur_id);
            return {
              ...pa,
              agriculteur_nom: agri?.nom ?? null,
              agriculteur_email: agri?.email ?? null,
              agriculteur_telephone: agri?.telephone ?? null
            };
          });
      },
      async listAll() {
        return Array.from(paiementsAgriculteurs.values())
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((pa) => {
            const agri = users.get(pa.agriculteur_id);
            return {
              ...pa,
              agriculteur_nom: agri?.nom ?? null,
              agriculteur_email: agri?.email ?? null,
              agriculteur_telephone: agri?.telephone ?? null
            };
          });
      },
      async markDisbursed(id, { modePaiement, referencePaiement, decaissePar }) {
        const pa = paiementsAgriculteurs.get(id);
        if (!pa || pa.statut !== 'A_DECAISSER') return null;
        pa.statut = 'DECAISSE';
        pa.mode_paiement = modePaiement;
        pa.reference_paiement = referencePaiement;
        pa.decaisse_par = decaissePar;
        pa.decaisse_at = new Date().toISOString();
        return { ...pa };
      },
      async markPaid(id, { modePaiement = null, referencePaiement = null, notePaiement = null, payePar }) {
        const pa = paiementsAgriculteurs.get(id);
        if (!pa || pa.statut !== 'DECAISSE') return null;
        pa.statut = 'PAYE';
        if (modePaiement) pa.mode_paiement = modePaiement;
        if (referencePaiement) pa.reference_paiement = referencePaiement;
        pa.note_paiement = notePaiement;
        pa.paye_par = payePar;
        pa.paid_at = new Date().toISOString();
        return { ...pa };
      }
    }
  };
}
