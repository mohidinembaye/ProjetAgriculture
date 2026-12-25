import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, registerAndLogin, TEST_CONFIG } from './helpers/testApp.js';
import { hashPassword, signJwt } from '../src/services/authService.js';

describe('Lot 2 - Workflow Agent Terrain (TC-21 à TC-27)', () => {
  let srv;
  let agriculteur;
  let agent;
  let admin;

  beforeEach(async () => {
    srv = await createTestServer();
    agriculteur = await registerAndLogin(srv.baseUrl, {
      email: 'agri@ferme.sn',
      nom: 'Aminata Diop',
      role: 'AGRICULTEUR'
    });
    const agentHash = await hashPassword('Agent@2026!');
    const agentUser = await srv.stores.userStore.create({
      email: 'agent@terroir.sn',
      passwordHash: agentHash,
      nom: 'Moussa Agent',
      role: 'AGENT_TERRAIN'
    });
    agent = {
      user: agentUser,
      token: signJwt({ sub: agentUser.id, role: agentUser.role }, TEST_CONFIG.jwtSecret)
    };
    const adminUser = await srv.stores.userStore.create({
      email: 'admin@terroir.sn',
      passwordHash: agentHash,
      nom: 'Admin',
      role: 'ADMIN'
    });
    admin = adminUser;
  });

  afterEach(async () => {
    await srv.close();
  });

  async function createTestSignalement(token, overrides = {}) {
    const res = await fetch(`${srv.baseUrl}/api/signalements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        titre: 'Mangues Kent',
        categorie: 'FRUITS',
        quantite: 100,
        prix_souhaite: 600,
        latitude: 14.7886,
        longitude: -16.926,
        region: 'Thiès',
        ...overrides
      })
    });
    return res.json();
  }

  it('TC-21, TC-22, TC-27: Cycle complet SIGNALE -> ASSIGNE -> COLLECTE_STOCKEE (+ENTREE ACID) -> EN_VENTE (+3 audits)', async () => {
    const { signalement } = await createTestSignalement(agriculteur.token);
    assert.equal(signalement.statut, 'SIGNALE');

    // TC-21: Assigner
    const resAssign = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/assigner`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agent.token}` }
    });
    assert.equal(resAssign.status, 200);
    const bodyAssign = await resAssign.json();
    assert.equal(bodyAssign.signalement.statut, 'ASSIGNE');
    assert.equal(bodyAssign.signalement.agent_id, agent.user.id);

    // TC-22: Collecter
    const resCollect = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/collecter`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agent.token}`
      },
      body: JSON.stringify({ quantite_collectee: 80 })
    });
    assert.equal(resCollect.status, 200);
    const bodyCollect = await resCollect.json();
    assert.equal(bodyCollect.signalement.statut, 'COLLECTE_STOCKEE');
    assert.equal(bodyCollect.signalement.quantite_collectee, 80);
    assert.equal(bodyCollect.produit.stock_disponible, 80);
    assert.equal(bodyCollect.produit.est_en_vente, false);
    assert.equal(bodyCollect.mouvement.type_mouvement, 'ENTREE');
    assert.equal(bodyCollect.mouvement.quantite_delta, 80);

    // TC-27: Publier
    const resPublish = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/publier`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agent.token}`
      },
      body: JSON.stringify({ prix_unitaire: 750 })
    });
    assert.equal(resPublish.status, 200);
    const bodyPublish = await resPublish.json();
    assert.equal(bodyPublish.signalement.statut, 'EN_VENTE');
    assert.equal(bodyPublish.produit.prix_unitaire, 750);
    assert.equal(bodyPublish.produit.est_en_vente, true);

    // Vérifier les 3 entrées d'audit de transition
    const audits = await srv.stores.auditStore.list();
    const actions = audits.map((a) => a.action);
    assert.ok(actions.includes('SIGNALEMENT_ASSIGNE'));
    assert.ok(actions.includes('SIGNALEMENT_COLLECTE'));
    assert.ok(actions.includes('SIGNALEMENT_PUBLIE'));
  });

  it('TC-23: Rejet d\'un signalement assigné avec motif obligatoire', async () => {
    const { signalement } = await createTestSignalement(agriculteur.token);
    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/assigner`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agent.token}` }
    });

    const resReject = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/rejeter`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agent.token}`
      },
      body: JSON.stringify({ motif_rejet: 'Marchandise avariée' })
    });
    assert.equal(resReject.status, 200);
    const body = await resReject.json();
    assert.equal(body.signalement.statut, 'REJETE');
    assert.equal(body.signalement.motif_rejet, 'Marchandise avariée');

    const mvts = await srv.stores.stockStore.listMouvements();
    assert.equal(mvts.length, 0);
  });

  it('TC-24: Rejet sans motif retourne 400', async () => {
    const { signalement } = await createTestSignalement(agriculteur.token);
    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/assigner`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agent.token}` }
    });

    const res = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/rejeter`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agent.token}`
      },
      body: JSON.stringify({ motif_rejet: '   ' })
    });
    assert.equal(res.status, 400);
  });

  it('TC-25: Un AGRICULTEUR qui tente d\'assigner un signalement EN_VENTE reçoit 403 avant 409', async () => {
    const { signalement } = await createTestSignalement(agriculteur.token);
    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/assigner`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agent.token}` }
    });
    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/collecter`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
      body: JSON.stringify({ quantite_collectee: 50 })
    });
    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/publier`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
      body: JSON.stringify({ prix_unitaire: 500 })
    });

    const res = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/assigner`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agriculteur.token}` }
    });
    assert.equal(res.status, 403);
  });

  it('TC-26: Transition invalide SIGNALE -> EN_VENTE sans collecte retourne 409', async () => {
    const { signalement } = await createTestSignalement(agriculteur.token);
    const res = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/publier`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agent.token}`
      },
      body: JSON.stringify({ prix_unitaire: 500 })
    });
    assert.equal(res.status, 409);

    const check = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}`, {
      headers: { Authorization: `Bearer ${agent.token}` }
    });
    const body = await check.json();
    assert.equal(body.signalement.statut, 'SIGNALE');
  });

  it('Négatif: Publication avec prix_unitaire <= 0 retourne 400 et appel sans JWT retourne 401', async () => {
    const { signalement } = await createTestSignalement(agriculteur.token);
    const res401 = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/assigner`, {
      method: 'PATCH'
    });
    assert.equal(res401.status, 401);

    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/assigner`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${agent.token}` }
    });
    await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/collecter`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agent.token}` },
      body: JSON.stringify({ quantite_collectee: 20 })
    });

    const res400 = await fetch(`${srv.baseUrl}/api/signalements/${signalement.id}/publier`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agent.token}`
      },
      body: JSON.stringify({ prix_unitaire: 0 })
    });
    assert.equal(res400.status, 400);
  });
});
