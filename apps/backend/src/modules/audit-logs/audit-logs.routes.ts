import { Router } from 'express';
import { PERMISSIONS } from '@jd/shared';
import { AuditLogModel } from '@jd/database';
import { auditLogQuerySchema } from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { requireMfaComplete, requirePermissions } from '../../middleware/authorize.js';
import { validateRequest } from '../../middleware/validate.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function createAuditLogsRouter(env: AppEnv): Router {
  const router = Router();

  router.use(authenticate(env));
  router.use(requireMfaComplete());

  router.get(
    '/audit-logs',
    requirePermissions(PERMISSIONS.AUDIT_READ),
    validateRequest({ query: auditLogQuerySchema }),
    async (req, res, next) => {
      try {
        const { page, limit, search, action, status, actorEmail, resourceType, sortOrder } =
          req.query as unknown as {
            page: number;
            limit: number;
            search?: string;
            action?: string;
            status?: 'success' | 'failure';
            actorEmail?: string;
            resourceType?: string;
            sortOrder: 'asc' | 'desc';
          };

        const filter: Record<string, unknown> = {};
        if (action) filter.action = { $regex: escapeRegex(action), $options: 'i' };
        if (status) filter.status = status;
        if (actorEmail) filter.actorEmail = { $regex: escapeRegex(actorEmail), $options: 'i' };
        if (resourceType) filter.resourceType = resourceType;
        if (search) {
          const safe = escapeRegex(search);
          filter.$or = [
            { action: { $regex: safe, $options: 'i' } },
            { actorEmail: { $regex: safe, $options: 'i' } },
            { resourceType: { $regex: safe, $options: 'i' } },
          ];
        }

        const total = await AuditLogModel.countDocuments(filter);
        const logs = await AuditLogModel.find(filter)
          .sort({ createdAt: sortOrder === 'asc' ? 1 : -1 })
          .skip((page - 1) * limit)
          .limit(limit);

        res.status(200).json({
          success: true,
          data: logs.map((l) => ({
            id: String(l._id),
            actorUserId: l.actorUserId ? String(l.actorUserId) : null,
            actorEmail: l.actorEmail ?? null,
            actorRole: l.actorRole ?? null,
            action: l.action,
            resourceType: l.resourceType,
            resourceId: l.resourceId ?? null,
            changes: l.changes ?? {},
            ipAddress: l.ipAddress ?? null,
            status: l.status,
            createdAt: (l as unknown as { createdAt: Date }).createdAt,
          })),
          meta: {
            page,
            limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / limit)),
            requestId: typeof req.id === 'string' ? req.id : undefined,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
