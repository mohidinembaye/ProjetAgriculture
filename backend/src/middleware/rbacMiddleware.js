import { AppError } from '../utils/errors.js';

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentification requise', 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'Droits insuffisants pour cette action', 'FORBIDDEN'));
    }
    return next();
  };
}
