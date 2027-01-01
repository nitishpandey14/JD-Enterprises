import { describe, expect, it } from 'vitest';
import { filterVerifiedCredentials, type BusinessCredential } from '@jd/shared';

describe('filterVerifiedCredentials', () => {
  it('excludes unverified statutory credentials and empty values', () => {
    const input: BusinessCredential[] = [
      { key: 'gst', label: 'GSTIN', value: '23FAKE0000A1Z5', verified: false },
      { key: 'iec', label: 'IEC Code', value: '', verified: true },
      { key: 'apeda', label: 'APEDA RCMC', value: '   ', verified: true },
      {
        key: 'fssai',
        label: 'FSSAI License',
        value: '10022026000123',
        verified: true,
        verifiedAt: '2026-12-25T00:00:00.000Z',
      },
    ];

    const result = filterVerifiedCredentials(input);
    expect(result).toEqual([
      {
        key: 'fssai',
        label: 'FSSAI License',
        value: '10022026000123',
        verifiedAt: '2026-12-25T00:00:00.000Z',
      },
    ]);
  });

  it('returns empty array for null or undefined input', () => {
    expect(filterVerifiedCredentials(null)).toEqual([]);
    expect(filterVerifiedCredentials(undefined)).toEqual([]);
  });
});
