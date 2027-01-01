# JD Enterprises — Export Business Platform

Production-oriented international agricultural commodities export platform for **JD Enterprises** (Bhopal, Madhya Pradesh, India), specializing initially in **Rice** and **Soybean** exports across India, UAE, Gulf countries, and international markets.

## Monorepo Layout

- `apps/frontend` (`:3000`) — Public international export website (Next.js, React, TypeScript, Tailwind CSS)
- `apps/admin` (`:3001`) — Internal operations, CRM, quotations, orders, shipments, finance & CMS dashboard
- `apps/portal` (`:3002`) — Invitation-only buyer portal with strict buyer data isolation
- `apps/backend` (`:4000`) — Versioned `/api/v1` Express REST API
- `packages/shared` (`@jd/shared`) — Brand palette, business metadata, domain constants, credential filters, API types
- `packages/ui` (`@jd/ui`) — Shared Tailwind preset, `BrandLogo`, and accessible UI primitives
- `packages/validators` (`@jd/validators`) — Shared Zod request & form schemas
- `packages/api-client` (`@jd/api-client`) — Typed HTTP client
- `packages/database` (`@jd/database`) — Mongoose schemas, indexes, and seeders

## Getting Started (Local Development)

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Install workspace dependencies:
   ```bash
   npm install
   ```
3. Run typecheck, build, and tests:
   ```bash
   npm run typecheck
   npm run build
   npm test
   ```
4. Bootstrap the database indexes, reference data, and initial Super Admin account (one-time via environment variables; set `MONGODB_URI`, `INITIAL_SUPER_ADMIN_EMAIL`, and `INITIAL_SUPER_ADMIN_PASSWORD` first, then clear `INITIAL_SUPER_ADMIN_PASSWORD` afterward):
   ```bash
   npm run admin:bootstrap
   npm run db:seed
   ```
5. Start applications locally (or via `docker compose up --build`):
   ```bash
   npm run dev
   ```

## Documentation

- [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Implementation Roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md)
- [Database Design](docs/database/DATABASE_DESIGN.md)
- [REST API Specification](docs/api/API_SPECIFICATION.md)
- [Security Architecture](docs/security/SECURITY_ARCHITECTURE.md)
