import multer from 'multer';
import { AppError } from '../utils/errors.js';
import { MAX_IMAGE_BYTES } from '../services/imageService.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1
  }
});

export function uploadSingleImage(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(400, 'Fichier trop volumineux (max 5 Mo)', 'FILE_TOO_LARGE'));
      }
      return next(new AppError(400, `Erreur upload : ${err.message}`, 'UPLOAD_ERROR'));
    }
    return next(err);
  });
}
