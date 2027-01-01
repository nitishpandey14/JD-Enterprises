import { describe, expect, it } from 'vitest';
import { loginSchema, productUpsertSchema, publicEnquirySchema } from '@jd/validators';

describe('Zod validators', () => {
  it('accepts valid international buyer enquiry', () => {
    const parsed = publicEnquirySchema.safeParse({
      type: 'rfq',
      companyName: 'Gulf Grain Trading LLC',
      contactName: 'Tariq Al Mansoori',
      email: 'Buyer@GulfGrain.ae',
      phone: '+971 50 123 4567',
      country: 'UAE',
      productInterest: '1121 Basmati Rice',
      quantity: '50 MT',
      preferredIncoterm: 'CIF',
      destinationPort: 'Jebel Ali',
      message: 'Please share CIF Jebel Ali quotation for 50 MT in 25kg PP bags.',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe('buyer@gulfgrain.ae');
    }
  });

  it('rejects enquiry with invalid email or short message', () => {
    const parsed = publicEnquirySchema.safeParse({
      companyName: 'Test Co',
      contactName: 'A',
      email: 'not-an-email',
      phone: '123',
      country: 'UAE',
      productInterest: 'Soybean',
      message: 'Hi',
    });

    expect(parsed.success).toBe(false);
  });

  it('enforces 6-digit MFA code format when supplied on login', () => {
    expect(
      loginSchema.safeParse({
        email: 'admin@jdenterprises.local',
        password: 'StrongPassword123',
        totpCode: '123456',
      }).success,
    ).toBe(true);

    expect(
      loginSchema.safeParse({
        email: 'admin@jdenterprises.local',
        password: 'StrongPassword123',
        totpCode: 'abc',
      }).success,
    ).toBe(false);
  });

  it('validates product slug and MOQ rules', () => {
    const valid = productUpsertSchema.safeParse({
      name: '1121 Steam Basmati Rice',
      slug: '1121-steam-basmati-rice',
      categorySlug: 'rice',
      shortDescription: 'Extra-long grain Basmati rice sourced from Indian mills.',
      description: 'Export-grade 1121 Steam Basmati Rice with strict moisture and broken-grain controls.',
      origin: 'Madhya Pradesh / Punjab, India',
      grades: ['Grade A Export'],
      specifications: [{ key: 'Moisture', value: '12.5 max', unit: '%' }],
      packagingOptions: ['25kg PP Bag', '50kg Jute Bag'],
      moq: { quantity: 25, unit: 'MT' },
      status: 'draft',
    });
    expect(valid.success).toBe(true);
  });
});
