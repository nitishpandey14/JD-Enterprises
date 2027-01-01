import jwt from 'jsonwebtoken';
import type { AppEnv } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export interface CmsPreviewTokenClaims {
  purpose: 'cms_preview';
  pageSlug: string;
  issuedBy: string;
  actorEmail: string;
}

export function signCmsPreviewToken(
  env: AppEnv,
  claims: Omit<CmsPreviewTokenClaims, 'purpose'>,
): { token: string; expiresInSeconds: number } {
  const expiresInSeconds = 30 * 60;
  const token = jwt.sign(
    {
      purpose: 'cms_preview',
      pageSlug: claims.pageSlug,
      issuedBy: claims.issuedBy,
      actorEmail: claims.actorEmail,
    },
    env.CMS_PREVIEW_SECRET,
    { expiresIn: expiresInSeconds },
  );

  return { token, expiresInSeconds };
}

export function verifyCmsPreviewToken(env: AppEnv, token: string): CmsPreviewTokenClaims {
  try {
    const decoded = jwt.verify(token, env.CMS_PREVIEW_SECRET) as Partial<CmsPreviewTokenClaims>;
    if (decoded.purpose !== 'cms_preview' || typeof decoded.pageSlug !== 'string') {
      throw new AppError(401, 'INVALID_PREVIEW_TOKEN', 'Invalid CMS preview token');
    }
    return decoded as CmsPreviewTokenClaims;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, 'INVALID_PREVIEW_TOKEN', 'CMS preview token is invalid or expired');
  }
}
