import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CRM_CONFIG } from '@jd/database';
import { computeLeadScore } from '../../apps/backend/src/modules/crm/crm.service.js';
import {
  buildSafeCsvBuffer,
  buildSafeXlsxBuffer,
} from '../../apps/backend/src/utils/export-builder.js';

describe('Phase 6 Unit Tests: Lead Scoring & Safe CRM Export Builders', () => {
  it('scores high-intent corporate RFQ leads accurately and qualifies at threshold', () => {
    const res = computeLeadScore(
      {
        companyName: 'Al Noor Foodstuff LLC',
        email: 'procurement@alnoorfoods.ae',
        phone: '+971 50 123 4567',
        type: 'rfq',
        source: 'website_rfq',
        quantity: '50 MT (2 x 20ft FCL)',
        destinationPort: 'Jebel Ali',
        preferredIncoterm: 'CIF',
        packagingRequirement: '25 kg PP Woven Bags',
        message:
          'Need 1121 Steam Basmati Rice max 12% moisture with SGS pre-shipment inspection for next month vessel.',
        priority: 'high',
      },
      DEFAULT_CRM_CONFIG.scoringCriteria,
    );

    expect(res.score).toBe(100);
    expect(res.qualifies).toBe(true);
    expect(res.breakdown.length).toBeGreaterThanOrEqual(7);
  });

  it('excludes corporate email bonus for free webmail domains and stays below threshold on minimal info', () => {
    const res = computeLeadScore(
      {
        companyName: 'Local Trader',
        email: 'buyer123@gmail.com',
        phone: '9876543210',
        type: 'general',
        source: 'website_contact',
        message: 'Please send brochure.',
        priority: 'medium',
      },
      DEFAULT_CRM_CONFIG.scoringCriteria,
    );

    expect(res.breakdown.some((b) => b.key === 'work_email')).toBe(false);
    expect(res.score).toBe(DEFAULT_CRM_CONFIG.scoringCriteria.hasPhoneNumber);
    expect(res.qualifies).toBe(false);
  });

  it('generates UTF-8 BOM CSV and neutralizes Excel formula injection characters', () => {
    const csvBuf = buildSafeCsvBuffer(
      ['Reference', 'Company', 'Notes'],
      [
        ['JDE-ENQ-2026-0001', '=CMD("calc")', '+12345'],
        ['JDE-ENQ-2026-0002', 'Gulf "Premium", LLC', '@SUM(A1:A2)'],
      ],
    );

    const text = csvBuf.toString('utf8');
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text).toContain("'=CMD(");
    expect(text).toContain("'+12345");
    expect(text).toContain("'@SUM(A1:A2)");
    expect(text).toContain('"Gulf ""Premium"", LLC"');
  });

  it('generates a valid PKZIP OOXML .xlsx binary with workbook and sheet entries', () => {
    const xlsxBuf = buildSafeXlsxBuffer(
      'Enquiries / 2026',
      ['Ref', 'Company', 'Country'],
      [
        ['JDE-ENQ-2026-0001', '=HYPERLINK("http://evil.test")', 'UAE'],
        ['JDE-ENQ-2026-0002', 'Bhopal Agro Traders', 'India'],
      ],
    );

    // Must start with PK\x03\x04 local file header signature
    expect(xlsxBuf.subarray(0, 4).toString('hex')).toBe('504b0304');
    expect(xlsxBuf.length).toBeGreaterThan(400);

    // Parse local file headers sequentially to verify sheet XML content
    let offset = 0;
    const files: Record<string, string> = {};
    while (offset + 30 < xlsxBuf.length && xlsxBuf.readUInt32LE(offset) === 0x04034b50) {
      const compSize = xlsxBuf.readUInt32LE(offset + 18);
      const nameLen = xlsxBuf.readUInt16LE(offset + 26);
      const extraLen = xlsxBuf.readUInt16LE(offset + 28);
      const nameStart = offset + 30;
      const name = xlsxBuf.subarray(nameStart, nameStart + nameLen).toString('utf8');
      const dataStart = nameStart + nameLen + extraLen;
      const inflated = zlib.inflateRawSync(xlsxBuf.subarray(dataStart, dataStart + compSize));
      files[name] = inflated.toString('utf8');
      offset = dataStart + compSize;
    }

    expect(Object.keys(files)).toEqual(
      expect.arrayContaining([
        '[Content_Types].xml',
        '_rels/.rels',
        'xl/workbook.xml',
        'xl/styles.xml',
        'xl/worksheets/sheet1.xml',
      ]),
    );
    expect(files['xl/worksheets/sheet1.xml']).toContain('&apos;=HYPERLINK(');
    expect(files['xl/worksheets/sheet1.xml']).toContain('Bhopal Agro Traders');
  });
});
