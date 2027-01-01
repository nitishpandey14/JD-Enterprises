import PDFDocument from 'pdfkit';
import {
  BRAND_COLORS,
  type CurrencyCode,
  type IncotermCode,
  type OrderChargeLineDto,
  type OrderLineItemDto,
} from '@jd/shared';
import type { StorageService } from './storage.service.js';
import { formatCurrencyAmount } from '../utils/quotation-calculator.js';
import {
  drawPdfBrandHeader,
  drawPdfFooter,
  resolvePdfBrandContext,
} from './pdf-brand.js';

export interface ExportDocumentPdfInput {
  docNumber: string;
  issueDate: Date;
  shipmentNumber: string;
  orderNumber: string;
  quoteNumber?: string | null;
  poReference?: string;
  incoterm: IncotermCode;
  portOfLoading: string;
  destinationPort: string;
  destinationCountry?: string;
  shippingLine?: string;
  vesselName?: string;
  voyageNumber?: string;
  bookingReference?: string;
  containerType?: string;
  containerNumbers: string[];
  sealNumbers: string[];
  billOfLadingNumber?: string;
  buyer: {
    companyName: string;
    primaryEmail: string;
    phone?: string;
    country: string;
    city?: string;
    address?: string;
  };
  consigneeName?: string;
  consigneeAddress?: string;
  notifyParty?: string;
  hsCode?: string;
  marksAndNumbers?: string;
  specialInstructions?: string;
  items: OrderLineItemDto[];
  currency: CurrencyCode;
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: OrderChargeLineDto[];
  totalAmount: number;
  paymentTerms: string;
  deliveryTerms?: string;
  packagesCount: number;
  netWeightKg: number;
  grossWeightKg: number;
}

export class ExportDocPdfService {
  constructor(private readonly storage?: StorageService) {}

  async generateCommercialInvoicePdf(input: ExportDocumentPdfInput): Promise<Buffer> {
    const brand = await resolvePdfBrandContext(this.storage);

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        info: {
          Title: `Commercial Invoice ${input.docNumber}`,
          Author: brand.companyName,
          Subject: `Export Commercial Invoice for ${input.orderNumber}`,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const { startX, pageWidth } = drawPdfBrandHeader({
        doc,
        brand,
        title: 'COMMERCIAL INVOICE',
        subtitle: `INV#: ${input.docNumber}`,
        metaLine: [
          `Date: ${input.issueDate.toISOString().slice(0, 10)}`,
          `Order: ${input.orderNumber}`,
          `Shipment: ${input.shipmentNumber}`,
        ].join('  •  '),
      });

      let y = 114;
      const colGap = 14;
      const colW = (pageWidth - colGap) / 2;

      doc.save();
      doc.roundedRect(startX, y, colW, 104, 4).fillAndStroke('#F4F9FF', BRAND_COLORS.border);
      doc
        .roundedRect(startX + colW + colGap, y, colW, 104, 4)
        .fillAndStroke('#F4F9FF', BRAND_COLORS.border);
      doc.restore();

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('EXPORTER / SHIPPER', startX + 10, y + 10);
      doc
        .fillColor(BRAND_COLORS.deepBlue)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(brand.companyName, startX + 10, y + 23);
      doc
        .fillColor(BRAND_COLORS.mainText)
        .font('Helvetica')
        .fontSize(8.5)
        .text(brand.location, startX + 10, y + 37, { width: colW - 20 })
        .text(`Email: ${brand.email}  |  Tel: ${brand.phone}`, startX + 10, y + 51, {
          width: colW - 20,
        });
      if (brand.verifiedCredentials.length > 0) {
        doc
          .fillColor(BRAND_COLORS.secondaryText)
          .fontSize(7.5)
          .text(
            brand.verifiedCredentials
              .slice(0, 2)
              .map((c) => `${c.label}: ${c.value}`)
              .join('  |  '),
            startX + 10,
            y + 72,
            { width: colW - 20 },
          );
      }

      const rightX = startX + colW + colGap;
      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('CONSIGNEE / BUYER', rightX + 10, y + 10);
      doc
        .fillColor(BRAND_COLORS.deepBlue)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(input.consigneeName || input.buyer.companyName, rightX + 10, y + 23, {
          width: colW - 20,
        });
      const consigneeLoc =
        input.consigneeAddress ||
        [input.buyer.address, input.buyer.city, input.destinationCountry || input.buyer.country]
          .filter(Boolean)
          .join(', ') ||
        input.buyer.country;
      doc
        .fillColor(BRAND_COLORS.mainText)
        .font('Helvetica')
        .fontSize(8.5)
        .text(consigneeLoc, rightX + 10, y + 37, { width: colW - 20 })
        .text(`Notify: ${input.notifyParty || input.buyer.companyName}`, rightX + 10, y + 57, {
          width: colW - 20,
        })
        .text(
          [
            input.poReference ? `Buyer PO: ${input.poReference}` : null,
            input.quoteNumber ? `Quote Ref: ${input.quoteNumber}` : null,
          ]
            .filter(Boolean)
            .join('  •  ') || `Email: ${input.buyer.primaryEmail}`,
          rightX + 10,
          y + 76,
          { width: colW - 20 },
        );

      y += 116;

      doc.save();
      doc.roundedRect(startX, y, pageWidth, 42, 4).fill(BRAND_COLORS.iceBlue);
      doc.restore();
      const stripCols = [
        { k: 'PORT OF LOADING', v: input.portOfLoading },
        { k: 'PORT OF DISCHARGE', v: input.destinationPort },
        { k: 'INCOTERMS & CCY', v: `${input.incoterm} (${input.currency})` },
        {
          k: 'VESSEL / B/L',
          v: [input.vesselName, input.billOfLadingNumber].filter(Boolean).join(' • ') || 'TBA',
        },
      ];
      const sw = pageWidth / 4;
      stripCols.forEach((cell, i) => {
        const cx = startX + 10 + i * sw;
        doc
          .fillColor(BRAND_COLORS.primaryBlue)
          .font('Helvetica-Bold')
          .fontSize(7)
          .text(cell.k, cx, y + 8, { width: sw - 12 });
        doc
          .fillColor(BRAND_COLORS.deepBlue)
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text(cell.v, cx, y + 20, { width: sw - 12 });
      });

      y += 54;

      const drawTableHeader = (topY: number) => {
        doc.save();
        doc.rect(startX, topY, pageWidth, 24).fill(BRAND_COLORS.deepBlue);
        doc.restore();
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
        doc.text('#', startX + 6, topY + 8, { width: 16 });
        doc.text('DESCRIPTION & GRADE', startX + 24, topY + 8, { width: 175 });
        doc.text('HS / PACKING', startX + 204, topY + 8, { width: 92 });
        doc.text('QTY', startX + 300, topY + 8, { width: 58, align: 'right' });
        doc.text('UNIT RATE', startX + 362, topY + 8, { width: 70, align: 'right' });
        doc.text('AMOUNT', startX + 436, topY + 8, { width: 72, align: 'right' });
        return topY + 26;
      };

      y = drawTableHeader(y);

      input.items.forEach((item, idx) => {
        const descText = item.specifications
          ? `${item.productName} (${item.grade})\n${item.specifications}`
          : `${item.productName} (${item.grade})`;
        const h = Math.max(
          28,
          doc.heightOfString(descText, { width: 175, fontSize: 8.5 } as object) + 12,
        );
        if (y + h > doc.page.height - 190) {
          doc.addPage();
          y = drawTableHeader(40);
        }
        if (idx % 2 === 1) {
          doc.save();
          doc.rect(startX, y, pageWidth, h).fill('#F8FBFF');
          doc.restore();
        }
        doc.fillColor(BRAND_COLORS.mainText).font('Helvetica').fontSize(8.5);
        doc.text(String(idx + 1), startX + 6, y + 6, { width: 16 });
        doc.text(descText, startX + 24, y + 6, { width: 175 });
        doc.text(
          input.hsCode ? `HS ${input.hsCode}\n${item.packaging}` : item.packaging,
          startX + 204,
          y + 6,
          { width: 92 },
        );
        doc.text(`${item.quantity} ${item.unit}`, startX + 300, y + 6, {
          width: 58,
          align: 'right',
        });
        doc.text(formatCurrencyAmount(item.unitPrice, input.currency), startX + 362, y + 6, {
          width: 70,
          align: 'right',
        });
        doc.font('Helvetica-Bold');
        doc.text(formatCurrencyAmount(item.lineTotal, input.currency), startX + 436, y + 6, {
          width: 72,
          align: 'right',
        });
        y += h;
      });

      y += 14;
      if (y > doc.page.height - 210) {
        doc.addPage();
        y = 44;
      }

      const summaryX = startX + pageWidth - 220;
      const rows: Array<{ label: string; value: string; bold?: boolean }> = [
        { label: 'FOB / Goods Subtotal', value: formatCurrencyAmount(input.subtotal, input.currency) },
      ];
      if (input.packagingCharges > 0) {
        rows.push({
          label: 'Packaging Charges',
          value: formatCurrencyAmount(input.packagingCharges, input.currency),
        });
      }
      if (input.freightCharges > 0) {
        rows.push({
          label: 'International Freight',
          value: formatCurrencyAmount(input.freightCharges, input.currency),
        });
      }
      if (input.insuranceCharges > 0) {
        rows.push({
          label: 'Marine Insurance',
          value: formatCurrencyAmount(input.insuranceCharges, input.currency),
        });
      }
      for (const ch of input.otherCharges) {
        if (ch.amount > 0) {
          rows.push({ label: ch.label, value: formatCurrencyAmount(ch.amount, input.currency) });
        }
      }
      rows.push({
        label: `INVOICE TOTAL (${input.currency})`,
        value: formatCurrencyAmount(input.totalAmount, input.currency),
        bold: true,
      });

      let sy = y;
      rows.forEach((row) => {
        if (row.bold) {
          doc.save();
          doc.rect(summaryX, sy, 220, 22).fill(BRAND_COLORS.deepBlue);
          doc.restore();
          doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(9);
        } else {
          doc.fillColor(BRAND_COLORS.mainText).font('Helvetica').fontSize(8.5);
        }
        doc.text(row.label, summaryX + 8, sy + 6, { width: 118 });
        doc.text(row.value, summaryX + 128, sy + 6, { width: 84, align: 'right' });
        sy += row.bold ? 24 : 18;
      });

      doc
        .fillColor(BRAND_COLORS.deepBlue)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('COMMERCIAL & SHIPPING DECLARATIONS', startX, y);
      doc
        .fillColor(BRAND_COLORS.mainText)
        .font('Helvetica')
        .fontSize(8)
        .text(`Payment Terms: ${input.paymentTerms}`, startX, y + 14, { width: 270 })
        .text(
          `Containers: ${input.containerNumbers.length > 0 ? input.containerNumbers.join(', ') : 'Assigned prior to loading'}`,
          startX,
          y + 28,
          { width: 270 },
        )
        .text(
          `Packages: ${input.packagesCount}  |  Net Wt: ${input.netWeightKg} kg  |  Gross Wt: ${input.grossWeightKg} kg`,
          startX,
          y + 42,
          { width: 270 },
        )
        .text(
          'Declaration: Goods specified herein are Indian origin commodities packed cleanly for export per agreed order terms.',
          startX,
          y + 62,
          { width: 270 },
        );

      drawPdfFooter(doc, brand, startX, pageWidth);
      doc.end();
    });
  }

  async generatePackingListPdf(input: ExportDocumentPdfInput): Promise<Buffer> {
    const brand = await resolvePdfBrandContext(this.storage);

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        info: {
          Title: `Packing List ${input.docNumber}`,
          Author: brand.companyName,
          Subject: `Export Packing List for ${input.orderNumber}`,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const { startX, pageWidth } = drawPdfBrandHeader({
        doc,
        brand,
        title: 'PACKING LIST',
        subtitle: `PL#: ${input.docNumber}`,
        metaLine: [
          `Date: ${input.issueDate.toISOString().slice(0, 10)}`,
          `Order: ${input.orderNumber}`,
          `Shipment: ${input.shipmentNumber}`,
        ].join('  •  '),
      });

      let y = 114;
      const colGap = 14;
      const colW = (pageWidth - colGap) / 2;

      doc.save();
      doc.roundedRect(startX, y, colW, 92, 4).fillAndStroke('#F4F9FF', BRAND_COLORS.border);
      doc
        .roundedRect(startX + colW + colGap, y, colW, 92, 4)
        .fillAndStroke('#F4F9FF', BRAND_COLORS.border);
      doc.restore();

      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('EXPORTER / PACKER', startX + 10, y + 10);
      doc
        .fillColor(BRAND_COLORS.deepBlue)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(brand.companyName, startX + 10, y + 23);
      doc
        .fillColor(BRAND_COLORS.mainText)
        .font('Helvetica')
        .fontSize(8.5)
        .text(brand.location, startX + 10, y + 37, { width: colW - 20 })
        .text(`Vessel / Voyage: ${input.vesselName || 'TBA'} ${input.voyageNumber || ''}`, startX + 10, y + 55, {
          width: colW - 20,
        })
        .text(
          `Marks & Numbers: ${input.marksAndNumbers || `${brand.companyName.toUpperCase()} / ${input.orderNumber}`}`,
          startX + 10,
          y + 70,
          { width: colW - 20 },
        );

      const rightX = startX + colW + colGap;
      doc
        .fillColor(BRAND_COLORS.primaryBlue)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('CONSIGNEE & CONTAINER ROUTING', rightX + 10, y + 10);
      doc
        .fillColor(BRAND_COLORS.deepBlue)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(input.consigneeName || input.buyer.companyName, rightX + 10, y + 23, {
          width: colW - 20,
        });
      doc
        .fillColor(BRAND_COLORS.mainText)
        .font('Helvetica')
        .fontSize(8.5)
        .text(`POL -> POD: ${input.portOfLoading} -> ${input.destinationPort}`, rightX + 10, y + 40, {
          width: colW - 20,
        })
        .text(
          `Container(s): ${input.containerNumbers.join(', ') || 'Pending Stuffing'}`,
          rightX + 10,
          y + 55,
          { width: colW - 20 },
        )
        .text(`Seal(s): ${input.sealNumbers.join(', ') || 'Pending Seal'}`, rightX + 10, y + 70, {
          width: colW - 20,
        });

      y += 108;

      const drawPlHeader = (topY: number) => {
        doc.save();
        doc.rect(startX, topY, pageWidth, 24).fill(BRAND_COLORS.deepBlue);
        doc.restore();
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
        doc.text('#', startX + 6, topY + 8, { width: 16 });
        doc.text('COMMODITY & PACKAGING SPECIFICATION', startX + 24, topY + 8, { width: 225 });
        doc.text('ORDERED QTY', startX + 255, topY + 8, { width: 70, align: 'right' });
        doc.text('PACKING UNITS', startX + 330, topY + 8, { width: 85, align: 'right' });
        doc.text('EST. SHARE', startX + 422, topY + 8, { width: 86, align: 'right' });
        return topY + 26;
      };

      y = drawPlHeader(y);
      const totalQty = Math.max(
        1,
        input.items.reduce((sum, i) => sum + i.quantity, 0),
      );
      input.items.forEach((item, idx) => {
        const sharePct = Math.round((item.quantity / totalQty) * 100);
        const descText = `${item.productName} — ${item.grade}\nPacking: ${item.packaging}`;
        const h = Math.max(30, doc.heightOfString(descText, { width: 225, fontSize: 8.5 } as object) + 12);
        if (idx % 2 === 1) {
          doc.save();
          doc.rect(startX, y, pageWidth, h).fill('#F8FBFF');
          doc.restore();
        }
        doc.fillColor(BRAND_COLORS.mainText).font('Helvetica').fontSize(8.5);
        doc.text(String(idx + 1), startX + 6, y + 6, { width: 16 });
        doc.text(descText, startX + 24, y + 6, { width: 225 });
        doc.text(`${item.quantity} ${item.unit}`, startX + 255, y + 6, {
          width: 70,
          align: 'right',
        });
        doc.text(item.packaging, startX + 330, y + 6, { width: 85, align: 'right' });
        doc.text(`${sharePct}% lot`, startX + 422, y + 6, { width: 86, align: 'right' });
        y += h;
      });

      y += 18;
      doc.save();
      doc.roundedRect(startX, y, pageWidth, 64, 4).fillAndStroke(BRAND_COLORS.iceBlue, BRAND_COLORS.skyBlue);
      doc.restore();
      const boxCol = pageWidth / 3;
      const metrics = [
        { k: 'TOTAL PACKAGES / BAGS', v: `${input.packagesCount} Units` },
        { k: 'TOTAL NET WEIGHT', v: `${input.netWeightKg.toLocaleString('en-US')} kg` },
        { k: 'TOTAL GROSS WEIGHT', v: `${input.grossWeightKg.toLocaleString('en-US')} kg` },
      ];
      metrics.forEach((m, i) => {
        const mx = startX + 14 + i * boxCol;
        doc
          .fillColor(BRAND_COLORS.primaryBlue)
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .text(m.k, mx, y + 14, { width: boxCol - 20 });
        doc
          .fillColor(BRAND_COLORS.deepBlue)
          .font('Helvetica-Bold')
          .fontSize(13)
          .text(m.v, mx, y + 30, { width: boxCol - 20 });
      });

      drawPdfFooter(doc, brand, startX, pageWidth);
      doc.end();
    });
  }

  async generateShippingInstructionsPdf(input: ExportDocumentPdfInput): Promise<Buffer> {
    const brand = await resolvePdfBrandContext(this.storage);

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        info: {
          Title: `Shipping Instructions ${input.docNumber}`,
          Author: brand.companyName,
          Subject: `Shipping Instructions for ${input.shipmentNumber}`,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const { startX, pageWidth } = drawPdfBrandHeader({
        doc,
        brand,
        title: 'SHIPPING INSTRUCTIONS',
        subtitle: `SI REF: ${input.docNumber}`,
        metaLine: `Date: ${input.issueDate.toISOString().slice(0, 10)}  •  Shipment: ${input.shipmentNumber}`,
      });

      let y = 118;
      const blocks: Array<{ label: string; value: string }> = [
        {
          label: 'SHIPPER / EXPORTER',
          value: `${brand.companyName}, ${brand.location} (${brand.email} / ${brand.phone})`,
        },
        {
          label: 'CONSIGNEE',
          value: `${input.consigneeName || input.buyer.companyName} — ${input.consigneeAddress || input.destinationCountry || input.buyer.country}`,
        },
        {
          label: 'NOTIFY PARTY',
          value: input.notifyParty || `${input.buyer.companyName} (${input.buyer.primaryEmail})`,
        },
        {
          label: 'BOOKING & ROUTING',
          value: `POL: ${input.portOfLoading} | POD: ${input.destinationPort} | Incoterm: ${input.incoterm} | Carrier: ${input.shippingLine || 'TBA'} | Booking: ${input.bookingReference || 'TBA'}`,
        },
        {
          label: 'EQUIPMENT, CONTAINERS & SEALS',
          value: `Type: ${input.containerType || 'Export Container'} | Containers: ${input.containerNumbers.join(', ') || 'TBA'} | Seals: ${input.sealNumbers.join(', ') || 'TBA'}`,
        },
        {
          label: 'CARGO WEIGHTS & PACKAGES',
          value: `Packages: ${input.packagesCount} | Net Weight: ${input.netWeightKg} kg | Gross Weight: ${input.grossWeightKg} kg`,
        },
        {
          label: 'CARGO DESCRIPTION & MARKS',
          value: input.items
            .map((it) => `${it.productName} (${it.grade}) — ${it.quantity} ${it.unit}, ${it.packaging}`)
            .join('\n'),
        },
        {
          label: 'BILL OF LADING & SPECIAL INSTRUCTIONS',
          value:
            input.specialInstructions ||
            'Issue clean shipped-on-board Bill of Lading per documentary instructions. Furnish fumigation & phytosanitary attestation alongside original set.',
        },
      ];

      blocks.forEach((b) => {
        const textH = doc.heightOfString(b.value, { width: pageWidth - 20, fontSize: 8.5 } as object);
        const boxH = Math.max(40, textH + 26);
        if (y + boxH > doc.page.height - 70) {
          doc.addPage();
          y = 44;
        }
        doc.save();
        doc.roundedRect(startX, y, pageWidth, boxH, 4).fillAndStroke('#F4F9FF', BRAND_COLORS.border);
        doc.restore();
        doc
          .fillColor(BRAND_COLORS.primaryBlue)
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .text(b.label, startX + 10, y + 8);
        doc
          .fillColor(BRAND_COLORS.mainText)
          .font('Helvetica')
          .fontSize(8.5)
          .text(b.value, startX + 10, y + 20, { width: pageWidth - 20 });
        y += boxH + 8;
      });

      drawPdfFooter(doc, brand, startX, pageWidth);
      doc.end();
    });
  }
}
