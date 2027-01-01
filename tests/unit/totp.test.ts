import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '@jd/database';
import {
  buildOtpAuthUri,
  decryptMfaSecret,
  encodeBase32,
  encryptMfaSecret,
  generateQrDataUrl,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  matchRecoveryCode,
  verifyTotpCode,
} from '../../apps/backend/src/utils/totp.js';

describe('Phase 4 TOTP MFA, Encryption, Recovery Codes & Bcrypt', () => {
  it('hashes and verifies passwords using bcrypt cost 12', async () => {
    const hash = await hashPassword('StrongAdmin!2026');
    expect(hash.startsWith('$2b$12$') || hash.startsWith('$2a$12$')).toBe(true);
    expect(await verifyPassword('StrongAdmin!2026', hash)).toBe(true);
    expect(await verifyPassword('WrongPass!2026', hash)).toBe(false);
  });

  it('generates valid Base32 TOTP secrets, QR codes, and verifies RFC 6238 tokens', async () => {
    const secret = generateTotpSecret();
    expect(secret.length).toBeGreaterThanOrEqual(32);

    const now = 1735128000000;
    const code = generateTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, 1, now)).toBe(true);
    expect(verifyTotpCode(secret, code, 1, now + 29_000)).toBe(true);
    expect(verifyTotpCode(secret, code, 0, now + 60_000)).toBe(false);

    const uri = buildOtpAuthUri('admin@jdenterprises.com', secret);
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain(`secret=${secret}`);

    const qr = await generateQrDataUrl(uri);
    expect(qr.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('encrypts MFA secrets with AES-256-GCM and rejects tampering', () => {
    const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const secret = encodeBase32(Buffer.from('12345678901234567890'));
    const enc1 = encryptMfaSecret(secret, key);
    const enc2 = encryptMfaSecret(secret, key);

    expect(enc1).not.toBe(enc2);
    expect(decryptMfaSecret(enc1, key)).toBe(secret);

    const tampered = `${enc1.slice(0, -2)}ff`;
    expect(() => decryptMfaSecret(tampered, key)).toThrow();
  });

  it('generates 10 formatted recovery codes stored as bcrypt hashes', async () => {
    const { plainCodes, hashedCodes } = await generateRecoveryCodes(10);
    expect(plainCodes.length).toBe(10);
    expect(hashedCodes.length).toBe(10);
    expect(plainCodes[0]).toMatch(/^[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);
    expect(hashedCodes[0]).not.toBe(plainCodes[0]);

    const idx = await matchRecoveryCode(plainCodes[3]!.toLowerCase(), hashedCodes);
    expect(idx).toBe(3);
    expect(await matchRecoveryCode('0000-0000-0000', hashedCodes)).toBe(-1);
  });
});
