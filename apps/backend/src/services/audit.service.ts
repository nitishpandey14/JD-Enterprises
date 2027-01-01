import type { Request } from 'express';
import { AuditLogModel } from '@jd/database';
import { safeErrorMessage } from '../config/logger.js';

export interface AuditInput {
  req?: Request;
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  changes?: Record<string, unknown>;
  status?: 'success' | 'failure';
}

export async function recordAuditEvent(input: AuditInput): Promise<void> {
  try {
    await AuditLogModel.create({
      actorUserId: input.actorUserId ?? input.req?.auth?.userId ?? null,
      actorEmail: input.actorEmail ?? input.req?.auth?.email ?? null,
      actorRole: input.actorRole ?? input.req?.auth?.role ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      changes: input.changes ?? {},
      ipAddress: input.req?.ip ?? null,
      userAgent:
        typeof input.req?.headers['user-agent'] === 'string'
          ? input.req.headers['user-agent'].slice(0, 300)
          : null,
      status: input.status ?? 'success',
    });
  } catch (err) {
    // Audit write failures are logged via structured logger without breaking client error mapping
    input.req?.log?.error({ reason: safeErrorMessage(err), action: input.action }, 'Audit log write failed');
  }
}
