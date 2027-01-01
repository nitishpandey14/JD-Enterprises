import PDFDocument from 'pdfkit';
import {
  BRAND_COLORS,
  ORDER_STATUS_LABELS,
  type CurrencyCode,
  type IncotermCode,
  type OrderChargeLineDto,
  type OrderLineItemDto,
  type OrderStatus,
} from '@jd/shared';
import type { StorageService } from './storage.service.js';
import { formatCurrencyAmount } from '../utils/quotation-calculator.js';
import {
  drawPdfBrandHeader,
  drawPdfFooter,
  resolvePdfBrandContext,
} from './pdf-brand.js';

export interface OrderPdfRenderInput {
  orderNumber: string;
  orderStatus: OrderStatus;
  orderDate: Date;
  expectedDeliveryDate?: Date | null;
  quoteNumber?: string | null;
  acceptedRevisionNumber?: number | null;
  poReference?: string;
  proformaInvoiceRef?: string;
  invoiceReference?: string;
  buyer: {
    companyName: string;
    primaryEmail: string;
    phone?: string;
    country: string;
    city?: string;
    address?: string;
  };
  items: OrderLineItemDto[];
  currency: CurrencyCode;
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: OrderChargeLineDto[];
  chargesTotal: number;
  totalAmount: number;
  totalPaid: number;
  outstandingAmount: number;
  paymentStatus: string;
  incoterm: IncotermCode;
  portOfLoading: string;
  destinationPort: string;
  destinationCountry?: string;
  paymentTerms: string;
  deliveryTerms?: string;
}

export class OrderPdfService {
  constructor(private readonly storage?: StorageService) {}

  async generateOrderConfirmationPdf(input: OrderPdfRenderInput): Promise<Buffer> {
    const brand = await resolvePdfBrandContext(this.storage);

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        info: {
          Title: `Export Order Confirmation ${input.orderNumber}`,
          Author: brand.companyName,
          Subject: `Export Order for ${input.buyer.companyName}`,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const statusLabel = ORDER_STATUS_LABELS[input.orderStatus] ?? input.orderStatus;
      const metaBits = [
        `Order Date: ${input.orderDate.toISOString().slice(0, 10)}`,
        input.expectedDeliveryDate
          ? `Est. Delivery: ${input.expectedDeliveryDate.toISOString().slice(0, 10)}`
          : null,
        `Status: ${statusLabel}`,
      ].filter(Boolean);

      const { startX, pageWidth } = drawPdfBrandHeader({
        doc,
        brand,
        title: 'ORDER CONFIRMATION',
        subtitle: input.quoteNumber
          ? `${input.orderNumber}  |  REF: ${input.quoteNumber} (REV #${input.acceptedRevisionNumber ?? 1})`
          : input.orderNumber,
        metaLine: metaBits.join('  •  '),
      });

      let y = 116;
      const colGap = 16;
      const colWidth = (pageWidth - colGap) / 2;

      doc.save();
      doc.roundedRect(startX, y, colWidth, 98, 4).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc
        .roundedRect(startX + colWidth + colGap, y, colWidth, 98, 4)
        .fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.restore();

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('EXPORTER (SELLER)', startX + 10, y + 10);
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
          .text(credLine, startX + 10, y + 78, { width: colWidth - 20 });
      }

      const buyerBoxX = startX + colWidth + colGap;
      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('CONSIGNEE / BUYER', buyerBoxX + 10, y + 10);
      doc
        .fillColor(BRAND_COLORS.deepNavy)
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(input.buyer.companyName, buyerBoxX + 10, y + 23, { width: colWidth - 20 });

      const buyerLocationParts = [
        input.buyer.address,
        input.buyer.city,
        input.destinationCountry || input.buyer.country,
      ]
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

      const commercialRefs = [
        input.poReference ? `PO#: ${input.poReference}` : null,
        input.proformaInvoiceRef ? `PI#: ${input.proformaInvoiceRef}` : null,
        input.invoiceReference ? `INV#: ${input.invoiceReference}` : null,
      ].filter(Boolean);
      if (commercialRefs.length > 0) {
        doc
          .fillColor('#475569')
          .fontSize(7.5)
          .text(commercialRefs.join('  •  '), buyerBoxX + 10, y + 78, { width: colWidth - 20 });
      }

      y += 112;

      doc.save();
      doc.roundedRect(startX, y, pageWidth, 40, 4).fill('#EFF5FA');
      doc.restore();
      const metaCol = pageWidth / 4;
      const metaItems = [
        { k: 'INCOTERMS', v: input.incoterm },
        { k: 'PORT OF LOADING', v: input.portOfLoading },
        { k: 'DESTINATION PORT', v: input.destinationPort },
        { k: 'PAYMENT STATUS', v: `${input.paymentStatus.toUpperCase()} (${input.currency})` },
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
          .fontSize(8.5)
          .text(m.v, mx, y + 18, { width: metaCol - 12 });
      });

      y += 54;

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

        if (y + rowHeight > doc.page.height - 200) {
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
      if (y + 225 > doc.page.height - 50) {
        doc.addPage();
        y = 40;
      }

      const summaryWidth = 232;
      const summaryX = startX + pageWidth - summaryWidth;
      const termsWidth = pageWidth - summaryWidth - 18;

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('AGREED PAYMENT TERMS', startX, y);
      doc
        .fillColor(BRAND_COLORS.typography)
        .font('Helvetica')
        .fontSize(8.5)
        .text(input.paymentTerms, startX, y + 13, { width: termsWidth });

      if (input.deliveryTerms) {
        doc
          .fillColor(BRAND_COLORS.primaryBlue)
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text('DELIVERY & DISPATCH TERMS', startX, doc.y + 10, { width: termsWidth });
        doc
          .fillColor(BRAND_COLORS.typography)
          .font('Helvetica')
          .fontSize(8)
          .text(input.deliveryTerms, startX, doc.y + 3, { width: termsWidth });
      }

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('IMMUTABLE COMMERCIAL SNAPSHOT', startX, doc.y + 10, { width: termsWidth });
      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(7.5)
        .text(
          input.quoteNumber
            ? `Locked from accepted quotation ${input.quoteNumber} (Rev #${input.acceptedRevisionNumber ?? 1}). Subsequent catalog or quotation updates do not alter this contract snapshot.`
            : 'Locked order commercial snapshot recorded at creation.',
          startX,
          doc.y + 3,
          { width: termsWidth },
        );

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
        .roundedRect(summaryX, sy, summaryWidth, chargeRows.length * 18 + 74, 4)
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
            width: 96,
            align: 'right',
          });
        sy += 18;
      }

      doc.save();
      doc.rect(summaryX, sy, summaryWidth, 24).fill(BRAND_COLORS.deepNavy);
      doc.restore();
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor(BRAND_COLORS.lightGold)
        .text('ORDER TOTAL', summaryX + 10, sy + 7, { width: 110 });
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#FFFFFF')
        .text(formatCurrencyAmount(input.totalAmount, input.currency), summaryX + 120, sy + 7, {
          width: 101,
          align: 'right',
        });
      sy += 30;

      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#15803D')
        .text('Verified Paid', summaryX + 10, sy, { width: 110 })
        .text(formatCurrencyAmount(input.totalPaid, input.currency), summaryX + 120, sy, {
          width: 101,
          align: 'right',
        });
      sy += 15;
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor(input.outstandingAmount > 0 ? '#B45309' : BRAND_COLORS.deepNavy)
        .text('Outstanding Balance', summaryX + 10, sy, { width: 110 })
        .text(formatCurrencyAmount(input.outstandingAmount, input.currency), summaryX + 120, sy, {
          width: 101,
          align: 'right',
        });

      drawPdfFooter(doc, brand, startX, pageWidth);
      doc.end();
    });
  }
}
