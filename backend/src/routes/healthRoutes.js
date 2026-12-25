import { Router } from 'express';

export function createHealthRouter({ dbHealthCheck, minioAdapter }) {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const [dbUp, minioUp] = await Promise.all([
        dbHealthCheck().catch(() => false),
        minioAdapter.checkHealth().catch(() => false)
      ]);
      const allUp = Boolean(dbUp && minioUp);
      return res.status(allUp ? 200 : 503).json({
        status: allUp ? 'ok' : 'degraded',
        db: dbUp ? 'up' : 'down',
        minio: minioUp ? 'up' : 'down'
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
