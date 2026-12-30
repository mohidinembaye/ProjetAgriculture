import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, registerAndLogin, TEST_CONFIG } from './helpers/testApp.js';
import { hashPassword, signJwt } from '../src/services/authService.js';

const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01
]);

describe('Lot 2 - Boutique, Stock Atomique & Commandes (TC-28 à TC-33)', () => {
  let srv;
  let agriculteur;
  let client1;
  let client2;
  let agent;

  beforeEach(async () => {
    srv = await createTestServer();
    agriculteur = await registerAndLogin(srv.baseUrl, {
      email: 'vendeur@ferme.sn',
      nom: 'Vendeur Secret',
      role: 'AGRICULTEUR'
    });
    client1 = await registerAndLogin(srv.baseUrl, {
      email: 'client1@ferme.sn',
      nom: 'Client Un',
      role: 'CLIENT'
    });
    client2 = await registerAndLogin(srv.baseUrl, {
      email: 'client2@ferme.sn',
      nom: 'Client Deux',
      role: 'CLIENT'
    });
    const agentHash = await hashPassword('Agent@2026!');
    const agentUser = await srv.stores.userStore.create({
      email: 'agent@ferme.sn',
      passwordHash: agentHash,
      nom: 'Agent Stock',
      role: 'AGENT_TERRAIN'
    });
    agent = {
      user: agentUser,
      token: signJwt({ sub: agentUser.id, role: agentUser.role }, TEST_CONFIG.jwtSecret)
    };
  });

  afterEach(async () => {
    await srv.close();
  });

  async function seedProduitEnVente({ quantite = 25, prix = 500, withImage = false } = {}) {
    let imageKeys = [];
    if (withImage) {
      const form = new FormData();
      form.append('bucket', 'signalements');
      form.append('file', new Blob([VALID_JPEG], { type: 'image/jpeg' }), 'mangue.jpg');
      const up = await fetch(`${srv.baseUrl}/api/images/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${agriculteur.token}` },
        body: form
      });
      const upBody = await up.json();
      imageKeys = [upBody.objectKey];
    }

    const resSig = await fetch(`${srv.baseUrl}/api/signalements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agriculteur.token}` },
      body: JSON.stringify({
        titre: 'Oignons Violets',
        categorie: 'LEGUMES',
        quantite,
        prix_souhaite: prix,
        latitude: 14.7886,
        longitude: -16.926,
        region: 'Thiès',
        image_keys: imageKeys
      })
    });
    const { signalement } = await resSig.json();

    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/assigner`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agent.token}` }
    });
    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/collecter`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
      body: JSON.stringify({ quantite_collectee: quantite })
    });
    const resPub = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/publier`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
      body: JSON.stringify({ prix_unitaire: prix })
    });
    const { produit } = await resPub.json();
    return { produit, imageKey: imageKeys[0] || null };
  }

  it('TC-28: GET /api/boutique/produits retourne uniquement les produits EN_VENTE sans PII et autorise image publique', async () => {
    const { produit, imageKey } = await seedProduitEnVente({ quantite: 30, prix: 450, withImage: true });

    // Créer un second signalement resté à SIGNALE
    await fetch(`${srv.baseUrl}/api/signalements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agriculteur.token}` },
      body: JSON.stringify({
        titre: 'Riz non publié',
        categorie: 'CEREALES',
        quantite: 50,
        prix_souhaite: 300,
        latitude: 14.7,
        longitude: -16.9,
        region: 'Saint-Louis'
      })
    });

    const res = await fetch(`${srv.baseUrl}/api/boutique/produits`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.produits.length, 1);
    assert.equal(body.produits[0].id, produit.id);
    assert.equal(body.produits[0].email, undefined);
    assert.equal(body.produits[0].password_hash, undefined);
    assert.equal(body.produits[0].client_id, undefined);

    // Lecture publique de l'image via /api/images/produits/:key
    const imgRes = await fetch(`${srv.baseUrl}/api/images/produits/${imageKey}`);
    assert.equal(imgRes.status, 200);
  });

  it('TC-29: POST /api/commandes calcule montant_total serveur, décrémente stock, crée SORTIE et alerte seuil bas', async () => {
    const { produit } = await seedProduitEnVente({ quantite: 25, prix: 500 });

    const res = await fetch(`${srv.baseUrl}/api/commandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${client1.token}` },
      body: JSON.stringify({
        produit_id: produit.id,
        quantite: 18,
        montant_total: 1 // tentative de falsification ignorée côté serveur
      })
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.commande.montant_total, 9000);
    assert.equal(body.alerte_seuil_bas, true);
    assert.equal(body.mouvements[0].type_mouvement, 'SORTIE');
    assert.equal(body.mouvements[0].quantite_delta, -18);
    assert.equal(body.mouvements[0].stock_apres, 7);

    // Vérifier GET /api/stock/alertes-seuil
    const alertRes = await fetch(`${srv.baseUrl}/api/stock/alertes-seuil`, {
      headers: { Authorization: `Bearer ${agent.token}` }
    });
    assert.equal(alertRes.status, 200);
    const alertBody = await alertRes.json();
    assert.equal(alertBody.produits.length, 1);
    assert.equal(alertBody.produits[0].stock_disponible, 7);
  });

  it('TC-30: POST /api/commandes rejette avec 409 si stock insuffisant', async () => {
    const { produit } = await seedProduitEnVente({ quantite: 7, prix: 500 });

    const res = await fetch(`${srv.baseUrl}/api/commandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${client1.token}` },
      body: JSON.stringify({ produit_id: produit.id, quantite: 10 })
    });
    assert.equal(res.status, 409);

    const prodRes = await fetch(`${srv.baseUrl}/api/boutique/produits/${produit.id}`);
    const prodBody = await prodRes.json();
    assert.equal(prodBody.produit.stock_disponible, 7);
  });

  it('TC-31: Concurrence ACID - 2 commandes simultanées de 15 sur stock=20 -> exactement 1x 201 et 1x 409', async () => {
    const { produit } = await seedProduitEnVente({ quantite: 20, prix: 400 });

    const [r1, r2] = await Promise.all([
      fetch(`${srv.baseUrl}/api/commandes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${client1.token}` },
        body: JSON.stringify({ produit_id: produit.id, quantite: 15 })
      }),
      fetch(`${srv.baseUrl}/api/commandes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${client2.token}` },
        body: JSON.stringify({ produit_id: produit.id, quantite: 15 })
      })
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const prodRes = await fetch(`${srv.baseUrl}/api/boutique/produits/${produit.id}`);
    const prodBody = await prodRes.json();
    assert.equal(prodBody.produit.stock_disponible, 5);
  });

  it('TC-32: DELETE / PUT / PATCH /api/stock/mouvements/:id retourne 405 Method Not Allowed', async () => {
    const { produit } = await seedProduitEnVente({ quantite: 20, prix: 400 });
    const mvts = await srv.stores.stockStore.listMouvements(produit.id);
    const mvtId = mvts[0].id;

    for (const method of ['DELETE', 'PUT', 'PATCH']) {
      const res = await fetch(`${srv.baseUrl}/api/stock/mouvements/${mvtId}`, {
        method,
        headers: { Authorization: `Bearer ${agent.token}` }
      });
      assert.equal(res.status, 405);
    }
  });

  it('TC-33: Annulation de commande par son propriétaire crée mouvement compensatoire RETOUR et ABAC bloque un tiers', async () => {
    const { produit } = await seedProduitEnVente({ quantite: 15, prix: 500 });
    const orderRes = await fetch(`${srv.baseUrl}/api/commandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${client1.token}` },
      body: JSON.stringify({ produit_id: produit.id, quantite: 10 })
    });
    const { commande } = await orderRes.json();

    // Un autre client ne peut pas annuler (403)
    const forbiddenRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/annuler`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${client2.token}` }
    });
    assert.equal(forbiddenRes.status, 403);

    // Le propriétaire annule (200)
    const cancelRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/annuler`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${client1.token}` }
    });
    assert.equal(cancelRes.status, 200);
    const cancelBody = await cancelRes.json();
    assert.equal(cancelBody.commande.statut, 'ANNULEE');
    assert.equal(cancelBody.mouvements[0].type_mouvement, 'RETOUR');
    assert.equal(cancelBody.mouvements[0].quantite_delta, 10);

    const prodRes = await fetch(`${srv.baseUrl}/api/boutique/produits/${produit.id}`);
    const prodBody = await prodRes.json();
    assert.equal(prodBody.produit.stock_disponible, 15);
  });

  it('Stock ajustement manuel AJUSTEMENT positif et rejet si stock négatif (409)', async () => {
    const { produit } = await seedProduitEnVente({ quantite: 10, prix: 500 });

    const okRes = await fetch(`${srv.baseUrl}/api/stock/ajustements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
      body: JSON.stringify({
        produit_id: produit.id,
        type_mouvement: 'AJUSTEMENT',
        quantite_delta: 5,
        motif: 'Inventaire physique'
      })
    });
    assert.equal(okRes.status, 201);

    const badRes = await fetch(`${srv.baseUrl}/api/stock/ajustements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
      body: JSON.stringify({
        produit_id: produit.id,
        type_mouvement: 'AJUSTEMENT',
        quantite_delta: -50,
        motif: 'Correction impossible'
      })
    });
    assert.equal(badRes.status, 409);
  });

  it('RBAC commandes: AGRICULTEUR reçoit 403 sur POST et GET ; AGENT_TERRAIN et ADMIN reçoivent 403 sur POST et 200 sur GET /api/commandes', async () => {
    const { produit } = await seedProduitEnVente({ quantite: 10, prix: 500 });
    const adminHash = await hashPassword('Admin@2026!');
    const adminUser = await srv.stores.userStore.create({
      email: 'admin.cmd@ferme.sn',
      passwordHash: adminHash,
      nom: 'Admin Cmd',
      role: 'ADMIN'
    });
    const adminToken = signJwt({ sub: adminUser.id, role: adminUser.role }, TEST_CONFIG.jwtSecret);

    for (const [label, token, expectedGetStatus] of [
      ['AGRICULTEUR', agriculteur.token, 403],
      ['AGENT_TERRAIN', agent.token, 200],
      ['ADMIN', adminToken, 200]
    ]) {
      const postRes = await fetch(`${srv.baseUrl}/api/commandes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ produit_id: produit.id, quantite: 1 })
      });
      assert.equal(postRes.status, 403, `${label} devrait recevoir 403 sur POST /api/commandes`);

      const getRes = await fetch(`${srv.baseUrl}/api/commandes`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(getRes.status, expectedGetStatus, `${label} devrait recevoir ${expectedGetStatus} sur GET /api/commandes`);
    }
  });
});
