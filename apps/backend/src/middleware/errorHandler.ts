import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import type { ApiErrorDetail, ApiErrorResponse } from '@jd/shared';
import { safeErrorMessage } from '../config/logger.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
    meta: {
      requestId: typeof req.id === 'string' ? req.id : undefined,
    },
  };
  res.status(404).json(payload);
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = typeof req.id === 'string' ? req.id : undefined;

  if (err instanceof ZodError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: err.issues.map((issue) => ({
          field: issue.path.join('.') || undefined,
          message: issue.message,
        })),
      },
      meta: { requestId },
    };
    res.status(400).json(payload);
    return;
  }

  if (err instanceof AppError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
      meta: { requestId },
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details: ApiErrorDetail[] = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: 'DATABASE_VALIDATION_ERROR',
        message: 'Database schema validation failed',
        details,
      },
      meta: { requestId },
    };
    res.status(400).json(payload);
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: 'INVALID_IDENTIFIER',
        message: `Invalid value for ${err.path}`,
      },
      meta: { requestId },
    };
    res.status(400).json(payload);
    return;
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: number }).code === 11000
  ) {
    const keyValue =
      'keyValue' in err && typeof (err as { keyValue?: unknown }).keyValue === 'object'
        ? Object.keys((err as { keyValue: Record<string, unknown> }).keyValue)
        : [];
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: 'DUPLICATE_KEY',
        message: 'A record with this unique value already exists',
        details: keyValue.map((field) => ({ field, message: 'Must be unique' })),
      },
      meta: { requestId },
    };
    res.status(409).json(payload);
    return;
  }

  if (
    err instanceof mongoose.Error.MongooseServerSelectionError ||
    (err instanceof Error && /MongoNetworkError|MongoServerSelectionError/i.test(err.name))
  ) {
    req.log?.error({ reason: safeErrorMessage(err) }, 'Database connectivity error');
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database service is temporarily unavailable',
      },
      meta: { requestId },
    };
    res.status(503).json(payload);
    return;
  }

  req.log?.error({ message: safeErrorMessage(err) }, 'Unhandled backend error');
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
    meta: { requestId },
  };
  res.status(500).json(payload);
}
