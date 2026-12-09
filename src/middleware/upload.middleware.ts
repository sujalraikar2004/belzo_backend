import multer from 'multer';
import { NextFunction, Request, Response } from 'express';

const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      const error: any = new Error('Only JPEG, PNG, WEBP, and PDF files are supported');
      error.status = 400;
      error.code = 'UNSUPPORTED_DOCUMENT_TYPE';
      callback(error);
      return;
    }
    callback(null, true);
  },
});

export function uploadKycFile(req: Request, res: Response, next: NextFunction): void {
  parser.single('file')(req, res, (error: any) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      (error as any).status = 413;
      error.message = 'Each document must be 8 MB or smaller';
    }
    next(error);
  });
}
