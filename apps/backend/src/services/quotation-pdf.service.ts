import PDFDocument from 'pdfkit';
import {
  BRAND_COLORS,
  type CurrencyCode,
  type IncotermCode,
  type QuotationChargeLineDto,
  type QuotationLineItemDto,
} from '@jd/shared';
import type { StorageService } from './storage.service.js';
import { formatCurrencyAmount } from '../utils/quotation-calculator.js';
import {
  drawPdfBrandHeader,
  drawPdfFooter,
  resolvePdfBrandContext,
} from './pdf-brand.js';

export interface QuotationPdfRenderInput {
  quoteNumber: string;
  revisionNumber: number;
  status: string;
  issuedAt: Date;
  validUntil: Date;
  rfqNumber?: string | null;
  enquiryRef?: string | null;
  buyer: {
    companyName: string;
    primaryEmail: string;
    phone?: string;
    country: string;
    city?: string;
    address?: string;
    contactName?: string;
  };
  items: QuotationLineItemDto[];
  currency: CurrencyCode;
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: QuotationChargeLineDto[];
  chargesTotal: number;
  totalAmount: number;
  incoterm: IncotermCode;
  portOfLoading: string;
  destinationPort: string;
  paymentTerms: string;
  notes?: string;
  termsAndConditions?: string;
}

function formatDateDisplay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export class QuotationPdfService {
  constructor(private readonly storage?: StorageService) {}

  async generateQuotationPdf(input: QuotationPdfRenderInput): Promise<Buffer> {
    const brand = await resolvePdfBrandContext(this.storage);

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        info: {
          Title: `Commercial Quotation ${input.quoteNumber} (Rev ${input.revisionNumber})`,
          Author: brand.companyName,
          Subject: `Export Quotation for ${input.buyer.companyName}`,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const { startX, pageWidth } = drawPdfBrandHeader({
        doc,
        brand,
        title: 'COMMERCIAL QUOTATION',
        subtitle: `${input.quoteNumber}  |  REV #${input.revisionNumber}`,
        metaLine: `Issued: ${formatDateDisplay(input.issuedAt)}   •   Valid Until: ${formatDateDisplay(input.validUntil)}`,
      });

      let y = 116;

      // Exporter & Buyer Info Cards
      const colGap = 16;
      const colWidth = (pageWidth - colGap) / 2;

      doc.save();
      doc
        .roundedRect(startX, y, colWidth, 94, 4)
        .fillAndStroke('#F8FAFC', '#CBD5E1');
      doc
        .roundedRect(startX + colWidth + colGap, y, colWidth, 94, 4)
        .fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.restore();

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('FROM (EXPORTER)', startX + 10, y + 10);
      doc
        .fillColor(BRAND_COLORS.deepNavy)
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(brand.companyName, startX + 10, y + 23);
      doc
        .fillColor(BRAND_COLORS.typography)
        .font('Helvetica')
        .fontSize(8.5)
        .text(brand.location, startX + 10, y + 38, { width: colWidth - 20 })
        .text(`Email: ${brand.email}`, startX + 10, y + 51, { width: colWidth - 20 })
        .text(`Phone: ${brand.phone}`, startX + 10, y + 63, { width: colWidth - 20 });

      if (brand.verifiedCredentials.length > 0) {
        const credLine = brand.verifiedCredentials
          .slice(0, 2)
          .map((c) => `${c.label}: ${c.value}`)
          .join('  |  ');
        doc
          .fillColor('#475569')
          .fontSize(7.5)
          .text(credLine, startX + 10, y + 76, { width: colWidth - 20 });
      }

      const buyerBoxX = startX + colWidth + colGap;
      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('TO (BUYER)', buyerBoxX + 10, y + 10);
      doc
        .fillColor(BRAND_COLORS.deepNavy)
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(input.buyer.companyName, buyerBoxX + 10, y + 23, { width: colWidth - 20 });

      const buyerLocationParts = [input.buyer.address, input.buyer.city, input.buyer.country]
        .filter(Boolean)
        .join(', ');
      doc
        .fillColor(BRAND_COLORS.typography)
        .font('Helvetica')
        .fontSize(8.5)
        .text(buyerLocationParts || input.buyer.country, buyerBoxX + 10, y + 38, {
          width: colWidth - 20,
        })
        .text(`Email: ${input.buyer.primaryEmail}`, buyerBoxX + 10, y + 51, {
          width: colWidth - 20,
        })
        .text(
          input.buyer.phone ? `Phone: ${input.buyer.phone}` : 'Phone: —',
          buyerBoxX + 10,
          y + 63,
          { width: colWidth - 20 },
        );

      const refParts = [
        input.rfqNumber ? `RFQ: ${input.rfqNumber}` : null,
        input.enquiryRef ? `Enquiry: ${input.enquiryRef}` : null,
      ].filter(Boolean);
      if (refParts.length > 0) {
        doc
          .fillColor('#475569')
          .fontSize(7.5)
          .text(refParts.join('  •  '), buyerBoxX + 10, y + 76, { width: colWidth - 20 });
      }

      y += 110;

      // Commercial Logistics Metadata Strip
      doc.save();
      doc.roundedRect(startX, y, pageWidth, 40, 4).fill('#EFF5FA');
      doc.restore();
      const metaCol = pageWidth / 4;
      const metaItems = [
        { k: 'INCOTERMS', v: input.incoterm },
        { k: 'PORT OF LOADING', v: input.portOfLoading },
        { k: 'DESTINATION PORT', v: input.destinationPort },
        { k: 'CURRENCY', v: input.currency },
      ];
      metaItems.forEach((m, idx) => {
        const mx = startX + 10 + idx * metaCol;
        doc
          .fillColor(BRAND_COLORS.primaryBlue)
          .font('Helvetica-Bold')
          .fontSize(7)
          .text(m.k, mx, y + 7, { width: metaCol - 12 });
        doc
          .fillColor(BRAND_COLORS.deepNavy)
          .font('Helvetica-Bold')
          .fontSize(9)
          .text(m.v, mx, y + 18, { width: metaCol - 12 });
      });

      y += 54;

      // Commodity Line Items Table
      const drawTableHeader = (topY: number) => {
        doc.save();
        doc.rect(startX, topY, pageWidth, 24).fill(BRAND_COLORS.deepNavy);
        doc.restore();
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
        doc.text('#', startX + 6, topY + 8, { width: 18 });
        doc.text('COMMODITY & GRADE / SPECS', startX + 26, topY + 8, { width: 188 });
        doc.text('PACKAGING', startX + 218, topY + 8, { width: 88 });
        doc.text('QTY', startX + 310, topY + 8, { width: 54, align: 'right' });
        doc.text('UNIT PRICE', startX + 368, topY + 8, { width: 68, align: 'right' });
        doc.text('LINE TOTAL', startX + 440, topY + 8, { width: 70, align: 'right' });
        return topY + 26;
      };

      y = drawTableHeader(y);

      input.items.forEach((item, idx) => {
        const titleLine = `${item.productName} — ${item.grade}`;
        const specLine = item.specifications ? `\nSpecs: ${item.specifications}` : '';
        const textBlock = `${titleLine}${specLine}`;
        const textHeight = doc.heightOfString(textBlock, { width: 188, fontSize: 8.5 } as object);
        const rowHeight = Math.max(28, textHeight + 12);

        if (y + rowHeight > doc.page.height - 180) {
          doc.addPage();
          y = drawTableHeader(40);
        }

        if (idx % 2 === 1) {
          doc.save();
          doc.rect(startX, y, pageWidth, rowHeight).fill('#F8FAFC');
          doc.restore();
        }

        doc
          .fillColor(BRAND_COLORS.typography)
          .font('Helvetica')
          .fontSize(8.5)
          .text(String(idx + 1), startX + 6, y + 6, { width: 18 });
        doc
          .font('Helvetica-Bold')
          .fillColor(BRAND_COLORS.deepNavy)
          .text(titleLine, startX + 26, y + 6, { width: 188 });
        if (item.specifications) {
          doc
            .font('Helvetica')
            .fontSize(7.5)
            .fillColor('#475569')
            .text(`Specs: ${item.specifications}`, startX + 26, doc.y + 1, { width: 188 });
        }

        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor(BRAND_COLORS.typography)
          .text(item.packaging, startX + 218, y + 6, { width: 88 })
          .text(`${item.quantity} ${item.unit}`, startX + 310, y + 6, {
            width: 54,
            align: 'right',
          })
          .text(formatCurrencyAmount(item.unitPrice, input.currency), startX + 368, y + 6, {
            width: 68,
            align: 'right',
          });
        doc
          .font('Helvetica-Bold')
          .fillColor(BRAND_COLORS.deepNavy)
          .text(formatCurrencyAmount(item.lineTotal, input.currency), startX + 440, y + 6, {
            width: 70,
            align: 'right',
          });

        y += rowHeight;
        doc
          .moveTo(startX, y)
          .lineTo(startX + pageWidth, y)
          .strokeColor('#E2E8F0')
          .lineWidth(0.5)
          .stroke();
      });

      y += 14;

      // Ensure space for totals + terms block
      if (y + 210 > doc.page.height - 50) {
        doc.addPage();
        y = 40;
      }

      // Totals Summary Block (Right aligned) + Payment Terms (Left)
      const summaryWidth = 225;
      const summaryX = startX + pageWidth - summaryWidth;
      const termsWidth = pageWidth - summaryWidth - 18;

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('PAYMENT TERMS', startX, y);
      doc
        .fillColor(BRAND_COLORS.typography)
        .font('Helvetica')
        .fontSize(8.5)
        .text(input.paymentTerms, startX, y + 13, { width: termsWidth });

      if (input.notes) {
        doc
          .fillColor(BRAND_COLORS.primaryBlue)
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text('COMMERCIAL NOTES', startX, doc.y + 10, { width: termsWidth });
        doc
          .fillColor(BRAND_COLORS.typography)
          .font('Helvetica')
          .fontSize(8)
          .text(input.notes, startX, doc.y + 3, { width: termsWidth });
      }

      const chargeRows: Array<{ label: string; amount: number; bold?: boolean }> = [
        { label: 'Commodity Subtotal', amount: input.subtotal, bold: true },
        { label: 'Packaging Charges', amount: input.packagingCharges },
        { label: 'Freight Charges', amount: input.freightCharges },
        { label: 'Insurance Charges', amount: input.insuranceCharges },
        ...input.otherCharges.map((ch) => ({ label: ch.label, amount: ch.amount })),
      ];

      let sy = y;
      doc.save();
      doc
        .roundedRect(summaryX, sy, summaryWidth, chargeRows.length * 18 + 38, 4)
        .fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.restore();
      sy += 8;

      for (const row of chargeRows) {
        doc
          .font(row.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(8.5)
          .fillColor(BRAND_COLORS.typography)
          .text(row.label, summaryX + 10, sy, { width: 120 });
        doc
          .font(row.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fillColor(BRAND_COLORS.deepNavy)
          .text(formatCurrencyAmount(row.amount, input.currency), summaryX + 125, sy, {
            width: 90,
            align: 'right',
          });
        sy += 18;
      }

      doc.save();
      doc.rect(summaryX, sy, summaryWidth, 26).fill(BRAND_COLORS.deepNavy);
      doc.restore();
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor(BRAND_COLORS.lightGold)
        .text('TOTAL OFFER VALUE', summaryX + 10, sy + 7, { width: 115 });
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#FFFFFF')
        .text(formatCurrencyAmount(input.totalAmount, input.currency), summaryX + 120, sy + 7, {
          width: 95,
          align: 'right',
        });

      const afterBlocksY = Math.max(doc.y + 18, sy + 42);
      const tcText =
        input.termsAndConditions?.trim() ||
        '1. All agricultural commodity weights are subject to customary moisture tolerances stated above.\n2. Dispatch schedule and vessel booking commence upon advance remittance / L/C confirmation in accordance with agreed Payment Terms.\n3. Pre-shipment inspection (SGS / Intertek / Bureau Veritas) available at port of loading upon buyer request.';

      let tcY = afterBlocksY;
      if (tcY + 85 > doc.page.height - 50) {
        doc.addPage();
        tcY = 40;
      }

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('TERMS & CONDITIONS', startX, tcY);
      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(8)
        .text(tcText, startX, tcY + 13, { width: pageWidth });

      drawPdfFooter(doc, brand, startX, pageWidth);

      doc.end();
    });
  }
}
