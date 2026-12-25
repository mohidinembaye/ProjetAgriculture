import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, registerAndLogin, TEST_CONFIG } from './helpers/testApp.js';
import { hashPassword, signJwt } from '../src/services/authService.js';

describe('Lot 2 - Administration & Journal d\'Audit Immuable (TC-34 à TC-36)', () => {
  let srv;
  let adminToken;
  let agent;
  let agriculteur;

  beforeEach(async () => {
    srv = await createTestServer();
    agriculteur = await registerAndLogin(srv.baseUrl, {
      email: 'agri@ferme.sn',
      nom: 'Aminata',
      role: 'AGRICULTEUR'
    });
    const passwordHash = await hashPassword('Admin@2026!');
    const agentUser = await srv.stores.userStore.create({
      email: 'agent@ferme.sn',
      passwordHash,
      nom: 'Moussa',
      role: 'AGENT_TERRAIN'
    });
    agent = {
      user: agentUser,
      token: signJwt({ sub: agentUser.id, role: agentUser.role }, TEST_CONFIG.jwtSecret)
    };
    const adminUser = await srv.stores.userStore.create({
      email: 'admin@projetagricole.sn',
      passwordHash,
      nom: 'Admin',
      role: 'ADMIN'
    });
    adminToken = signJwt({ sub: adminUser.id, role: adminUser.role }, TEST_CONFIG.jwtSecret);
  });

  afterEach(async () => {
    await srv.close();
  });

  it('TC-34: GET /api/admin/audit retourne le journal d\'audit pour ADMIN', async () => {
    const res = await fetch(`${srv.baseUrl}/api/admin/audit`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.audits));
    assert.ok(body.audits.length >= 1);
  });

  it('TC-35: Accès /api/admin/* par non-ADMIN retourne 403 et sans JWT retourne 401', async () => {
    const res401 = await fetch(`${srv.baseUrl}/api/admin/audit`);
    assert.equal(res401.status, 401);

    const resAgent = await fetch(`${srv.baseUrl}/api/admin/audit`, {
      headers: { Authorization: `Bearer ${agent.token}` }
    });
    assert.equal(resAgent.status, 403);

    const resAgri = await fetch(`${srv.baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${agriculteur.token}` }
    });
    assert.equal(resAgri.status, 403);
  });

  it('TC-36: DELETE / PUT /api/admin/audit/:id retourne 405 Method Not Allowed', async () => {
    const delRes = await fetch(`${srv.baseUrl}/api/admin/audit/1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(delRes.status, 405);

    const putRes = await fetch(`${srv.baseUrl}/api/admin/audit/1`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(putRes.status, 405);
  });

  it('ADMIN: GET /api/admin/users (zéro password_hash) et PATCH /api/admin/users/:id/role', async () => {
    const usersRes = await fetch(`${srv.baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(usersRes.status, 200);
    const usersBody = await usersRes.json();
    assert.ok(usersBody.users.length >= 3);
    for (const u of usersBody.users) {
      assert.equal(u.password_hash, undefined);
      assert.equal(u.password, undefined);
    }

    const patchRes = await fetch(`${srv.baseUrl}/api/admin/users/${agriculteur.user.id}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ role: 'AGENT_TERRAIN' })
    });
    assert.equal(patchRes.status, 200);
    const patchBody = await patchRes.json();
    assert.equal(patchBody.user.role, 'AGENT_TERRAIN');
    assert.equal(patchBody.user.password_hash, undefined);
  });

  it('ADMIN: GET /api/admin/seuils et PUT /api/admin/seuils/:cle', async () => {
    const getRes = await fetch(`${srv.baseUrl}/api/admin/seuils`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.ok(getBody.seuils.some((s) => s.cle === 'stock_bas_defaut'));

    const putRes = await fetch(`${srv.baseUrl}/api/admin/seuils/stock_bas_defaut`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ valeur_num: 15 })
    });
    assert.equal(putRes.status, 200);
    const putBody = await putRes.json();
    assert.equal(putBody.seuil.valeur_num, 15);
  });
});
