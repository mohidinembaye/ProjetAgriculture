import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 Mo

const ALLOWED_MIMES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

const ALLOWED_BUCKETS = new Set(['produits', 'signalements', 'diagnostics']);

export function detectMagicMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function createImageService({ minioAdapter, imageMetaStore }) {
  return {
    async uploadImage({ file, bucket = 'signalements', user }) {
      if (!user) {
        throw new AppError(401, 'Authentification requise', 'UNAUTHORIZED');
      }
      if (!file || !Buffer.isBuffer(file.buffer)) {
        throw new AppError(400, 'Fichier image requis', 'VALIDATION_ERROR');
      }
      if (!ALLOWED_BUCKETS.has(bucket)) {
        throw new AppError(400, 'Bucket cible invalide', 'VALIDATION_ERROR');
      }
      if (file.size <= 0 || file.size > MAX_IMAGE_BYTES || file.buffer.length > MAX_IMAGE_BYTES) {
        throw new AppError(400, 'La taille du fichier doit être comprise entre 1 octet et 5 Mo', 'FILE_TOO_LARGE');
      }

      const ext = ALLOWED_MIMES[file.mimetype];
      if (!ext) {
        throw new AppError(400, 'Type MIME non autorisé (JPEG, PNG, WEBP uniquement)', 'INVALID_MIME_TYPE');
      }

      const detectedMime = detectMagicMime(file.buffer);
      if (detectedMime !== file.mimetype) {
        throw new AppError(400, 'Signature binaire (magic bytes) invalide pour le type déclaré', 'INVALID_MAGIC_BYTES');
      }

      const objectKey = `${crypto.randomUUID()}.${ext}`;
      await minioAdapter.putObject(bucket, objectKey, file.buffer, file.mimetype);
      await imageMetaStore.register({
        bucket,
        objectKey,
        ownerId: user.id,
        mimeType: file.mimetype,
        sizeBytes: file.buffer.length,
        isPublic: false
      });

      return {
        bucket,
        objectKey,
        mimeType: file.mimetype,
        sizeBytes: file.buffer.length,
        url: `/api/images/${bucket}/${objectKey}`
      };
    },

    async getImage({ bucket, objectKey, user }) {
      if (bucket === 'diagnostics' && !user) {
        throw new AppError(401, 'Authentification requise', 'UNAUTHORIZED');
      }
      if (!ALLOWED_BUCKETS.has(bucket) || !/^([0-9a-f-]{36}|seed-[a-z0-9-]+)\.(jpg|png|webp)$/.test(objectKey)) {
        throw new AppError(400, 'Référence image invalide', 'VALIDATION_ERROR');
      }

      const meta = await imageMetaStore.findByKey(bucket, objectKey);

      async function readObject(targetBucket) {
        try {
          return await minioAdapter.getObject(targetBucket, objectKey);
        } catch (err) {
          if (err.code === 'NoSuchKey') {
            throw new AppError(404, 'Image introuvable', 'NOT_FOUND');
          }
          throw err;
        }
      }

      if (meta?.isPublic) {
        return readObject(meta.actualBucket || bucket);
      }

      if (!user) {
        throw new AppError(401, 'Authentification requise', 'UNAUTHORIZED');
      }

      if (!meta) {
        throw new AppError(404, 'Image introuvable', 'NOT_FOUND');
      }

      const isAdmin = user.role === 'ADMIN';
      const isOwner = meta.ownerId === user.id;
      const isAgentAllowed = bucket !== 'diagnostics' && user.role === 'AGENT_TERRAIN';

      if (!isAdmin && !isOwner && !isAgentAllowed) {
        throw new AppError(403, 'Accès interdit à cette image privée', 'FORBIDDEN');
      }

      return readObject(meta.actualBucket || bucket);
    }
  };
}
