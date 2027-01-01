import { Router } from 'express';
import { z } from 'zod';
import { BuyerModel, DocumentModel, EnquiryModel } from '@jd/database';
import { objectIdSchema } from '@jd/validators';
import type { AppEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { requireBuyerScope } from '../../middleware/authorize.js';
import { AppError } from '../../middleware/errorHandler.js';
import { validateRequest } from '../../middleware/validate.js';
import { createStorageService } from '../../services/storage.service.js';

const idParamSchema = z.object({ id: objectIdSchema });

/**
 * Strictly self-scoped buyer routes.
 * Every query derives ownership solely from verified JWT claim `req.auth.buyerId`
 * and strips internal CRM scoring/notes/duplicates.
 */
export function createPortalCrmRouter(env: AppEnv): Router {
  const router = Router();
  const storage = createStorageService(env);

  router.use(authenticate(env));
  router.use(requireBuyerScope());

  router.get('/profile', async (req, res, next) => {
    try {
      const buyer = await BuyerModel.findById(req.auth!.buyerId);
      if (!buyer || buyer.archivedAt) {
        throw new AppError(404, 'BUYER_PROFILE_NOT_FOUND', 'Buyer profile not found');
      }

      res.status(200).json({
        success: true,
        data: {
          id: String(buyer._id),
          companyName: buyer.companyName,
          country: buyer.country,
          region: buyer.region,
          city: buyer.city,
          address: buyer.address,
          primaryEmail: buyer.primaryEmail,
          phone: buyer.phone,
          website: buyer.website,
          businessType: buyer.businessType,
          classification: buyer.classification,
          productInterests: buyer.productInterests,
          preferredPackaging: buyer.preferredPackaging,
          destinationPorts: buyer.destinationPorts,
          communicationPreference: buyer.communicationPreference,
          preferredIncoterms: buyer.preferredIncoterms,
          preferredCurrency: buyer.preferredCurrency,
          onboardingStatus: buyer.onboardingStatus,
          contacts: buyer.contacts,
        },
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/enquiries', async (req, res, next) => {
    try {
      const docs = await EnquiryModel.find({ buyerId: req.auth!.buyerId })
        .sort({ createdAt: -1 })
        .select(
          'referenceCode type productInterest quantity packagingRequirement preferredIncoterm destinationPort status message createdAt',
        );

      res.status(200).json({
        success: true,
        data: docs.map((d) => ({
          id: String(d._id),
          referenceCode: d.referenceCode,
          type: d.type,
          productInterest: d.productInterest,
          quantity: d.quantity,
          packagingRequirement: d.packagingRequirement,
          preferredIncoterm: d.preferredIncoterm,
          destinationPort: d.destinationPort,
          status: d.status,
          message: d.message,
          createdAt: ((d.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
        })),
        meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/enquiries/:id',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const doc = await EnquiryModel.findById(req.params.id).select(
          'buyerId referenceCode type productInterest quantity packagingRequirement preferredIncoterm destinationPort status message createdAt',
        );
        if (!doc) {
          throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
        }
        if (!doc.buyerId || String(doc.buyerId) !== req.auth!.buyerId) {
          throw new AppError(403, 'FORBIDDEN', 'You cannot access another buyer’s enquiry');
        }

        res.status(200).json({
          success: true,
          data: {
            id: String(doc._id),
            referenceCode: doc.referenceCode,
            type: doc.type,
            productInterest: doc.productInterest,
            quantity: doc.quantity,
            packagingRequirement: doc.packagingRequirement,
            preferredIncoterm: doc.preferredIncoterm,
            destinationPort: doc.destinationPort,
            status: doc.status,
            message: doc.message,
            createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
          },
          meta: { requestId: typeof req.id === 'string' ? req.id : undefined },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/documents/:id/download',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const doc = await DocumentModel.findById(req.params.id);
        if (!doc) {
          throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
        }
        if (
          !doc.buyerId ||
          String(doc.buyerId) !== req.auth!.buyerId ||
          doc.visibility !== 'buyer_authorized'
        ) {
          throw new AppError(
            403,
            'FORBIDDEN',
            'You are not authorized to access this document',
          );
        }

        const fileObj = await storage.readPrivateObject(doc.storageKey);
        const safeFilename = doc.originalFilename.replace(/[^a-zA-Z0-9._-]+/g, '_');
        res.setHeader('Content-Type', doc.mimeType || fileObj.contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(fileObj.buffer);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
