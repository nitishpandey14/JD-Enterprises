import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import {
  BRAND_COLORS,
  COMPANY_INFO,
  filterVerifiedCredentials,
  type BusinessCredential,
} from '@jd/shared';
import { CmsSiteSettingsModel, MediaAssetModel } from '@jd/database';
import type { StorageService } from './storage.service.js';

export interface PdfBrandContext {
  companyName: string;
  location: string;
  email: string;
  phone: string;
  verifiedCredentials: Array<{ label: string; value: string }>;
  logoBuffer: Buffer | null;
}

export function isSupportedPdfRasterImage(buf: Buffer): boolean {
  if (buf.length < 8) return false;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return true;
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return true;
  }
  return false;
}

export async function resolvePdfBrandContext(
  storage?: StorageService,
): Promise<PdfBrandContext> {
  let companyName: string = COMPANY_INFO.name;
  let location: string = COMPANY_INFO.fullLocation;
  let email: string = COMPANY_INFO.email;
  let phone: string = COMPANY_INFO.phone;
  let logoUrl: string = COMPANY_INFO.defaultLogoPath;
  let verifiedCredentials: Array<{ label: string; value: string }> = [];

  try {
    if (mongoose.connection.readyState === 1) {
      const [siteDoc, credDoc] = await Promise.all([
        CmsSiteSettingsModel.findOne({ key: 'site' }).lean(),
        CmsSiteSettingsModel.findOne({ key: 'credentials' }).lean(),
      ]);

      const publishedSite = siteDoc?.publishedData as
        | {
            header?: { logoUrl?: string };
            contactAndSocial?: {
              email?: string;
              phone?: string;
              city?: string;
              state?: string;
              country?: string;
            };
          }
        | undefined;

      if (publishedSite?.header?.logoUrl) {
        logoUrl = publishedSite.header.logoUrl;
      }
      if (publishedSite?.contactAndSocial) {
        const c = publishedSite.contactAndSocial;
        if (c.email) email = c.email;
        if (c.phone) phone = c.phone;
        const locParts = [c.city, c.state, c.country].filter(Boolean);
        if (locParts.length > 0) {
          location = locParts.join(', ');
        }
      }

      const credPayload = credDoc?.publishedData as
        | { items?: BusinessCredential[] }
        | undefined;
      if (credPayload?.items) {
        verifiedCredentials = filterVerifiedCredentials(credPayload.items).map((v) => ({
          label: v.label,
          value: v.value,
        }));
      }
    }
  } catch {
    // Use COMPANY_INFO defaults safely
  }

  let logoBuffer: Buffer | null = null;
  try {
    if (logoUrl.startsWith('/api/v1/public/media/') && storage) {
      const mediaKey = decodeURIComponent(
        logoUrl.replace('/api/v1/public/media/', '').replace(/^\/+/, ''),
      );
      const obj = await storage.readPublicObject(mediaKey);
      if (isSupportedPdfRasterImage(obj.buffer)) {
        logoBuffer = obj.buffer;
      }
    } else if (logoUrl.startsWith('/assets/')) {
      const rel = logoUrl.replace(/^\/+/, '');
      const candidatePaths = [
        path.resolve(process.cwd(), 'apps/frontend/public', rel),
        path.resolve(process.cwd(), '../frontend/public', rel),
        path.resolve(process.cwd(), 'public', rel),
      ];
      for (const p of candidatePaths) {
        try {
          const buf = await fs.readFile(p);
          if (isSupportedPdfRasterImage(buf)) {
            logoBuffer = buf;
            break;
          }
        } catch {
          // try next candidate
        }
      }
    } else if (storage && mongoose.connection.readyState === 1) {
      const uploadedLogoAsset = await MediaAssetModel.findOne({
        folder: 'brand',
        archivedAt: null,
      })
        .sort({ updatedAt: -1 })
        .lean();
      if (uploadedLogoAsset?.storageKey) {
        const obj = await storage.readPublicObject(uploadedLogoAsset.storageKey);
        if (isSupportedPdfRasterImage(obj.buffer)) {
          logoBuffer = obj.buffer;
        }
      }
    }
  } catch {
    logoBuffer = null;
  }

  return {
    companyName,
    location,
    email,
    phone,
    verifiedCredentials,
    logoBuffer,
  };
}

export function drawPdfBrandHeader(params: {
  doc: PDFKit.PDFDocument;
  brand: PdfBrandContext;
  title: string;
  subtitle: string;
  metaLine: string;
}): { startX: number; pageWidth: number } {
  const { doc, brand } = params;
  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const startX = doc.page.margins.left;

  doc.save();
  doc.rect(0, 0, doc.page.width, 96).fill(BRAND_COLORS.deepNavy);
  doc.rect(0, 96, doc.page.width, 4).fill(BRAND_COLORS.premiumGold);
  doc.restore();

  if (brand.logoBuffer) {
    try {
      doc.image(brand.logoBuffer, startX, 20, { fit: [150, 52] });
    } catch {
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(20)
        .text(brand.companyName.toUpperCase(), startX, 24);
    }
  } else {
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text(brand.companyName.toUpperCase(), startX, 24);
    doc
      .fillColor(BRAND_COLORS.lightGold)
      .font('Helvetica')
      .fontSize(9)
      .text(COMPANY_INFO.businessType.toUpperCase(), startX, 49);
  }

  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(15)
    .text(params.title, startX + pageWidth - 240, 22, {
      width: 240,
      align: 'right',
    });
  doc
    .fillColor(BRAND_COLORS.lightGold)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text(params.subtitle, startX + pageWidth - 250, 44, {
      width: 250,
      align: 'right',
    });
  doc
    .fillColor('#DCE6F0')
    .font('Helvetica')
    .fontSize(8.5)
    .text(params.metaLine, startX + pageWidth - 270, 64, {
      width: 270,
      align: 'right',
    });

  return { startX, pageWidth };
}

export function drawPdfFooter(
  doc: PDFKit.PDFDocument,
  brand: PdfBrandContext,
  startX: number,
  pageWidth: number,
): void {
  const footerY = doc.page.height - 50;
  doc
    .moveTo(startX, footerY - 6)
    .lineTo(startX + pageWidth, footerY - 6)
    .strokeColor(BRAND_COLORS.premiumGold)
    .lineWidth(1)
    .stroke();
  doc
    .fillColor(BRAND_COLORS.deepNavy)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(
      `${brand.companyName} • Authorized Export Desk (${brand.location})`,
      startX,
      footerY,
      { width: pageWidth / 2 },
    );
  doc
    .fillColor('#475569')
    .font('Helvetica')
    .fontSize(8)
    .text(`Contact: ${brand.email} | ${brand.phone}`, startX + pageWidth / 2, footerY, {
      width: pageWidth / 2,
      align: 'right',
    });
}
