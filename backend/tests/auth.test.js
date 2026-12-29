import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer } from './helpers/testApp.js';

describe('Lot 1 - Authentification scrypt + JWT (TC-03 à TC-09)', () => {
  it('TC-03: POST /api/auth/register crée un AGRICULTEUR, hache en scrypt, audite USER_REGISTERED et masque password_hash', async () => {
    const { baseUrl, stores, close } = await createTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'aminata@ferme.sn',
          password: 'Soleil@2026!',
          nom: 'Aminata Diop',
          role: 'AGRICULTEUR'
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.ok(body.user.id);
      assert.equal(body.user.email, 'aminata@ferme.sn');
      assert.equal(body.user.role, 'AGRICULTEUR');
      assert.equal(body.user.password, undefined);
      assert.equal(body.user.password_hash, undefined);
      assert.ok(body.token);

      const dbUser = await stores.userStore.findByEmail('aminata@ferme.sn');
      assert.ok(dbUser);
      assert.match(dbUser.password_hash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);

      const audits = await stores.auditStore.list();
      assert.ok(audits.some((a) => a.action === 'USER_REGISTERED' && a.resultat === 'SUCCES'));
    } finally {
      await close();
    }
  });

  it('TC-04: POST /api/auth/register rejette un email en doublon avec 409', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'aminata@ferme.sn',
          password: 'Soleil@2026!',
          nom: 'Aminata Diop'
        })
      });

      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'aminata@ferme.sn',
          password: 'AutrePassword1!',
          nom: 'Aminata Bis'
        })
      });
      assert.equal(res.status, 409);
    } finally {
      await close();
    }
  });

  it('TC-05: POST /api/auth/register rejette role=ADMIN avec 403', async () => {
    const { baseUrl, stores, close } = await createTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'hacker@ferme.sn',
          password: 'Soleil@2026!',
          nom: 'Hacker',
          role: 'ADMIN'
        })
      });
      assert.equal(res.status, 403);
      const dbUser = await stores.userStore.findByEmail('hacker@ferme.sn');
      assert.equal(dbUser, null);
    } finally {
      await close();
    }
  });

  it('TC-06: POST /api/auth/register rejette email invalide ou mot de passe < 8 car avec 400', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'invalide',
          password: '123',
          nom: 'Test'
        })
      });
      assert.equal(res.status, 400);
    } finally {
      await close();
    }
  });

  it('TC-07: POST /api/auth/login réussit avec timingSafeEqual, JWT valide, zéro password_hash et audit AUTH_LOGIN_SUCCESS', async () => {
    const { baseUrl, stores, close } = await createTestServer();
    try {
      await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'aminata@ferme.sn',
          password: 'Soleil@2026!',
          nom: 'Aminata Diop'
        })
      });

      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'aminata@ferme.sn',
          password: 'Soleil@2026!'
        })
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.token);
      assert.equal(body.user.email, 'aminata@ferme.sn');
      assert.equal(body.user.password, undefined);
      assert.equal(body.user.password_hash, undefined);

      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${body.token}` }
      });
      assert.equal(meRes.status, 200);
      const meBody = await meRes.json();
      assert.equal(meBody.user.email, 'aminata@ferme.sn');
      assert.equal(meBody.user.password_hash, undefined);

      const audits = await stores.auditStore.list();
      assert.ok(audits.some((a) => a.action === 'AUTH_LOGIN_SUCCESS' && a.resultat === 'SUCCES'));
    } finally {
      await close();
    }
  });

  it('TC-08: POST /api/auth/login échoue avec 401 sur mauvais mot de passe et enregistre AUTH_LOGIN_FAILED sans exposer le mot de passe', async () => {
    const { baseUrl, stores, close } = await createTestServer();
    try {
      await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'aminata@ferme.sn',
          password: 'Soleil@2026!',
          nom: 'Aminata Diop'
        })
      });

      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'aminata@ferme.sn',
          password: 'MauvaisPassword'
        })
      });
      assert.equal(res.status, 401);

      const audits = await stores.auditStore.list();
      const failedAudit = audits.find((a) => a.action === 'AUTH_LOGIN_FAILED' && a.resultat === 'ECHEC');
      assert.ok(failedAudit);
      assert.ok(!JSON.stringify(failedAudit).includes('MauvaisPassword'));
    } finally {
      await close();
    }
  });

  it('TC-09: GET /api/auth/me sans jeton ou avec jeton falsifié retourne 401', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const resNoToken = await fetch(`${baseUrl}/api/auth/me`);
      assert.equal(resNoToken.status, 401);

      const resBadToken = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: 'Bearer invalid.jwt.token' }
      });
      assert.equal(resBadToken.status, 401);
    } finally {
      await close();
    }
  });

  it('POST /api/auth/register avec role=CLIENT réussit (201) et retourne role=CLIENT', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'awa.client@projetagricole.sn',
          password: 'ClientPassword@2026!',
          nom: 'Awa Client',
          role: 'CLIENT'
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.equal(body.user.role, 'CLIENT');
      assert.equal(body.user.email, 'awa.client@projetagricole.sn');
      assert.equal(body.user.password_hash, undefined);
      assert.ok(body.token);
    } finally {
      await close();
    }
  });
});
