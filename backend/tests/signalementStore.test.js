import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSignalementStore } from '../src/store/signalementStore.js';
import { createImageMetaStore } from '../src/store/imageMetaStore.js';

function createMockPool(queryHandler) {
  const calls = [];
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      return queryHandler(sql, params);
    },
    release() {}
  };
  return {
    calls,
    async connect() {
      return client;
    },
    async query(sql, params = []) {
      calls.push({ sql, params });
      return queryHandler(sql, params);
    }
  };
}

describe('PostgreSQL Stores - signalement_images & imageMetaStore', () => {
  it('signalementStore.create insère dans signalement_images en transaction et findById/list retournent image_keys', async () => {
    const sigId = '11111111-1111-4111-8111-111111111111';
    const key = '22222222-2222-4222-8222-222222222222.jpg';

    const pool = createMockPool((sql) => {
      if (sql.includes('INSERT INTO signalements')) {
        return { rows: [{ id: sigId, client_id: 'user-1', titre: 'Mangues', statut: 'SIGNALE' }] };
      }
      if (sql.includes('INSERT INTO signalement_images')) {
        return { rows: [{ object_key: key }] };
      }
      if (sql.includes('FROM signalements s')) {
        return { rows: [{ id: sigId, client_id: 'user-1', titre: 'Mangues', statut: 'SIGNALE', image_keys: [key] }] };
      }
      return { rows: [] };
    });

    const store = createSignalementStore(pool);
    const created = await store.create({
      clientId: 'user-1',
      titre: 'Mangues',
      categorie: 'FRUITS',
      quantiteEstimee: 100,
      prixSouhaite: 500,
      region: 'Thiès',
      latitude: 14.78,
      longitude: -16.92,
      images: [{ bucket: 'signalements', objectKey: key, mimeType: 'image/jpeg', sizeBytes: 2048 }]
    });

    assert.deepEqual(created.image_keys, [key]);
    assert.ok(pool.calls.some((c) => c.sql === 'BEGIN'));
    assert.ok(pool.calls.some((c) => c.sql.includes('INSERT INTO signalement_images')));
    assert.ok(pool.calls.some((c) => c.sql === 'COMMIT'));

    const found = await store.findById(sigId);
    assert.deepEqual(found.image_keys, [key]);

    const all = await store.listAll();
    assert.deepEqual(all[0].image_keys, [key]);

    const byClient = await store.listByClientId('user-1');
    assert.deepEqual(byClient[0].image_keys, [key]);
  });

  it('imageMetaStore.findOwner interroge signalement_images JOIN signalements en PostgreSQL', async () => {
    const key = '22222222-2222-4222-8222-222222222222.jpg';
    const pool = createMockPool((sql) => {
      if (sql.includes('FROM signalement_images si') && sql.includes('JOIN signalements s')) {
        return { rows: [{ client_id: 'owner-uuid' }] };
      }
      return { rows: [] };
    });

    const metaStore = createImageMetaStore(pool);
    const owner = await metaStore.findOwner('signalements', key);
    assert.equal(owner.ownerId, 'owner-uuid');
    assert.equal(owner.isPublic, false);
    assert.ok(pool.calls.some((c) => c.sql.includes('JOIN signalements')));
  });
});
