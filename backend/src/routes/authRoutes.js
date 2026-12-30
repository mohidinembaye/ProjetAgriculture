import { Router } from 'express';

export function createAuthRouter({ authService, authMiddleware }) {
  const router = Router();

  router.post('/register', async (req, res, next) => {
    try {
      const result = await authService.register(req.body, { ipAddress: req.ip });
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const result = await authService.login(req.body, { ipAddress: req.ip });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/otp/request', async (req, res, next) => {
    try {
      const result = await authService.requestOtp(req.body, { ipAddress: req.ip });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/register-phone', async (req, res, next) => {
    try {
      const result = await authService.registerPhone(req.body, { ipAddress: req.ip });
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/login-phone', async (req, res, next) => {
    try {
      const result = await authService.loginPhone(req.body, { ipAddress: req.ip });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const user = await authService.getProfile(req.user.id);
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/me', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const user = await authService.updateProfile(req.user.id, req.body, { ipAddress: req.ip });
      return res.status(200).json({ user });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
