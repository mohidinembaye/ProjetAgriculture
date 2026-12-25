import { Router } from 'express';
import { uploadSingleImage } from '../middleware/uploadMiddleware.js';

export function createImageRouter({ imageService, authMiddleware }) {
  const router = Router();

  // 401 évalué impérativement avant le parsing/validation fichier (400)
  router.post('/upload', authMiddleware.requireAuth, uploadSingleImage, async (req, res, next) => {
    try {
      const bucket = typeof req.body?.bucket === 'string' && req.body.bucket.trim()
        ? req.body.bucket.trim()
        : 'signalements';
      const result = await imageService.uploadImage({
        file: req.file,
        bucket,
        user: req.user
      });
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:bucket/:key', authMiddleware.optionalAuth, async (req, res, next) => {
    try {
      const { buffer, contentType } = await imageService.getImage({
        bucket: req.params.bucket,
        objectKey: req.params.key,
        user: req.user
      });
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      return res.status(200).send(buffer);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
