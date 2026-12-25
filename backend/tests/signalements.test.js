import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, registerAndLogin } from './helpers/testApp.js';

describe('Lot 1 - Signalements ABAC (TC-15 à TC-20)', () => {
  it('TC-15: POST /api/signalements crée un signalement avec statut forcé à SIGNALE et GPS valide', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const agriA = await registerAndLogin(baseUrl, { email: 'sigA@ferme.sn', nom: 'Agri A' });
      const res = await fetch(`${baseUrl}/api/signalements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agriA.token}`
        },
        body: JSON.stringify({
          titre: 'Mangues Kent',
          categorie: 'FRUITS',
          quantite: 150,
          prix_souhaite: 600,
          latitude: 14.7886,
          longitude: -16.9260,
          region: 'Thiès',
          image_keys: ['11111111-1111-4111-8111-111111111111.jpg']
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.equal(body.signalement.statut, 'SIGNALE');
      assert.equal(body.signalement.client_id, agriA.user.id);
      assert.equal(body.signalement.quantite_estimee, 150);
    } finally {
      await close();
    }
  });

  it('TC-16: POST /api/signalements rejette tentative de forcer statut=EN_VENTE avec 400', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const agriA = await registerAndLogin(baseUrl, { email: 'sigA2@ferme.sn', nom: 'Agri A' });
      const res = await fetch(`${baseUrl}/api/signalements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agriA.token}`
        },
        body: JSON.stringify({
          titre: 'Mangues Kent',
          categorie: 'FRUITS',
          quantite: 150,
          prix_souhaite: 600,
          latitude: 14.7886,
          longitude: -16.9260,
          region: 'Thiès',
          statut: 'EN_VENTE'
        })
      });
      assert.equal(res.status, 400);
    } finally {
      await close();
    }
  });

  it('TC-17: POST /api/signalements rejette quantité <= 0 ou GPS hors bornes avec 400', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const agriA = await registerAndLogin(baseUrl, { email: 'sigA3@ferme.sn', nom: 'Agri A' });
      const res = await fetch(`${baseUrl}/api/signalements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agriA.token}`
        },
        body: JSON.stringify({
          titre: 'Tomates',
          categorie: 'LEGUMES',
          quantite: 0,
          prix_souhaite: 500,
          latitude: 95.0,
          longitude: -16.9260,
          region: 'Thiès'
        })
      });
      assert.equal(res.status, 400);
    } finally {
      await close();
    }
  });

  it('TC-18, TC-19, TC-20: GET /api/signalements/:id applique ABAC (200 proprio, 403 autre, 401 non auth)', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const agriA = await registerAndLogin(baseUrl, { email: 'sigA4@ferme.sn', nom: 'Agri A' });
      const agriB = await registerAndLogin(baseUrl, { email: 'sigB4@ferme.sn', nom: 'Agri B' });

      const createRes = await fetch(`${baseUrl}/api/signalements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${agriA.token}`
        },
        body: JSON.stringify({
          titre: 'Oignons',
          categorie: 'LEGUMES',
          quantite: 200,
          prix_souhaite: 450,
          latitude: 14.7886,
          longitude: -16.9260,
          region: 'Louga'
        })
      });
      assert.equal(createRes.status, 201);
      const { signalement } = await createRes.json();

      // TC-20: Sans JWT -> 401 avant 403
      const unauthRes = await fetch(`${baseUrl}/api/signalements/${signalement.id}`);
      assert.equal(unauthRes.status, 401);

      // TC-19: Autre agriculteur -> 403
      const otherRes = await fetch(`${baseUrl}/api/signalements/${signalement.id}`, {
        headers: { Authorization: `Bearer ${agriB.token}` }
      });
      assert.equal(otherRes.status, 403);

      // TC-18: Propriétaire -> 200
      const ownerRes = await fetch(`${baseUrl}/api/signalements/${signalement.id}`, {
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      assert.equal(ownerRes.status, 200);
      const ownerBody = await ownerRes.json();
      assert.equal(ownerBody.signalement.id, signalement.id);

      // Liste filtrée ABAC pour agriB ne contient pas le signalement de agriA
      const listBRes = await fetch(`${baseUrl}/api/signalements`, {
        headers: { Authorization: `Bearer ${agriB.token}` }
      });
      assert.equal(listBRes.status, 200);
      const listBBody = await listBRes.json();
      assert.equal(listBBody.signalements.length, 0);
    } finally {
      await close();
    }
  });

  it('TC-20b: GET /api/signalements/:id rejette un id non-UUID avec 400 (jamais 500)', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const agriA = await registerAndLogin(baseUrl, { email: 'sigUuid@ferme.sn', nom: 'Agri UUID' });
      const res = await fetch(`${baseUrl}/api/signalements/invalid-id`, {
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      assert.equal(res.status, 400);
    } finally {
      await close();
    }
  });
});
