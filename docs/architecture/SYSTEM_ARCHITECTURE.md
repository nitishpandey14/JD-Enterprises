# JD Enterprises — System Architecture Document

**Document Status:** Baseline Architecture (Phase 0 / Planning)  
**Company:** JD Enterprises (Bhopal, Madhya Pradesh, India)  
**Domain:** International Agricultural Commodities Import / Export (Initial focus: Rice & Soybean; Target Markets: India, UAE, Gulf countries, International buyers)

---

## 1. Workspace Inspection Findings

Inspection of `b:\JD Enterprises` confirmed:
- The workspace directory is completely empty (`0` files and `0` subdirectories).
- No prior website code, scaffolds, or legacy implementations exist to migrate or remove.
- **Asset Gap Identified:** No official company logo image or product photography files are currently present in the workspace. Per brand rules, the platform must **not** fabricate or distort an official logo; therefore, the brand system uses a configurable logo asset loader (`brand.logoUrl` via CMS / `packages/ui` static fallback) paired with an explicit non-fabricated placeholder slot until the official logo asset is supplied.
- **Environment Tooling Detected:**
  - Node.js `v24.19.0`, npm `11.17.0`, Git `2.56.0`
  - Docker CLI `29.9.2` (Note: local Docker daemon pipe was unreachable inside the sandboxed terminal; `docker-compose.yml` is retained for Docker execution, MongoDB Atlas is configured as the primary target database via `MONGODB_URI`, and local MongoDB / `mongodb-memory-server` remain supported for local development and deterministic automated integration tests).

---

## 2. Architectural Principles

1. **Multi-Surface Isolation:** Separate Next.js applications for Public Website (`frontend`), Internal Operations (`admin`), and Authenticated Buyers (`portal`), backed by one versioned REST API (`backend`).
2. **Complete Admin Website Management (CMS):** The Admin Panel (`apps/admin`) includes a full 17-submodule Website Management System controlling homepage sections, hero sliders, visual page builder (controlled predefined section templates, zero unrestricted HTML/JS), all 12+ public pages, header/footer/navigation, theme & branding (with JD Enterprises default reset), centralized R2-compatible media library, FAQs, SEO metadata, `Draft -> Preview -> Publish -> Version History` (autosave, unsaved warning, scheduled publish, rollback), and live cache invalidation on `apps/frontend`.
3. **Zero Trust & Buyer Data Isolation:** Public endpoints never expose private documents, draft CMS revisions, internal notes, supplier pricing, or buyer records. Every buyer-portal query enforces `buyerId` ownership scoping at the service and database query layers.
4. **Verifiable Business Credentials Policy:** GST, IEC, APEDA, FSSAI, certifications, export history counters, and supplier partnerships are stored as structured records with `verified: boolean`, `verifiedAt`, and `evidenceDocumentId`. Public views and APIs strictly filter out any credential where `verified !== true`.
5. **Adapter-Driven Infrastructure:** File storage (`StorageProvider`: Cloudflare R2 S3-compatible vs. local encrypted dev storage) and email delivery (`EmailProvider`: Resend REST/SDK vs. console/in-memory sink) are strictly abstracted behind interfaces.
6. **Single Source of Truth Contracts:** Shared TypeScript domain types (`@jd/shared`), Zod validation schemas (`@jd/validators`), UI primitives & tokens (`@jd/ui`), typed API client (`@jd/api-client`), and Mongoose schemas (`@jd/database`) live in monorepo workspace packages.

---

## 3. High-Level System Topology

```mermaid
flowchart TB
    subgraph Clients["Edge / Client Surfaces (Cloudflare Proxy / Pages / Containers)"]
        PUB["apps/frontend (Next.js :3000)\nPublic Export Brand Website"]
        ADM["apps/admin (Next.js :3001)\nOperations & Finance Dashboard"]
        PRT["apps/portal (Next.js :3002)\nAuthenticated Buyer Portal"]
    end

    subgraph Shared["Monorepo Packages"]
        UI["@jd/ui"]
        VAL["@jd/validators"]
        SHD["@jd/shared"]
        CLI["@jd/api-client"]
    end

    subgraph CoreAPI["Backend Core"]
        API["apps/backend (Express + TS :4000)\n/api/v1 REST API"]
        DBPKG["@jd/database\nMongoose Schemas, Indexes, Seeders"]
    end

    subgraph Infra["Data & External Services"]
        MONGO[("MongoDB Atlas (Primary) / Local MongoDB\nCore Trade + CMS Collections")]
        R2[("Cloudflare R2\nPrivate Docs & Public CMS Media")]
        RESEND["Resend Email API\nTransactional & Lifecycle Alerts"]
    end

    PUB --> CLI
    ADM --> CLI
    PRT --> CLI
    PUB --> UI
    ADM --> UI
    PRT --> UI
    CLI --> VAL
    CLI --> API
    API --> VAL
    API --> SHD
    API --> DBPKG
    DBPKG --> MONGO
    API --> R2
    API --> RESEND
```

---

## 4. Complete Monorepo Folder Structure

```text
b:\JD Enterprises\
├── .env.example
├── .gitignore
├── package.json                       # npm workspaces root + turbo scripts
├── turbo.json                         # Turborepo v2 task pipeline
├── tsconfig.base.json                 # Shared strict TypeScript baseline
├── docker-compose.yml                 # MongoDB, backend, frontend, admin, portal, local S3-mock
├── README.md
│
├── apps/
│   ├── frontend/                      # Next.js Public Website (:3000)
│   │   ├── package.json
│   │   ├── next.config.ts
│   │   ├── tailwind.config.ts
│   │   ├── tsconfig.json
│   │   ├── public/
│   │   │   └── assets/                # Official logo slot + agricultural photography
│   │   └── src/
│   │       ├── app/                   # App Router pages (Home, About, Products, Rice, Soybean, Quality, Export Process, Markets, Contact, Quote, Legal)
│   │       ├── components/            # Hero, Showcase, SpecMatrix, QuoteForm, Header, Footer
│   │       └── lib/                   # Server-side API fetchers & SEO metadata builders
│   │
│   ├── admin/                         # Next.js Admin Operations Dashboard (:3001)
│   │   ├── package.json
│   │   ├── next.config.ts
│   │   ├── tailwind.config.ts
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── app/
│   │       │   ├── login/             # Admin login + MFA TOTP verification
│   │       │   └── (dashboard)/       # Protected modules: overview, products, enquiries, buyers, quotations, orders, suppliers, shipments, documents, finance, cms, staff, audit-logs
│   │       ├── components/            # DataTables, Forms, ConfirmDialog, StatusBadges, Charts
│   │       └── lib/                   # Session & permission hooks
│   │
│   ├── portal/                        # Next.js Buyer Portal (:3002)
│   │   ├── package.json
│   │   ├── next.config.ts
│   │   ├── tailwind.config.ts
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── app/
│   │       │   ├── invite/[token]/    # Invitation-based buyer activation
│   │       │   ├── login/             # Buyer authentication
│   │       │   └── (portal)/          # Profile, Catalogue, RFQs, Quotations, Orders, Shipments, Documents, Support, Messages
│   │       └── components/
│   │
│   └── backend/                       # Express + TypeScript REST API (:4000)
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts               # Bootstrap, DB connect, graceful shutdown
│           ├── app.ts                 # Express setup, Helmet, CORS, sanitization, routes, error handler
│           ├── config/                # Env validation (Zod), CORS origins, logger (Pino)
│           ├── middleware/            # auth, rbac, mfaStepUp, validate, rateLimit, upload, errorHandler, auditContext
│           ├── services/              # storage (R2/local), email (Resend/console), pdf (PDFKit), notifications
│           └── modules/
│               ├── auth/
│               ├── users/
│               ├── roles/
│               ├── categories/
│               ├── products/
│               ├── enquiries/
│               ├── buyers/
│               ├── suppliers/
│               ├── quotations/
│               ├── orders/
│               ├── shipments/
│               ├── documents/
│               ├── payments/
│               ├── cms/
│               ├── notifications/
│               ├── reports/
│               └── audit-logs/
│
├── packages/
│   ├── shared/                        # @jd/shared — domain enums, constants, currency/incoterms, types, brand colors, response helpers
│   ├── ui/                            # @jd/ui — Tailwind preset, BrandLogo, Button, Card, Input, Select, Badge, Modal, Toast, Table, States
│   ├── validators/                    # @jd/validators — Zod schemas for API & forms
│   ├── api-client/                    # @jd/api-client — Typed HTTP client with refresh/error normalization
│   └── database/                      # @jd/database — Mongoose connection + models
│       ├── package.json
│       ├── tsconfig.json
│       ├── src/
│       │   └── index.ts
│       ├── schemas/                   # All 16 Mongoose schemas
│       ├── indexes/                   # Index verification & sync script
│       └── seeders/                   # Idempotent dev & reference seeders
│
├── infrastructure/
│   ├── docker/                        # Dockerfiles for backend, frontend, admin, portal + mongo init
│   ├── cloudflare/                    # R2 CORS policy, Workers/Pages config, WAF & Zero Trust admin guidelines
│   └── deployment/                    # Production systemd/container deploy scripts & environment checklists
│
├── docs/
│   ├── architecture/                  # SYSTEM_ARCHITECTURE.md, IMPLEMENTATION_ROADMAP.md
│   ├── api/                           # API_SPECIFICATION.md
│   ├── database/                      # DATABASE_DESIGN.md
│   └── security/                      # SECURITY_ARCHITECTURE.md
│
└── tests/
    ├── unit/                          # Validators, shared helpers, security utilities, pricing/finance math
    ├── integration/                   # Supertest + mongodb-memory-server API/RBAC/isolation tests
    └── e2e/                           # Playwright cross-app user journeys & responsive checks
```

---

## 5. Technology Stack & Compatibility Matrix

| Layer | Technology | Version Target | Rationale |
|---|---|---|---|
| Runtime | Node.js | `24.19.0` (LTS/Current) | Installed environment; native `crypto.scrypt` & `fetch` |
| Monorepo | npm workspaces + Turborepo | `npm 11.x`, `turbo ^2.4.4` | Zero extra package-manager overhead on Windows |
| Web Apps | Next.js + React + TypeScript | `next ^15.2.4`, `react ^19.0.0`, `ts ^5.8.2` | App Router SSR/ISR for SEO on public site; isolated apps for admin/portal |
| Styling | Tailwind CSS | `tailwindcss ^3.4.17` | Stable preset sharing across `@jd/ui` and all 3 Next.js apps |
| Backend API | Express.js + TypeScript | `express ^4.21.2`, `tsx ^4.19.3` | Mature middleware compatibility (Helmet, CORS, Multer, rate-limit) |
| Database | MongoDB + Mongoose | `MongoDB 7/8`, `mongoose ^8.12.1` | Schema validation, compound indexes, Atlas ready |
| Validation | Zod | `zod ^3.24.2` | Shared client/server validation and safe env parsing |
| File Storage | `@aws-sdk/client-s3` + presigner | `^3.750.0` | Native Cloudflare R2 S3-compatible signing + Local adapter |
| Email | Resend API (`resend` / HTTP) | `resend ^4.2.0` | Transactional event delivery + Dev/Test memory sink |
| PDF | `pdfkit` | `^0.16.0` | Pure-JS commercial quotation, invoice, packing list PDFs |
| Testing | Vitest + Supertest + Playwright | `vitest ^3.0.9`, `mongodb-memory-server ^10.1.4` | Fast unit, full-DB integration, and responsive E2E |

---

## 6. Brand Identity & Design System Constraints

| Token | Hex | Usage |
|---|---|---|
| `primary` (Primary Blue) | `#155F91` | Primary CTAs, active states, links, key accents |
| `navy` (Deep Navy) | `#123B5A` | Headers, hero backdrop, footer, table headers, navigation |
| `gold` (Premium Gold) | `#C18A3B` | Export grade highlights, subtle dividers, badges |
| `gold-light` (Light Gold) | `#E6C58E` | Subtle highlights on dark navy surfaces |
| `surface` (Background) | `#F5F7FA` | Page canvas & dashboard background |
| `white` | `#FFFFFF` | Cards, forms, modals, elevated surfaces |
| `ink` (Typography) | `#253746` | Primary readable body & heading text |

- **Strict Rules:** Zero legacy green hues; avoid template-like heavy gradients; subtle CSS transitions only; official logo rendered faithfully without recoloring/distortion once provided.

---

## 7. Dependencies & Key Risks

| ID | Dependency / Risk | Impact | Mitigation Strategy |
|---|---|---|---|
| **R1** | Official company logo not present in empty workspace | High (Brand compliance) | Implement `BrandLogo` with clean CMS-driven `logoUrl` + local `/assets/brand/logo.*` slot + clear non-fabricated fallback wordmark; request official asset from stakeholder. |
| **R2** | Legal credentials (GST, IEC, APEDA, FSSAI) must not be fabricated | High (Compliance / Trust) | Enforce `verified: boolean` flag on all credential records; public API & UI strictly omit unverified items. |
| **R3** | Docker daemon not running / blocked in sandboxed terminal | Medium (Local DB testing) | Provide full `docker-compose.yml` for host Docker runs AND configure `mongodb-memory-server` for zero-dependency automated API/DB integration tests. |
| **R4** | Node.js v24 native addon compilation failures on Windows | Medium (Build stability) | Avoid native C++ addons (`argon2`, `bcrypt`, `canvas`) in favor of Node built-in `crypto.scrypt`, pure-JS `pdfkit`, and `tsx`. |
| **R5** | Express 4 + Read-only `req.query` getters breaking legacy sanitizers | Medium (Security middleware) | Implement custom recursive object key sanitization (`$` prefix / `.` removal) + Zod `.strip()` parsing + Mongoose `sanitizeFilter`. |
| **R6** | Cross-app cookie auth across `localhost:3000/3001/3002` & `:4000` | Medium (Auth UX) | Configure explicit per-origin CORS allowlists, `credentials: 'include'`, `SameSite=Lax` for same-site subdomains in production and explicit `localhost` port handling in dev, plus CSRF double-submit / Origin header verification. |
| **R7** | Private export documents leaking via public URLs | Critical (Data Security) | Store private documents in non-public R2 prefix (`private/`), serve strictly via authorized `/api/v1/documents/:id/download` check generating short-lived (60s) signed R2 URLs or authenticated streams. |
