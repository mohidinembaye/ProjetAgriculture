import { Router } from 'express';

export function createMeteoRouter({ meteoService }) {
  const router = Router();

  router.get('/zones', async (_req, res, next) => {
    try {
      const result = await meteoService.getZonesMeteo();
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const meteo = await meteoService.getMeteo(req.query);
      return res.status(200).json({ ...meteo, meteo });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
