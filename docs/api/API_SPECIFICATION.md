# JD Enterprises — REST API Specification (`/api/v1`)

**Base URL:** `/api/v1`  
**Content-Type:** `application/json` (and `multipart/form-data` for authorized file uploads)

---

## 1. Standard Response Envelope

### Success Response
```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3,
    "requestId": "req_01J..."
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input payload",
    "details": [
      { "field": "email", "message": "Valid email address is required" }
    ]
  },
  "meta": {
    "requestId": "req_01J..."
  }
}
```

---

## 2. API Modules & Endpoint Groups

| Module | Public Endpoints (`No Auth`) | Admin / Staff Endpoints (`JWT + RBAC`) | Buyer Portal Endpoints (`Buyer Role + Ownership Scope`) |
|---|---|---|---|
| **Health** | `GET /health`, `GET /ready`, `GET /docs` | — | — |
| **Auth** | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/mfa/verify`, `POST /auth/portal/accept-invite` | `GET /auth/me`, `POST /auth/mfa/setup`, `POST /auth/mfa/enable`, `POST /auth/change-password` | `GET /auth/me`, `POST /auth/change-password` |
| **Users & Roles** | — | `GET/POST/PATCH/DELETE /users`, `GET/POST/PATCH /roles` | — |
| **Categories & Products** | `GET /public/categories`, `GET /public/products`, `GET /public/products/:slug` | `GET/POST/PATCH /admin/categories`, `GET/POST/PATCH /admin/products`, `POST /admin/products/:id/{publish,unpublish,archive,restore}` | `GET /portal/products` |
| **CMS & Website Management** | `GET /public/cms/bootstrap`, `GET /public/cms/pages`, `GET /public/cms/pages/:slug`, `GET /public/cms/faqs`, `GET /public/cms/preview?token=...`, `GET /public/media/:key` | `GET /admin/cms/overview`, `GET/POST/DELETE /admin/cms/pages`, `GET /admin/cms/pages/:id`, `PATCH /admin/cms/pages/:id/draft`, `POST /admin/cms/pages/:id/{duplicate,archive,restore,publish}`, `POST /admin/cms/{preview-token,publish-all}`, `GET /admin/cms/site-settings`, `PATCH /admin/cms/site-settings/draft`, `POST /admin/cms/site-settings/{publish,reset-branding}`, `GET/POST/PATCH/DELETE /admin/cms/faqs`, `GET /admin/cms/versions`, `POST /admin/cms/versions/:id/rollback`, `GET/PATCH/DELETE /admin/media`, `POST /admin/media/{upload,:id/replace}` | — |
| **Enquiries & Lead CRM** | `POST /public/enquiries` (rate-limited), `POST /public/enquiries/attachments` | `GET /admin/crm/dashboard`, `GET/PATCH /admin/crm/config`, `GET /admin/crm/staff`, `GET /admin/crm/leads/reports`, `GET/POST /admin/crm/enquiries`, `GET /admin/crm/enquiries/export?format=csv\|xlsx`, `GET/PATCH/DELETE /admin/crm/enquiries/:id`, `GET /admin/crm/enquiries/:id/timeline`, `POST /admin/crm/enquiries/:id/{assign,notes,follow-up,attachments,archive,convert-to-buyer}` | `GET /portal/enquiries`, `GET /portal/enquiries/:id` |
| **Buyers CRM** | — | `GET/POST /admin/crm/buyers`, `GET /admin/crm/buyers/export?format=csv\|xlsx`, `GET/PATCH/DELETE /admin/crm/buyers/:id`, `GET /admin/crm/buyers/:id/timeline`, `POST /admin/crm/buyers/:id/{notes,communications,documents,archive}`, `GET /admin/crm/documents/:id/download` | `GET /portal/profile`, `GET /portal/documents/:id/download` |
| **RFQs** | — | `GET/POST /admin/rfqs`, `GET/PATCH /admin/rfqs/:id`, `POST /admin/rfqs/from-enquiry/:enquiryId`, `PATCH /admin/rfqs/:id/status`, `PATCH /admin/rfqs/:id/assign`, `POST /admin/rfqs/:id/comments` | `GET /portal/products`, `GET/POST /portal/rfqs`, `GET/PATCH /portal/rfqs/:id`, `POST /portal/rfqs/:id/comments` |
| **Quotations** | — | `GET /admin/quotations/dashboard`, `GET/POST /admin/quotations`, `GET/PATCH /admin/quotations/:id`, `POST /admin/quotations/:id/revise`, `GET /admin/quotations/:id/compare`, `POST /admin/quotations/:id/send`, `POST/GET /admin/quotations/:id/pdf` | `GET /portal/quotations`, `GET /portal/quotations/:id`, `GET /portal/quotations/:id/compare`, `GET /portal/quotations/:id/pdf`, `POST /portal/quotations/:id/respond`, `GET/PATCH /portal/notifications`, `GET /portal/documents` |
| **Orders** | — | `GET /admin/orders/dashboard`, `GET /admin/orders/export?format=csv\|xlsx`, `GET/POST /admin/orders`, `POST /admin/orders/from-quotation/:quotationId`, `GET/PATCH /admin/orders/:id`, `PATCH /admin/orders/:id/status`, `PATCH /admin/orders/:id/assign`, `POST /admin/orders/:id/notes`, `GET/POST /admin/orders/:id/payments`, `PATCH /admin/orders/:id/payments/:paymentId/verify`, `POST/GET /admin/orders/:id/pdf`, `GET/POST /admin/orders/:id/documents`, `GET /admin/orders/:id/documents/:docId/download` | `GET /portal/orders`, `GET /portal/orders/:id`, `GET /portal/orders/:id/pdf`, `GET /portal/orders/:id/documents/:docId/download` |
| **Suppliers & Procurement** | — | `GET/POST /admin/suppliers`, `GET/PATCH /admin/suppliers/:id`, `POST /admin/suppliers/:id/{verify,notes,documents}`, `GET /admin/suppliers/:id/documents/:docId/download`, `POST/PATCH/DELETE /admin/suppliers/:id/products`, `GET /admin/supplier-products`, `GET /admin/procurement/dashboard`, `GET/POST /admin/procurement/requests`, `GET /admin/procurement/requests/:id`, `POST /admin/procurement/requests/:id/approve`, `GET/POST /admin/procurement/quotations`, `GET /admin/procurement/quotations/compare`, `PATCH /admin/procurement/quotations/:id/status`, `GET/POST /admin/procurement/purchase-orders`, `POST /admin/procurement/purchase-orders/from-quotation/:quotationId`, `GET /admin/procurement/purchase-orders/:id`, `POST /admin/procurement/purchase-orders/:id/{revise,submit-approval,approve,generate-pdf,payments,goods-receipts}`, `PATCH /admin/procurement/purchase-orders/:id/{status,payments/:paymentId/verify}`, `GET /admin/procurement/purchase-orders/:id/pdf`, `GET /admin/procurement/goods-receipts`, `GET /admin/procurement/goods-receipts/:id`, `POST /admin/procurement/goods-receipts/:id/inspect`, `GET /admin/procurement/inventory` | — |
| **Shipments** | — | `GET /admin/shipments/dashboard`, `GET /admin/shipments/export?format=csv`, `GET/POST /admin/shipments`, `GET/PATCH /admin/shipments/:id`, `PATCH /admin/shipments/:id/status`, `POST /admin/shipments/:id/milestones`, `POST /admin/shipments/:id/notes`, `PATCH /admin/shipments/:id/checklist/:itemCode`, `POST /admin/shipments/:id/pdfs/:docType` | `GET /portal/shipments`, `GET /portal/shipments/:id` |
| **Documents** | — | `GET /admin/documents/checklist-config`, `PATCH /admin/documents/checklist-config`, `GET /admin/documents`, `POST /admin/documents/upload`, `PATCH /admin/documents/:id/checklist`, `GET /admin/documents/:id/download`, `DELETE /admin/documents/:id` | `GET /portal/documents`, `GET /portal/documents/:id/download` |
| **Payments** | — | `GET/POST/PATCH /admin/payments`, `GET /admin/orders/:id/ledger` | `GET /portal/payments` |
| **Notifications** | — | `GET /notifications`, `PATCH /notifications/:id/read` | `GET /portal/notifications`, `PATCH /portal/notifications/:id/read` |
| **Reports & Audit** | — | `GET /admin/reports/dashboard`, `GET /admin/reports/finance`, `GET /admin/audit-logs` | — |

---

## 3. Pagination, Search & Filtering Convention

All collection list endpoints accept standardized query parameters validated via Zod:
- `page` (default `1`, min `1`)
- `limit` (default `20`, max `100`)
- `search` (sanitized string matched safely with escaped regex/text fields)
- `sortBy` (strict allowlist per resource, never arbitrary field injection)
- `sortOrder` (`asc` | `desc`)
- Resource filters (`status`, `category`, `country`, `dateFrom`, `dateTo`, etc.)
