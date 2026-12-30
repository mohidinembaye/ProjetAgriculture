import { AppError } from '../utils/errors.js';

const PG_VALIDATION_CODES = new Set(['23514', '22P02', '22003', '22001']);

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {})
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Corps JSON malformé',
      code: 'INVALID_JSON'
    });
  }

  if (err?.code === '23505') {
    return res.status(409).json({
      error: 'Conflit de données : ressource déjà existante',
      code: 'CONFLICT'
    });
  }

  if (PG_VALIDATION_CODES.has(err?.code)) {
    return res.status(400).json({
      error: 'Données invalides',
      code: 'VALIDATION_ERROR'
    });
  }

  console.error('[UNHANDLED ERROR]', err);

  return res.status(500).json({
    error: 'Erreur interne du serveur',
    code: 'INTERNAL_ERROR'
  });
}
