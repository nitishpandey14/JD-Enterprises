import PDFDocument from 'pdfkit';
import {
  BRAND_COLORS,
  PURCHASE_ORDER_STATUS_LABELS,
  type CurrencyCode,
  type PurchaseOrderStatus,
  type SupplierQuotationItemDto,
} from '@jd/shared';
import type { StorageService } from './storage.service.js';
import { formatCurrencyAmount } from '../utils/quotation-calculator.js';
import {
  drawPdfBrandHeader,
  drawPdfFooter,
  resolvePdfBrandContext,
} from './pdf-brand.js';

export interface PurchaseOrderPdfRenderInput {
  poNumber: string;
  revisionNumber: number;
  status: PurchaseOrderStatus;
  issuedDate: Date;
  expectedDeliveryDate?: Date | null;
  supplier: {
    supplierCode: string;
    companyName: string;
    location: string;
    state: string;
    country: string;
    email?: string;
    phone?: string;
    verifiedStatus: string;
  };
  items: SupplierQuotationItemDto[];
  currency: CurrencyCode;
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  otherCharges: Array<{ label: string; amount: number }>;
  totalAmount: number;
  totalPaid: number;
  outstandingAmount: number;
  deliveryTerms: string;
  paymentTerms: string;
  notes?: string;
}

export class PurchaseOrderPdfService {
  constructor(private readonly storage?: StorageService) {}

  async generatePoPdf(input: PurchaseOrderPdfRenderInput): Promise<Buffer> {
    const brand = await resolvePdfBrandContext(this.storage);

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        info: {
          Title: `Purchase Order ${input.poNumber} (Rev ${input.revisionNumber})`,
          Author: brand.companyName,
          Subject: `Procurement PO for ${input.supplier.companyName}`,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const metaBits = [
        `Date: ${input.issuedDate.toISOString().slice(0, 10)}`,
        input.expectedDeliveryDate
          ? `Expected Delivery: ${input.expectedDeliveryDate.toISOString().slice(0, 10)}`
          : null,
        `Status: ${PURCHASE_ORDER_STATUS_LABELS[input.status] ?? input.status}`,
      ].filter(Boolean);

      const { startX, pageWidth } = drawPdfBrandHeader({
        doc,
        brand,
        title: 'PURCHASE ORDER',
        subtitle: `${input.poNumber}  |  REV #${input.revisionNumber}`,
        metaLine: metaBits.join('  •  '),
      });

      let y = 116;
      const colGap = 16;
      const colWidth = (pageWidth - colGap) / 2;

      doc.save();
      doc.roundedRect(startX, y, colWidth, 94, 4).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc
        .roundedRect(startX + colWidth + colGap, y, colWidth, 94, 4)
        .fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.restore();

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('BUYER (PROCURING ENTITY)', startX + 10, y + 10);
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
        doc
          .fillColor('#475569')
          .fontSize(7.5)
          .text(
            brand.verifiedCredentials
              .slice(0, 2)
              .map((c) => `${c.label}: ${c.value}`)
              .join('  |  '),
            startX + 10,
            y + 76,
            { width: colWidth - 20 },
          );
      }

      const supX = startX + colWidth + colGap;
      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('VENDOR / SUPPLIER', supX + 10, y + 10);
      doc
        .fillColor(BRAND_COLORS.deepNavy)
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(input.supplier.companyName, supX + 10, y + 23, { width: colWidth - 20 });
      doc
        .fillColor(BRAND_COLORS.typography)
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          `${input.supplier.location}, ${input.supplier.state}, ${input.supplier.country}`,
          supX + 10,
          y + 38,
          { width: colWidth - 20 },
        )
        .text(`Email: ${input.supplier.email || '—'}`, supX + 10, y + 51, {
          width: colWidth - 20,
        })
        .text(`Phone: ${input.supplier.phone || '—'}`, supX + 10, y + 63, {
          width: colWidth - 20,
        })
        .fillColor('#475569')
        .fontSize(7.5)
        .text(
          `Code: ${input.supplier.supplierCode}  •  Verification: ${input.supplier.verifiedStatus.toUpperCase()}`,
          supX + 10,
          y + 76,
          { width: colWidth - 20 },
        );

      y += 108;

      const drawHeader = (topY: number) => {
        doc.save();
        doc.rect(startX, topY, pageWidth, 24).fill(BRAND_COLORS.deepNavy);
        doc.restore();
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
        doc.text('#', startX + 6, topY + 8, { width: 18 });
        doc.text('COMMODITY & GRADE / SPECS', startX + 26, topY + 8, { width: 188 });
        doc.text('PACKAGING', startX + 218, topY + 8, { width: 88 });
        doc.text('QTY', startX + 310, topY + 8, { width: 54, align: 'right' });
        doc.text('UNIT COST', startX + 368, topY + 8, { width: 68, align: 'right' });
        doc.text('LINE TOTAL', startX + 440, topY + 8, { width: 70, align: 'right' });
        return topY + 26;
      };

      y = drawHeader(y);

      input.items.forEach((item, idx) => {
        const title = `${item.productName} — ${item.grade}`;
        const block = item.specifications ? `${title}\n${item.specifications}` : title;
        const h = doc.heightOfString(block, { width: 188, fontSize: 8.5 } as object);
        const rowH = Math.max(28, h + 12);

        if (y + rowH > doc.page.height - 190) {
          doc.addPage();
          y = drawHeader(40);
        }

        if (idx % 2 === 1) {
          doc.save();
          doc.rect(startX, y, pageWidth, rowH).fill('#F8FAFC');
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
          .text(title, startX + 26, y + 6, { width: 188 });
        if (item.specifications) {
          doc
            .font('Helvetica')
            .fontSize(7.5)
            .fillColor('#475569')
            .text(item.specifications, startX + 26, doc.y + 1, { width: 188 });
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

        y += rowH;
        doc
          .moveTo(startX, y)
          .lineTo(startX + pageWidth, y)
          .strokeColor('#E2E8F0')
          .lineWidth(0.5)
          .stroke();
      });

      y += 14;
      if (y + 200 > doc.page.height - 50) {
        doc.addPage();
        y = 40;
      }

      const summaryW = 228;
      const summaryX = startX + pageWidth - summaryW;
      const leftW = pageWidth - summaryW - 18;

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('DELIVERY & LOGISTICS TERMS', startX, y);
      doc
        .fillColor(BRAND_COLORS.typography)
        .font('Helvetica')
        .fontSize(8.5)
        .text(input.deliveryTerms, startX, y + 13, { width: leftW });

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('PAYMENT TERMS', startX, doc.y + 10, { width: leftW });
      doc
        .fillColor(BRAND_COLORS.typography)
        .font('Helvetica')
        .fontSize(8.5)
        .text(input.paymentTerms, startX, doc.y + 3, { width: leftW });

      if (input.notes) {
        doc
          .fillColor(BRAND_COLORS.primaryBlue)
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text('PROCUREMENT INSTRUCTIONS', startX, doc.y + 10, { width: leftW });
        doc
          .fillColor(BRAND_COLORS.typography)
          .font('Helvetica')
          .fontSize(8)
          .text(input.notes, startX, doc.y + 3, { width: leftW });
      }

      const rows: Array<{ label: string; amount: number; bold?: boolean }> = [
        { label: 'Commodity Subtotal', amount: input.subtotal, bold: true },
        { label: 'Packaging Charges', amount: input.packagingCharges },
        { label: 'Transport / Freight', amount: input.freightCharges },
        ...input.otherCharges.map((c) => ({ label: c.label, amount: c.amount })),
      ];

      let sy = y;
      doc.save();
      doc
        .roundedRect(summaryX, sy, summaryW, rows.length * 18 + 68, 4)
        .fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.restore();
      sy += 8;

      for (const r of rows) {
        doc
          .font(r.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(8.5)
          .fillColor(BRAND_COLORS.typography)
          .text(r.label, summaryX + 10, sy, { width: 120 });
        doc
          .font(r.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fillColor(BRAND_COLORS.deepNavy)
          .text(formatCurrencyAmount(r.amount, input.currency), summaryX + 125, sy, {
            width: 92,
            align: 'right',
          });
        sy += 18;
      }

      doc.save();
      doc.rect(summaryX, sy, summaryW, 24).fill(BRAND_COLORS.deepNavy);
      doc.restore();
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor(BRAND_COLORS.lightGold)
        .text('TOTAL PO VALUE', summaryX + 10, sy + 7, { width: 110 });
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#FFFFFF')
        .text(formatCurrencyAmount(input.totalAmount, input.currency), summaryX + 120, sy + 7, {
          width: 97,
          align: 'right',
        });
      sy += 30;

      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#15803D')
        .text('Verified Paid', summaryX + 10, sy, { width: 110 })
        .text(formatCurrencyAmount(input.totalPaid, input.currency), summaryX + 120, sy, {
          width: 97,
          align: 'right',
        });
      sy += 15;
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor(input.outstandingAmount > 0 ? '#B45309' : BRAND_COLORS.deepNavy)
        .text('Balance Payable', summaryX + 10, sy, { width: 110 })
        .text(formatCurrencyAmount(input.outstandingAmount, input.currency), summaryX + 120, sy, {
          width: 97,
          align: 'right',
        });

      drawPdfFooter(doc, brand, startX, pageWidth);
      doc.end();
    });
  }
}
