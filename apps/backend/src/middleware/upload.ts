import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { AppError } from './errorHandler.js';

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

/**
 * Verifies actual file signature (magic bytes) rather than trusting client-provided
 * filenames or Content-Type headers. Rejects SVG/HTML/executables/polyglots.
 */
export function detectVerifiedImageMime(buffer: Buffer): string | null {
  if (buffer.byteLength < 8) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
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

  // WEBP: RIFF....WEBP
  if (
    buffer.byteLength >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  // GIF87a / GIF89a
  const header6 = buffer.toString('ascii', 0, 6);
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return 'image/gif';
  }

  // ICO: 00 00 01 00
  if (buffer[0] === 0x00 && buffer[1] === 0x00 && buffer[2] === 0x01 && buffer[3] === 0x00) {
    return 'image/x-icon';
  }

  return null;
}

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      cb(
        new AppError(
          400,
          'INVALID_IMAGE_FILE',
          'Only JPEG, PNG, WEBP, GIF, and ICO images are permitted',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

export function uploadSingleImage(fieldName = 'file') {
  const middleware = memoryUpload.single(fieldName);

  return (req: Request, res: Response, next: NextFunction): void => {
    middleware(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            next(new AppError(400, 'FILE_TOO_LARGE', 'Image file exceeds the 5 MB upload limit'));
            return;
          }
          next(new AppError(400, 'UPLOAD_ERROR', err.message));
          return;
        }
        next(err);
        return;
      }

      if (!req.file) {
        next(new AppError(400, 'MISSING_FILE', `File field "${fieldName}" is required`));
        return;
      }

      const detectedMime = detectVerifiedImageMime(req.file.buffer);
      if (!detectedMime) {
        next(
          new AppError(
            400,
            'INVALID_IMAGE_SIGNATURE',
            'File content failed magic-byte image verification (JPEG/PNG/WEBP/GIF/ICO required)',
          ),
        );
        return;
      }

      req.file.mimetype = detectedMime;
      next();
    });
  };
}

export const MAX_DOCUMENT_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_DOCUMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'application/vnd.ms-excel',
  'text/csv',
  'text/plain',
]);

export function detectVerifiedDocumentMime(buffer: Buffer, claimedMime: string): string | null {
  if (buffer.byteLength === 0) return null;

  // Raster image signatures
  const imgMime = detectVerifiedImageMime(buffer);
  if (imgMime && imgMime !== 'image/x-icon') {
    return imgMime;
  }

  // PDF: %PDF-
  if (buffer.byteLength >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-') {
    return 'application/pdf';
  }

  // OOXML ZIP container (.docx / .xlsx): PK\x03\x04
  if (
    buffer.byteLength >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    if (claimedMime.includes('wordprocessingml')) {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
    if (claimedMime.includes('spreadsheetml')) {
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    }
  }

  // Legacy OLE2 Compound Document (.doc / .xls): D0 CF 11 E0 A1 B1 1A E1
  if (
    buffer.byteLength >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  ) {
    if (claimedMime === 'application/msword') return 'application/msword';
    if (claimedMime === 'application/vnd.ms-excel') return 'application/vnd.ms-excel';
  }

  // Safe UTF-8 text / CSV (reject null bytes, HTML/SVG/script injections, or binary headers)
  if (claimedMime === 'text/csv' || claimedMime === 'text/plain') {
    if (buffer.includes(0x00)) return null;
    const sample = buffer.subarray(0, Math.min(buffer.byteLength, 4096)).toString('utf8').toLowerCase();
    if (sample.includes('<script') || sample.includes('<svg') || sample.includes('<!doctype html')) {
      return null;
    }
    return claimedMime;
  }

  return null;
}

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_DOCUMENT_MIME_TYPES.has(file.mimetype)) {
      cb(
        new AppError(
          400,
          'INVALID_DOCUMENT_FILE',
          'Only PDF, JPEG, PNG, WEBP, DOCX, XLSX, DOC, XLS, CSV, and TXT documents are permitted',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

export function uploadSingleDocument(fieldName = 'file') {
  const middleware = documentUpload.single(fieldName);

  return (req: Request, res: Response, next: NextFunction): void => {
    middleware(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            next(new AppError(400, 'FILE_TOO_LARGE', 'Document file exceeds the 10 MB upload limit'));
            return;
          }
          next(new AppError(400, 'UPLOAD_ERROR', err.message));
          return;
        }
        next(err);
        return;
      }

      if (!req.file) {
        next(new AppError(400, 'MISSING_FILE', `File field "${fieldName}" is required`));
        return;
      }

      const detectedMime = detectVerifiedDocumentMime(req.file.buffer, req.file.mimetype);
      if (!detectedMime) {
        next(
          new AppError(
            400,
            'INVALID_DOCUMENT_SIGNATURE',
            'File failed content signature verification',
          ),
        );
        return;
      }

      req.file.mimetype = detectedMime;
      next();
    });
  };
}
