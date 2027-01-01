import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { publicEnquirySchema } from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { uploadSingleDocument } from '../../middleware/upload.js';
import { validateRequest } from '../../middleware/validate.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import type { EmailService } from '../../services/email.service.js';
import { createStorageService } from '../../services/storage.service.js';
import { CrmService } from './crm.service.js';

export function createPublicEnquiriesRouter(env: AppEnv, emailService: EmailService): Router {
  const router = Router();
  const crmService = new CrmService(env, emailService);
  const storage = createStorageService(env);

  const enquiryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 1000 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many enquiry submissions. Please try again shortly or email our trade desk directly.',
      },
    },
  });

  router.post(
    '/enquiries/attachments',
    enquiryLimiter,
    uploadSingleDocument('file'),
    async (req, res, next) => {
      try {
        const file = req.file!;
        const stored = await storage.uploadObject({
          scope: 'private',
          folder: 'enquiries',
          originalFilename: file.originalname,
          buffer: file.buffer,
          contentType: file.mimetype,
        });

        const registered = await crmService.registerPublicEnquiryAttachment({
          storageDriver: stored.storageDriver,
          storageKey: stored.storageKey,
          originalFilename: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: stored.sizeBytes,
          buffer: file.buffer,
        });

        res.status(201).json({
          success: true,
          data: registered,
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/enquiries',
    enquiryLimiter,
    validateRequest({ body: publicEnquirySchema }),
    async (req, res, next) => {
      try {
        const created = await crmService.createEnquiry(req.body, { isAdminEntry: false });

        await recordAuditEvent({
          req,
          actorEmail: req.body.email,
          actorRole: 'public',
          action: 'crm.enquiry.public_submit',
          resourceType: 'enquiry',
          resourceId: created.id,
          changes: {
            referenceCode: created.referenceCode,
            type: created.type,
            source: created.source,
            country: created.country,
            productInterest: created.productInterest,
          },
        });

        // Strip internal CRM fields (lead score, duplicate warnings, internal notes) publicly
        res.status(201).json({
          success: true,
          data: {
            id: created.id,
            referenceCode: created.referenceCode,
            type: created.type,
            status: created.status,
            productInterest: created.productInterest,
            attachments: created.attachments,
            createdAt: created.createdAt,
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
