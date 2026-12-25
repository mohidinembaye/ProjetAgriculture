import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config/env.js';
import { createTestServer } from './helpers/testApp.js';

describe('Lot 1 - Santé & Configuration (TC-01, TC-02)', () => {
  it('TC-01: GET /api/health retourne 200 avec db=up, minio=up et aucun secret exposé', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.status, 'ok');
      assert.equal(body.db, 'up');
      assert.equal(body.minio, 'up');

      const raw = JSON.stringify(body);
      assert.ok(!raw.includes('JWT_SECRET'));
      assert.ok(!raw.includes('test-jwt-secret-must-be-long-enough'));
      assert.ok(!raw.includes('password'));
    } finally {
      await close();
    }
  });

  it('TC-01b: GET /api/health retourne 503 si DB ou MinIO indisponible', async () => {
    const { baseUrl, close } = await createTestServer({
      dbHealthCheck: async () => false
    });
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.equal(res.status, 503);
      const body = await res.json();
      assert.equal(body.status, 'degraded');
      assert.equal(body.db, 'down');
    } finally {
      await close();
    }
  });

  it('TC-02: loadConfig lève une erreur fatale si JWT_SECRET est absent', () => {
    assert.throws(
      () => loadConfig({ NODE_ENV: 'production' }),
      /JWT_SECRET/
    );
    assert.throws(
      () => loadConfig({ JWT_SECRET: '   ' }),
      /JWT_SECRET/
    );
  });
});
