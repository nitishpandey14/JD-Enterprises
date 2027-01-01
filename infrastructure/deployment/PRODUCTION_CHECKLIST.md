# Production Deployment Pre-Flight Checklist

1. **Secrets & Environment:** Set fresh 64-char random `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and 32-byte hex `MFA_ENCRYPTION_KEY`. Set `COOKIE_SECURE=true` and `NODE_ENV=production`.
2. **Database:** Configure MongoDB Atlas cluster with TLS enforced, IP allowlist restricted to API origin, and least-privilege DB user. Run index sync before accepting traffic.
3. **Storage & Email:** Configure `STORAGE_DRIVER=r2` with dedicated public and private R2 buckets. Configure `EMAIL_DRIVER=resend` with verified sending domain SPF/DKIM/DMARC records.
4. **Credentials Verification:** Confirm GST, IEC, APEDA, and FSSAI entries in CMS remain `verified: false` until official registration certificates are reviewed and verified.
5. **Security Verification:** Confirm `admin` accounts have TOTP MFA enabled and Cloudflare WAF + rate limiting active.
