# Cloudflare Deployment Architecture — JD Enterprises

## Recommended Domain Topology
- `jdenterprises.<domain>` -> Public Export Website (`apps/frontend`) via Cloudflare Pages / OpenNext or proxied container origin
- `admin.jdenterprises.<domain>` -> Admin Dashboard (`apps/admin`) protected by **Cloudflare Zero Trust Access** + Application MFA
- `portal.jdenterprises.<domain>` -> Buyer Portal (`apps/portal`)
- `api.jdenterprises.<domain>` -> Express API (`apps/backend`) behind Cloudflare Proxy / Tunnel with **Full (Strict) SSL**
- `media.jdenterprises.<domain>` -> Public R2 bucket custom domain (product photography only; **never** trade documents)

## Private Documents Security (R2)
- Keep `R2_PRIVATE_BUCKET` completely private (no public custom domain, no `r2.dev` subdomain enabled).
- Apply `r2-cors.json` with exact production origins.
- Backend issues short-lived (`<= 60s`) presigned GET URLs only after checking JWT session + RBAC + Buyer ownership.
