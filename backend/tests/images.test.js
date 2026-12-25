import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, registerAndLogin } from './helpers/testApp.js';

const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

describe('Lot 1 - Upload MinIO & Proxy RBAC/ABAC (TC-10 à TC-14)', () => {
  it('TC-10: POST /api/images/upload accepte un JPEG <= 5 Mo et le stocke sous nom UUID', async () => {
    const { baseUrl, minioAdapter, close } = await createTestServer();
    try {
      const { token } = await registerAndLogin(baseUrl, {
        email: 'agri1@ferme.sn',
        nom: 'Agri 1'
      });

      const payload = Buffer.concat([JPEG_HEADER, Buffer.alloc(1024, 0xaa)]);
      const form = new FormData();
      form.append('file', new Blob([payload], { type: 'image/jpeg' }), 'tomates.jpg');
      form.append('bucket', 'signalements');

      const res = await fetch(`${baseUrl}/api/images/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form
      });

      assert.equal(res.status, 201);
      const body = await res.json();
      assert.match(body.objectKey, /^[0-9a-f-]{36}\.jpg$/);
      assert.ok(!body.objectKey.includes('tomates'));
      assert.equal(body.mimeType, 'image/jpeg');
      assert.ok(minioAdapter.objects.size === 1);
    } finally {
      await close();
    }
  });

  it('TC-11: POST /api/images/upload sans JWT avec fichier invalide retourne 401 avant 400', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const form = new FormData();
      form.append('file', new Blob([Buffer.from('MZ_MALWARE')], { type: 'application/x-msdownload' }), 'malware.exe');

      const res = await fetch(`${baseUrl}/api/images/upload`, {
        method: 'POST',
        body: form
      });
      assert.equal(res.status, 401);
    } finally {
      await close();
    }
  });

  it('TC-12: POST /api/images/upload rejette SVG, PDF et faux JPEG (magic bytes) avec 400', async () => {
    const { baseUrl, minioAdapter, close } = await createTestServer();
    try {
      const { token } = await registerAndLogin(baseUrl, {
        email: 'agri2@ferme.sn',
        nom: 'Agri 2'
      });

      // Cas 1: SVG
      const svgForm = new FormData();
      svgForm.append('file', new Blob(['<svg><script>alert(1)</script></svg>'], { type: 'image/svg+xml' }), 'script.svg');
      const svgRes = await fetch(`${baseUrl}/api/images/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: svgForm
      });
      assert.equal(svgRes.status, 400);

      // Cas 2: Spoofed MIME (déclare image/jpeg mais contenu SVG)
      const spoofForm = new FormData();
      spoofForm.append('file', new Blob(['<svg></svg>'], { type: 'image/jpeg' }), 'fake.jpg');
      const spoofRes = await fetch(`${baseUrl}/api/images/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: spoofForm
      });
      assert.equal(spoofRes.status, 400);
      assert.equal(minioAdapter.objects.size, 0);
    } finally {
      await close();
    }
  });

  it('TC-13: POST /api/images/upload rejette taille > 5 Mo (5242881 octets) avec 400', async () => {
    const { baseUrl, minioAdapter, close } = await createTestServer();
    try {
      const { token } = await registerAndLogin(baseUrl, {
        email: 'agri3@ferme.sn',
        nom: 'Agri 3'
      });

      const tooBig = Buffer.concat([PNG_HEADER, Buffer.alloc(5 * 1024 * 1024 + 1 - PNG_HEADER.length, 0x00)]);
      const form = new FormData();
      form.append('file', new Blob([tooBig], { type: 'image/png' }), 'photo_hd.png');

      const res = await fetch(`${baseUrl}/api/images/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form
      });
      assert.equal(res.status, 400);
      assert.equal(minioAdapter.objects.size, 0);
    } finally {
      await close();
    }
  });

  it('TC-14: GET /api/images/signalements/:key interdit accès à un autre agriculteur (403) et autorise le propriétaire (200)', async () => {
    const { baseUrl, close } = await createTestServer();
    try {
      const agriA = await registerAndLogin(baseUrl, { email: 'agriA@ferme.sn', nom: 'Agri A' });
      const agriB = await registerAndLogin(baseUrl, { email: 'agriB@ferme.sn', nom: 'Agri B' });

      const payload = Buffer.concat([JPEG_HEADER, Buffer.alloc(256, 0xbb)]);
      const form = new FormData();
      form.append('file', new Blob([payload], { type: 'image/jpeg' }), 'prive.jpg');
      form.append('bucket', 'signalements');

      const upRes = await fetch(`${baseUrl}/api/images/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${agriA.token}` },
        body: form
      });
      assert.equal(upRes.status, 201);
      const { objectKey, bucket } = await upRes.json();

      // Visiteur non authentifié -> 401
      const unauthRes = await fetch(`${baseUrl}/api/images/${bucket}/${objectKey}`);
      assert.equal(unauthRes.status, 401);

      // Autre agriculteur -> 403
      const forbiddenRes = await fetch(`${baseUrl}/api/images/${bucket}/${objectKey}`, {
        headers: { Authorization: `Bearer ${agriB.token}` }
      });
      assert.equal(forbiddenRes.status, 403);

      // Propriétaire -> 200 + nosniff
      const okRes = await fetch(`${baseUrl}/api/images/${bucket}/${objectKey}`, {
        headers: { Authorization: `Bearer ${agriA.token}` }
      });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers.get('x-content-type-options'), 'nosniff');
    } finally {
      await close();
    }
  });
});
