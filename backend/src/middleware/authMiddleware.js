import { verifyJwt } from '../services/authService.js';
import { AppError } from '../utils/errors.js';

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token;
}

export function createAuthMiddleware({ config, userStore }) {
  async function resolveUser(req) {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError(401, 'En-tête Authorization Bearer manquant', 'UNAUTHORIZED');
    }
    const claims = verifyJwt(token, config.jwtSecret);
    const user = await userStore.findById(claims.sub);
    if (!user || !user.is_active) {
      throw new AppError(401, 'Utilisateur invalide ou inactif', 'UNAUTHORIZED');
    }
    return {
      id: user.id,
      email: user.email,
      nom: user.nom,
      role: user.role,
      region: user.region
    };
  }

  return {
    async requireAuth(req, _res, next) {
      try {
        req.user = await resolveUser(req);
        next();
      } catch (err) {
        next(err);
      }
    },

    async optionalAuth(req, _res, next) {
      const token = extractBearerToken(req);
      if (!token) {
        req.user = null;
        return next();
      }
      try {
        req.user = await resolveUser(req);
        next();
      } catch (err) {
        next(err);
      }
    }
  };
}
