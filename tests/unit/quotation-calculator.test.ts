import { describe, expect, it } from 'vitest';
import {
  calculateQuotationTotals,
  compareQuotationRevisions,
  formatCurrencyAmount,
} from '../../apps/backend/src/utils/quotation-calculator.js';
import { QuotationPdfService } from '../../apps/backend/src/services/quotation-pdf.service.js';

describe('Phase 7 Unit Tests: Server Quotation Calculator, Revision Diff & PDFKit Binary', () => {
  it('computes multi-line totals, rounding, and commercial charges accurately', () => {
    const calc = calculateQuotationTotals({
      items: [
        {
          productId: null,
          productName: '1121 Steam Basmati Rice',
          grade: 'Export Grade A',
          specifications: 'Moisture max 12.5%',
          packaging: '25 kg PP Woven Bags',
          quantity: 25.5,
          unit: 'MT',
          unitPrice: 1120.456,
        },
        {
          productId: null,
          productName: 'Non-GMO Yellow Soybean',
          grade: 'Food Grade',
          packaging: '50 kg Jute Bags',
          quantity: 50,
          unit: 'MT',
          unitPrice: 615.2,
        },
      ],
      packagingCharges: 450.25,
      freightCharges: 1850,
      insuranceCharges: 210.75,
      otherCharges: [
        { label: 'SGS Inspection', amount: 300 },
        { label: 'Phytosanitary Cert', amount: 75.5 },
      ],
    });

    // Item 1 unitPrice rounded to 1120.46; 25.5 * 1120.46 = 28571.73
    expect(calc.items[0]!.unitPrice).toBe(1120.46);
    expect(calc.items[0]!.lineTotal).toBe(28571.73);
    // Item 2: 50 * 615.2 = 30760
    expect(calc.items[1]!.lineTotal).toBe(30760);
    expect(calc.subtotal).toBe(59331.73);
    expect(calc.chargesTotal).toBe(2886.5);
    expect(calc.totalAmount).toBe(62218.23);
    expect(formatCurrencyAmount(calc.totalAmount, 'USD')).toBe('USD 62,218.23');
  });

  it('detects field-level and item-level changes across quotation revisions cleanly', () => {
    const rev1 = {
      revisionNumber: 1,
      items: [
        {
          productId: null,
          productName: '1121 Steam Basmati Rice',
          grade: 'Grade A',
          packaging: '25 kg PP',
          quantity: 25,
          unit: 'MT',
          unitPrice: 1100,
          lineTotal: 27500,
        },
      ],
      subtotal: 27500,
      packagingCharges: 200,
      freightCharges: 1200,
      insuranceCharges: 100,
      otherCharges: [],
      chargesTotal: 1500,
      totalAmount: 29000,
      currency: 'USD' as const,
      incoterm: 'CIF' as const,
      portOfLoading: 'Mundra Port',
      destinationPort: 'Jebel Ali',
      paymentTerms: '30% Advance, 70% BL',
      validUntil: '2026-12-31T00:00:00.000Z',
      statusAtSnapshot: 'sent' as const,
      revisedBy: 'user1',
      revisedByName: 'Admin',
      revisedAt: '2026-12-01T00:00:00.000Z',
    };

    const rev2 = {
      ...rev1,
      revisionNumber: 2,
      freightCharges: 1050,
      chargesTotal: 1350,
      totalAmount: 34850,
      subtotal: 33500,
      items: [
        {
          ...rev1.items[0]!,
          unitPrice: 1080,
          lineTotal: 27000,
        },
        {
          productId: null,
          productName: 'Non-GMO Soybean',
          grade: 'Food Grade',
          packaging: '50 kg PP',
          quantity: 10,
          unit: 'MT',
          unitPrice: 650,
          lineTotal: 6500,
        },
      ],
      statusAtSnapshot: 'revised' as const,
    };

    const diff = compareQuotationRevisions(rev1, rev2);
    expect(diff.fromRevisionNumber).toBe(1);
    expect(diff.toRevisionNumber).toBe(2);
    expect(diff.changes.some((c) => c.field === 'freightCharges')).toBe(true);
    expect(diff.changes.some((c) => c.field === 'totalAmount')).toBe(true);
    expect(diff.itemChanges.find((i) => i.productName === '1121 Steam Basmati Rice')?.changeType).toBe(
      'modified',
    );
    expect(diff.itemChanges.find((i) => i.productName === 'Non-GMO Soybean')?.changeType).toBe(
      'added',
    );
  });

  it('generates a valid multi-section binary PDF document using PDFKit without fabricated credentials', async () => {
    const pdfService = new QuotationPdfService();
    const buf = await pdfService.generateQuotationPdf({
      quoteNumber: 'JDE-QT-2026-0001',
      revisionNumber: 1,
      status: 'sent',
      issuedAt: new Date('2026-12-25T10:00:00.000Z'),
      validUntil: new Date('2027-01-15T23:59:59.000Z'),
      rfqNumber: 'JDE-RFQ-2026-0001',
      buyer: {
        companyName: 'Al Noor Imports LLC',
        primaryEmail: 'trade@alnoor.ae',
        country: 'UAE',
        city: 'Dubai',
      },
      items: [
        {
          productId: null,
          productName: '1121 Steam Basmati Rice',
          grade: 'Export Grade A',
          specifications: 'Max moisture 12.5%',
          packaging: '25 kg PP Woven Bags',
          quantity: 50,
          unit: 'MT',
          unitPrice: 1125,
          lineTotal: 56250,
        },
      ],
      currency: 'USD',
      subtotal: 56250,
      packagingCharges: 350,
      freightCharges: 2400,
      insuranceCharges: 180,
      otherCharges: [{ label: 'SGS Inspection', amount: 250 }],
      chargesTotal: 3180,
      totalAmount: 59430,
      incoterm: 'CIF',
      portOfLoading: 'Mundra Port, India',
      destinationPort: 'Jebel Ali',
      paymentTerms: '30% Advance TT, 70% Against Copy BL',
      notes: 'Custom private label stitching available.',
    });

    expect(Buffer.isBuffer(buf)).toBe(true);
    expect(buf.subarray(0, 7).toString('utf8')).toMatch(/^%PDF-1\./);
    expect(buf.length).toBeGreaterThan(2000);
    // Must not invent placeholder registration numbers
    const textDump = buf.toString('latin1');
    expect(textDump).not.toContain('APEDA-DEMO');
    expect(textDump).not.toContain('GSTIN-FAKE');
  });
});
