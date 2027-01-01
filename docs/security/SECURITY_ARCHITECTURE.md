# JD Enterprises — Security Architecture

---

## 1. Threat Model & Core Guarantees

| Asset / Surface | Threat | Controls Implemented |
|---|---|---|
| Admin & Staff Accounts | Credential stuffing, token theft, privilege escalation | `crypto.scrypt` per-user random salt + timing-safe comparison; progressive account lockout (5 failures -> 15 min lock); mandatory TOTP MFA support + step-up verification for sensitive admin actions (role edits, credential verification, document deletion); short-lived JWT access token (`15m`) + rotating refresh token stored as SHA-256 hash in DB (`httpOnly`, `SameSite=Lax`, `Secure` in prod). |
| Buyer Portal Isolation | IDOR / horizontal data exposure across competing buyers | Every `/portal/*` route binds `req.auth.buyerId` from verified JWT claims — **never** from request body/params — and passes `{ _id: id, buyerId: req.auth.buyerId }` to Mongoose queries. |
| Private Export Documents | Unauthenticated enumeration or leaked signed bucket URLs | Private documents stored under `private/` prefix in R2 with public access disabled. Downloads pass strict role/buyer authorization first, then stream or mint 60-second signed URLs. Upload validates extension, MIME type, size limit, and file magic bytes (PDF/JPEG/PNG/WEBP/DOCX/XLSX). |
| Public Website & Forms | Spam, DDoS, XSS, NoSQL injection | Helmet CSP/HSTS/noSniff headers; strict origin CORS; tiered `express-rate-limit` (strict limiter on `/auth/*` and `/public/enquiries`); Zod strict input schemas; recursive `$` and `.` key stripping + Mongoose `sanitizeFilter: true`. |
| Legal Credentials & Trust | Display of unverified compliance claims | Backend serializer explicitly excludes unverified credential entries from all public APIs. |
| Auditability & Secrets | Repudiation, secret leakage in logs/repo | Structured Pino logger redacts `authorization`, `cookie`, `password`, `token`, `secret`; immutable `audit_logs` collection records auth events, role changes, quote revisions, order mutations, document downloads, and CMS publishes; zero hardcoded secrets (`.env.example` only). |

---

## 2. RBAC Permission Model

Permissions follow `resource:action` granularity assigned to Roles:
- `super_admin`: `*` (Full access + staff/role management + credential verification + audit logs; MFA enforced in production)
- `admin`: Products, CMS, Enquiries, Buyers, Quotations, Orders, Suppliers, Shipments, Documents, Finance, Reports
- `website_admin`: Full Website Management (Homepage builder, Pages, Header/Footer/Navigation, Theme & Branding, Publish/Rollback, Media, SEO, FAQs)
- `content_editor`: Draft edits on Pages, Homepage sections, Product content, FAQs, Preview (cannot publish, alter branding, or delete published assets)
- `seo_manager`: SEO metadata, Open Graph images, slugs, sitemap/visibility metadata (cannot alter branding or delete pages)
- `media_manager`: Media Library upload, alt text, folders/tags, replace/delete unused assets (cannot publish pages or edit branding)
- `sales_manager`: Enquiries, Buyers, Quotations, Read Orders/Products
- `operations_manager`: Suppliers, Procurements, Orders, Shipments, Export Documents
- `finance_officer`: Quotations (read), Orders (read), Payments, Financial Reports, Invoices
- `buyer`: Strict self-scoped `portal:*` permissions only (cannot access any `/admin/*` endpoint)

---

## 3. Infrastructure & Cloudflare Security Controls

- **Cloudflare Proxy / SSL:** Full (Strict) TLS between Cloudflare Edge and origin servers.
- **Admin Surface Protection:** Recommend Cloudflare Access / Zero Trust policy on `admin.jdenterprises...` in addition to application-level JWT + MFA.
- **R2 Bucket Isolation:** Separate public media bucket/prefix (cacheable product images) from private trade-document bucket (`private/`, zero public bucket listing, CORS restricted to API/origin).

---

## 4. One-Time Super Admin Bootstrap & Recovery

- **Zero Default Passwords:** No default Super Admin password exists in code, `.env.example`, or Docker configuration.
- **Environment-Only Bootstrap:** When MongoDB has zero `super_admin` accounts, the operator supplies `INITIAL_SUPER_ADMIN_EMAIL` and `INITIAL_SUPER_ADMIN_PASSWORD` (minimum 12 characters with uppercase, lowercase, digit, and special character) via runtime environment variables and either runs `npm run admin:bootstrap` or starts `@jd/backend`.
- **Single-Execution Guard:** Both `bootstrapSuperAdmin()` and backend startup verify whether any `super_admin` user exists in `users` before creating an account; once a Super Admin exists, subsequent runs skip cleanly without overwriting credentials or adding duplicate Super Admins.
- **Mandatory First-Login MFA:** New Super Admin accounts start with `mfaEnabled: false` and must complete TOTP MFA enrollment (`/mfa-setup`) before privileged endpoints unlock.
- **Secure Password Reset:** Use `/forgot-password` -> `/reset-password` (or authenticated `POST /api/v1/auth/change-password`), or run `npm run admin:reset-password` with `ADMIN_RESET_EMAIL` and `ADMIN_NEW_PASSWORD` to rotate credentials out-of-band, revoke all active refresh sessions, and log an audit entry.
