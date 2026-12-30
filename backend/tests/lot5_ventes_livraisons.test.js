import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, registerAndLogin, TEST_CONFIG } from './helpers/testApp.js';
import { hashPassword, signJwt } from '../src/services/authService.js';

describe('Lot 5 - Ventes, Livraisons, Caisse, Admin & Isolation Agent', () => {
  let srv;
  let agriculteur;
  let client1;
  let client2;
  let agent1;
  let agent2;
  let admin;

  beforeEach(async () => {
    srv = await createTestServer();
    agriculteur = await registerAndLogin(srv.baseUrl, {
      email: 'agri.l5@ferme.sn',
      nom: 'Agri Lot5',
      role: 'AGRICULTEUR'
    });
    client1 = await registerAndLogin(srv.baseUrl, {
      email: 'client1.l5@ferme.sn',
      nom: 'Fatou Client',
      role: 'CLIENT'
    });
    client2 = await registerAndLogin(srv.baseUrl, {
      email: 'client2.l5@ferme.sn',
      nom: 'Mamadou Client',
      role: 'CLIENT'
    });

    const pwdHash = await hashPassword('Staff@2026!');
    const a1 = await srv.stores.userStore.create({
      email: 'agent1.l5@ferme.sn',
      passwordHash: pwdHash,
      nom: 'Agent Un',
      role: 'AGENT_TERRAIN'
    });
    const a2 = await srv.stores.userStore.create({
      email: 'agent2.l5@ferme.sn',
      passwordHash: pwdHash,
      nom: 'Agent Deux',
      role: 'AGENT_TERRAIN'
    });
    const adm = await srv.stores.userStore.create({
      email: 'admin.l5@ferme.sn',
      passwordHash: pwdHash,
      nom: 'Super Admin',
      role: 'ADMIN'
    });

    agent1 = { user: a1, token: signJwt({ sub: a1.id, role: a1.role }, TEST_CONFIG.jwtSecret) };
    agent2 = { user: a2, token: signJwt({ sub: a2.id, role: a2.role }, TEST_CONFIG.jwtSecret) };
    admin = { user: adm, token: signJwt({ sub: adm.id, role: adm.role }, TEST_CONFIG.jwtSecret) };
  });

  afterEach(async () => {
    await srv.close();
  });

  async function seedProduit({ quantite = 30, prix = 1000 } = {}) {
    const resSig = await fetch(`${srv.baseUrl}/api/signalements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agriculteur.token}` },
      body: JSON.stringify({
        titre: 'Tomates Cerises',
        categorie: 'LEGUMES',
        quantite,
        prix_souhaite: prix,
        latitude: 14.78,
        longitude: -16.92,
        region: 'Thiès'
      })
    });
    const { signalement } = await resSig.json();

    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/assigner`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agent1.token}` }
    });
    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/collecter`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent1.token}` },
      body: JSON.stringify({ quantite_collectee: quantite })
    });
    const resPub = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/publier`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent1.token}` },
      body: JSON.stringify({ prix_unitaire: prix })
    });
    const { produit } = await resPub.json();
    return { signalement, produit };
  }

  it('POST /api/commandes enregistre coordonnées de livraison et mode de paiement (+ rejet mode invalide)', async () => {
    const { produit } = await seedProduit({ quantite: 20, prix: 500 });

    const badRes = await fetch(`${srv.baseUrl}/api/commandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${client1.token}` },
      body: JSON.stringify({
        items: [{ produit_id: produit.id, quantite: 2 }],
        mode_paiement: 'CRYPTO'
      })
    });
    assert.equal(badRes.status, 400);

    const okRes = await fetch(`${srv.baseUrl}/api/commandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${client1.token}` },
      body: JSON.stringify({
        items: [{ produit_id: produit.id, quantite: 4 }],
        destinataire_nom: 'Fatou Diop',
        telephone: '771234567',
        region: 'Dakar',
        adresse_livraison: 'Plateau, Rue 12',
        mode_paiement: 'WAVE'
      })
    });
    assert.equal(okRes.status, 201);
    const body = await okRes.json();
    assert.equal(body.commande.destinataire_nom, 'Fatou Diop');
    assert.equal(body.commande.telephone, '771234567');
    assert.equal(body.commande.region, 'Dakar');
    assert.equal(body.commande.adresse_livraison, 'Plateau, Rue 12');
    assert.equal(body.commande.mode_paiement, 'WAVE');
    assert.equal(body.commande.statut_paiement, 'EN_ATTENTE');
    assert.equal(body.commande.montant_total, 2000);
  });

  it('GET /api/commandes retourne les lignes agrégées (et identité client pour staff)', async () => {
    const { produit } = await seedProduit({ quantite: 20, prix: 750 });

    await fetch(`${srv.baseUrl}/api/commandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${client1.token}` },
      body: JSON.stringify({
        items: [{ produit_id: produit.id, quantite: 3 }]
      })
    });

    const clientRes = await fetch(`${srv.baseUrl}/api/commandes`, {
      headers: { Authorization: `Bearer ${client1.token}` }
    });
    assert.equal(clientRes.status, 200);
    const clientBody = await clientRes.json();
    assert.equal(clientBody.commandes.length, 1);
    assert.ok(Array.isArray(clientBody.commandes[0].lignes));
    assert.equal(clientBody.commandes[0].lignes.length, 1);
    assert.equal(clientBody.commandes[0].lignes[0].quantite, 3);
    assert.equal(clientBody.commandes[0].lignes[0].sous_total, 2250);

    const staffRes = await fetch(`${srv.baseUrl}/api/commandes`, {
      headers: { Authorization: `Bearer ${agent1.token}` }
    });
    assert.equal(staffRes.status, 200);
    const staffBody = await staffRes.json();
    assert.equal(staffBody.commandes.length, 1);
    assert.equal(staffBody.commandes[0].client_nom, 'Fatou Client');
    assert.equal(staffBody.commandes[0].client_email, 'client1.l5@ferme.sn');
    assert.equal(staffBody.commandes[0].lignes.length, 1);
  });

  it('Cycle de livraison strict CONFIRMEE -> EN_PREPARATION -> EXPEDIEE -> LIVREE -> RECEPTION_CONFIRMEE', async () => {
    const { produit } = await seedProduit({ quantite: 20, prix: 1000 });
    const createRes = await fetch(`${srv.baseUrl}/api/commandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${client1.token}` },
      body: JSON.stringify({
        items: [{ produit_id: produit.id, quantite: 5 }],
        mode_paiement: 'LIVRAISON'
      })
    });
    const { commande } = await createRes.json();
    assert.equal(commande.statut, 'CONFIRMEE');
    assert.equal(commande.statut_paiement, 'A_LA_LIVRAISON');

    // Saut interdit CONFIRMEE -> LIVREE (409)
    const skipRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/statut`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent1.token}` },
      body: JSON.stringify({ statut: 'LIVREE' })
    });
    assert.equal(skipRes.status, 409);

    // CLIENT interdit sur PATCH /:id/statut (403)
    const clientPatchRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/statut`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${client1.token}` },
      body: JSON.stringify({ statut: 'EN_PREPARATION' })
    });
    assert.equal(clientPatchRes.status, 403);

    // EN_PREPARATION
    const prepRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/statut`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent1.token}` },
      body: JSON.stringify({ statut: 'EN_PREPARATION' })
    });
    assert.equal(prepRes.status, 200);
    const prepBody = await prepRes.json();
    assert.equal(prepBody.commande.statut, 'EN_PREPARATION');
    assert.ok(prepBody.commande.prepared_at);

    // EXPEDIEE
    const shipRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/statut`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent1.token}` },
      body: JSON.stringify({ statut: 'EXPEDIEE' })
    });
    assert.equal(shipRes.status, 200);
    const shipBody = await shipRes.json();
    assert.equal(shipBody.commande.statut, 'EXPEDIEE');
    assert.equal(shipBody.commande.livreur_id, agent1.user.id);
    assert.ok(shipBody.commande.shipped_at);

    // Annulation bloquée après EXPEDIEE (409)
    const cancelBlockedRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/annuler`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${client1.token}` }
    });
    assert.equal(cancelBlockedRes.status, 409);

    // LIVREE -> statut_paiement devient PAYE
    const delivRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/statut`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent1.token}` },
      body: JSON.stringify({ statut: 'LIVREE' })
    });
    assert.equal(delivRes.status, 200);
    const delivBody = await delivRes.json();
    assert.equal(delivBody.commande.statut, 'LIVREE');
    assert.equal(delivBody.commande.statut_paiement, 'PAYE');
    assert.ok(delivBody.commande.delivered_at);

    // Un autre client ne peut pas confirmer réception (403)
    const otherClientRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/confirmer-reception`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${client2.token}` }
    });
    assert.equal(otherClientRes.status, 403);

    // Le propriétaire confirme la réception
    const recvRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/confirmer-reception`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${client1.token}` }
    });
    assert.equal(recvRes.status, 200);
    const recvBody = await recvRes.json();
    assert.equal(recvBody.commande.statut, 'RECEPTION_CONFIRMEE');
    assert.ok(recvBody.commande.received_at);

    // Caisse enrichie
    const caisseRes = await fetch(`${srv.baseUrl}/api/admin/caisse`, {
      headers: { Authorization: `Bearer ${admin.token}` }
    });
    assert.equal(caisseRes.status, 200);
    const { caisse } = await caisseRes.json();
    assert.equal(caisse.commandes_livrees, 1);
    assert.equal(caisse.commandes_en_livraison, 0);
    assert.equal(caisse.chiffre_affaires, 5000);
    assert.equal(caisse.chiffre_affaires_encaisse, 5000);
    assert.equal(caisse.commandes[0].lignes.length, 1);
    assert.equal(caisse.commandes[0].client_nom, 'Fatou Client');
  });

  it('ADMIN: garde-fou is_active et rétrogradation de rôle (soi-même / dernier ADMIN -> 409)', async () => {
    // Interdit de se désactiver soi-même
    const selfDeact = await fetch(`${srv.baseUrl}/api/admin/users/${admin.user.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ is_active: false })
    });
    assert.equal(selfDeact.status, 409);

    // Interdit de rétrograder son propre rôle
    const selfDemote = await fetch(`${srv.baseUrl}/api/admin/users/${admin.user.id}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ role: 'CLIENT' })
    });
    assert.equal(selfDemote.status, 409);

    // Désactivation d'un autre compte réussit -> JWT rejeté (401)
    const deactClient = await fetch(`${srv.baseUrl}/api/admin/users/${client1.user.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ is_active: false })
    });
    assert.equal(deactClient.status, 200);
    const deactBody = await deactClient.json();
    assert.equal(deactBody.user.is_active, false);

    const meRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${client1.token}` }
    });
    assert.equal(meRes.status, 401);

    // Réactivation
    const reactRes = await fetch(`${srv.baseUrl}/api/admin/users/${client1.user.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ is_active: true })
    });
    assert.equal(reactRes.status, 200);
  });

  it('ADMIN: PATCH /api/admin/produits/:id met à jour prix, seuil et est_en_vente avec validations', async () => {
    const { produit } = await seedProduit({ quantite: 15, prix: 500 });

    const badPrix = await fetch(`${srv.baseUrl}/api/admin/produits/${produit.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ prix_unitaire: 0 })
    });
    assert.equal(badPrix.status, 400);

    const okPatch = await fetch(`${srv.baseUrl}/api/admin/produits/${produit.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ prix_unitaire: 850, seuil_alerte: 20, est_en_vente: false })
    });
    assert.equal(okPatch.status, 200);
    const patchBody = await okPatch.json();
    assert.equal(patchBody.produit.prix_unitaire, 850);
    assert.equal(patchBody.produit.seuil_alerte, 20);
    assert.equal(patchBody.produit.est_en_vente, false);
    assert.equal(patchBody.produit.alerte_seuil_bas, true);
  });

  it('Isolation AGENT_TERRAIN: un second agent reçoit 403 pour collecter/rejeter/publier un lot assigné à agent1', async () => {
    const resSig = await fetch(`${srv.baseUrl}/api/signalements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agriculteur.token}` },
      body: JSON.stringify({
        titre: 'Mangues Kent',
        categorie: 'FRUITS',
        quantite: 40,
        prix_souhaite: 600,
        latitude: 14.78,
        longitude: -16.92,
        region: 'Thiès'
      })
    });
    const { signalement } = await resSig.json();

    // agent1 s'assigne le lot
    const assignRes = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/assigner`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agent1.token}` }
    });
    assert.equal(assignRes.status, 200);

    // agent2 bloqué sur collecter (403)
    const col2 = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/collecter`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent2.token}` },
      body: JSON.stringify({ quantite_collectee: 40 })
    });
    assert.equal(col2.status, 403);

    // agent2 bloqué sur rejeter (403)
    const rej2 = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/rejeter`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent2.token}` },
      body: JSON.stringify({ motif_rejet: 'Non autorisé' })
    });
    assert.equal(rej2.status, 403);

    // agent1 collecte avec succès
    const col1 = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/collecter`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent1.token}` },
      body: JSON.stringify({ quantite_collectee: 40 })
    });
    assert.equal(col1.status, 200);

    // agent2 bloqué sur publier (403)
    const pub2 = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/publier`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent2.token}` },
      body: JSON.stringify({ prix_unitaire: 650 })
    });
    assert.equal(pub2.status, 403);

    // agent1 peut publier le lot qui lui est assigné (200)
    const pub1 = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/publier`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent1.token}` },
      body: JSON.stringify({ prix_unitaire: 650 })
    });
    assert.equal(pub1.status, 200);
  });
});
