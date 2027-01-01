import type { NextFunction, Request, Response } from 'express';

const PROTO_POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const clean: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (PROTO_POLLUTION_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        continue;
      }
      clean[key] = sanitizeValue(nested);
    }
    return clean;
  }

  return value;
}

/**
 * Strips MongoDB query operator keys (`$...`), dotted paths, and prototype pollution keys
 * from incoming body, params, and query objects safely.
 */
export function sanitizeRequestInputs(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    for (const key of Object.keys(req.params)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete req.params[key];
      }
    }
  }
  if (req.query && typeof req.query === 'object') {
    const sanitized = sanitizeValue(req.query) as Record<string, unknown>;
    for (const key of Object.keys(req.query)) {
      if (!(key in sanitized)) {
        delete req.query[key];
      } else {
        req.query[key] = sanitized[key] as typeof req.query[string];
      }
    }
  }
  next();
}
