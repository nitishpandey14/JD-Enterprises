import type { AppEnv } from '../config/env.js';
import { createLogger, safeErrorMessage } from '../config/logger.js';

export interface RevalidateTarget {
  tags?: string[];
  paths?: string[];
}

export async function triggerFrontendRevalidation(
  env: AppEnv,
  target: RevalidateTarget,
): Promise<{ ok: boolean; status?: number; skipped?: boolean }> {
  const logger = createLogger(env);

  if (env.NODE_ENV === 'test' && !process.env.FORCE_REVALIDATE_IN_TEST) {
    return { ok: true, skipped: true };
  }

  const endpoint = `${env.NEXT_PUBLIC_FRONTEND_URL.replace(/\/+$/, '')}/api/revalidate`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-revalidate-secret': env.REVALIDATE_SECRET,
      },
      body: JSON.stringify({
        tags: target.tags ?? ['cms-bootstrap', 'cms-pages', 'cms-products', 'cms-faqs'],
        paths: target.paths ?? ['/'],
      }),
      signal: AbortSignal.timeout(2500),
    });

    if (!response.ok) {
      logger.warn(
        { status: response.status, endpoint },
        'Frontend cache revalidation returned non-OK status',
      );
      return { ok: false, status: response.status };
    }

    return { ok: true, status: response.status };
  } catch (err) {
    // Do not fail a MongoDB CMS publish when the public web process is offline during dev/CLI work.
    logger.debug(
      { endpoint, reason: safeErrorMessage(err) },
      'Frontend cache revalidation skipped (frontend unreachable)',
    );
    return { ok: false, skipped: true };
  }
}
