# JD Enterprises — MongoDB Database Design

**Primary Database:** MongoDB Atlas (with full configurability via `MONGODB_URI` for local MongoDB / Docker development)  
**ODM:** Mongoose `^8.12.1` (Strict schema validation, `sanitizeFilter: true`, `timestamps: true`)

---

## 1. Collections Inventory (27 Collections)

1. `roles` — Named roles & granular permission arrays (`super_admin`, `admin`, `website_admin`, `content_editor`, `seo_manager`, `media_manager`, `sales_manager`, `operations_manager`, `finance_manager`, `finance_officer`, `crm_executive`, `sales_executive`, `viewer`, `buyer`).
2. `users` — Staff, admins, and buyer login accounts (`passwordHash`, `mfaEnabled`, `mfaSecretEncrypted`, `failedLoginAttempts`, `lockedUntil`, `refreshTokens[]`, `roleId`, `buyerId?`).
3. `categories` — Product categories (`rice`, `soybean`, extensible).
4. `products` — Rice and Soybean varieties, grades, specifications (`key`, `value`, `unit`), origin, packaging options, `moq` (configurable `{ quantity, unit }`), images (`mediaKey`, `url`, `alt`), `status` (`draft` | `published`), SEO metadata.
5. `enquiries` — Inbound public website & portal RFQs/contacts (`referenceCode`, `type`, `companyName`, `contactName`, `email`, `phone`, `country`, `productInterest`, `quantity`, `message`, `status`, `assignedTo`, `buyerId?`, `internalNotes[]`, `followUpAt`).
6. `buyers` — B2B buyer CRM profiles (`companyName`, `country`, `city`, `address`, `contacts[]`, `preferredIncoterms`, `preferredCurrency`, `onboardingStatus`: `invited` | `active` | `suspended`, `invitationTokenHash`, `invitationExpiresAt`, `communicationLogs[]`).
7. `suppliers` — Agricultural suppliers & mills (`supplierCode` `JDE-SUP-YYYY-XXXX`, `companyName`, `businessType`, `location`, `state`, `country`, `productCategories[]`, `productsSupplied[]`, `contacts[]`, `verifiedStatus`: `pending` default | `verified` | `suspended`, `verifiedByName`, `verifiedAt`, `internalNotes[]`, `activities[]`, `isActive`).
8. `procurements` — Normalized procurement lot/batch allocations linking `orders`, `suppliers`, and `products` (`procurementCode`, `orderId`, `supplierId`, `productId`, `quantity`, `unit`, `qualityInspection`, `status`).
9. `quotations` — Quotations linked to `buyerId`, `rfqId`, and optional `enquiryId` (`quoteNumber`, `revisionNumber`, `revisions[]`, `items[]`, `currency`, `incoterm`, `portOfLoading`, `destinationPort`, `paymentTerms`, `validUntil`, `status`, `pdfDocumentId?`).
10. `orders` — Confirmed or manual commercial export orders (`orderNumber`, `source`, `quotationId?`, `quotationRevisionNumber?`, `rfqId?`, `enquiryId?`, `buyerId`, `commercialSnapshot`, `items[]`, `subtotal`, `packagingCharges`, `freightCharges`, `insuranceCharges`, `otherCharges[]`, `chargesTotal`, `currency`, `totalAmount`, `incoterm`, `portOfLoading`, `destinationPort`, `destinationCountry`, `paymentTerms`, `deliveryTerms`, `poReference`, `proformaInvoiceRef`, `invoiceReference`, `paymentStatus`, `paymentSummary`, `orderStatus`, `assignedTo?`, `pdfDocumentId?`, `internalNotes[]`, `statusHistory[]`, `activities[]`).
11. `shipments` — Logistics & container tracking per order (`shipmentNumber` `JDE-SHP-YYYY-XXXX`, `orderId`, `buyerId`, `portOfLoading`, `destinationPort`, `destinationCountry`, `incoterm`, `shippingLine`, `vesselName`, `voyageNumber`, `bookingReference`, `containerType`, `containerNumbers[]`, `sealNumbers[]`, `billOfLadingNumber`, `trackingReference`, `packagesCount`, `netWeightKg`, `grossWeightKg`, `commercialInvoiceNumber`, `packingListNumber`, `shippingInstructionsNotes`, `estimatedDeparture`, `actualDeparture`, `estimatedArrival`, `actualArrival`, `deliveredAt`, `milestones[]`, `checklist[]`, `internalNotes[]`, `activities[]`, `status`).
12. `documents` — Private & public document metadata (`title`, `category`, `visibility`, `buyerId?`, `enquiryId?`, `rfqId?`, `quotationId?`, `orderId?`, `shipmentId?`, `supplierId?`, `procurementRequestId?`, `supplierQuotationId?`, `purchaseOrderId?`, `goodsReceiptId?`, `storageKey`, `mimeType`, `sizeBytes`, `checksumSha256`, `checklistStatus`, `uploadedBy`).
13. `payments` — Unified inbound (Buyer Order) & outbound (Supplier PO) financial ledger (`direction`: `inbound` | `outbound`, `invoiceNumber`, `orderId?`, `buyerId?`, `purchaseOrderId?`, `supplierId?`, `type`: `invoice` | `advance` | `balance` | `refund`, `currency`, `amount`, `paidAmount`, `dueDate`, `paidAt`, `method`, `reference`, `status`, `verified`, `verifiedBy?`, `verifiedByName?`, `verifiedAt?`, `notes`).
14. `notifications` — In-app & email delivery log (`recipientUserId?`, `recipientEmail`, `eventType`, `channel`, `subject`, `payload`, `deliveryStatus`, `providerMessageId?`, `readAt?`).
15. `cms_pages` — Managed public pages (12 core pages + custom pages created in Admin, `slug`, `title`, `pageHeading`, `subheading`, `template`, `draftSections[]`, `publishedSections[]`, `status`, `visibility`, `scheduledPublishAt`, `seo`, `lastSavedAt`, `publishedAt`, `updatedBy`).
16. `cms_versions` — Immutable snapshot history per CMS entity (`entityType`, `entityId`, `versionNumber`, `snapshot`, `changeSummary`, `publishedBy`, `publishedAt`) supporting one-click rollback.
17. `cms_site_settings` — Global website configuration (`key`, `header`, `footer`, `navigation`, `heroSlider[]`, `themeAndBranding`, `contactAndSocial`, `companyCredentials[]` gated by `verified: boolean`, `draftData`, `publishedData`, `status`, `updatedBy`).
18. `cms_faqs` — Ordered, categorized FAQ items (`question`, `answer`, `category`, `sortOrder`, `isPublished`, `updatedBy`).
19. `media_assets` — Centralized Cloudflare R2-compatible media library (`title`, `folder`, `tags[]`, `altText`, `storageKey`, `publicUrl`, `mimeType`, `sizeBytes`, `width`, `height`, `usageReferences[]`, `uploadedBy`) preventing deletion while referenced.
20. `audit_logs` — Append-only security & business audit trail (`actorUserId`, `actorEmail`, `actorRole`, `action`, `resourceType`, `resourceId`, `changes`, `ipAddress`, `userAgent`, `status`, `createdAt`).
21. `rfqs` — Multi-product Requests for Quotation from Buyer Portal, Admin Panel, or CRM Enquiry conversion (`rfqNumber`, `buyerId`, `enquiryId?`, `source`, `items[]`, `destinationCountry`, `destinationPort`, `preferredDeliveryDate?`, `incoterm`, `status`, `assignedTo?`, `quotationId?`, `comments[]`, `statusHistory[]`, `activities[]`).
22. `supplier_products` — Supplier commodity catalogue (`supplierId`, `productId?`, `category`: `rice` | `soybean` | `other`, `productName`, `grade`, `specifications`, `availableQuantity`, `unit`, `packaging`, `origin`, `indicativePrice`, `currency`, `availableFrom`, `availableUntil`, `qualityDocumentIds[]`, `isActive`).
23. `procurement_requests` — Multi-item sourcing requisitions (`requestNumber` `JDE-PR-YYYY-XXXX`, `orderId?`, `preferredSupplierIds[]`, `selectedSupplierId?`, `items[]`, `requiredDate`, `status`, `approvedBy`, `approvedAt`, `activities[]`).
24. `supplier_quotations` — Supplier quotes & comparison records (`quoteNumber` `JDE-SQ-YYYY-XXXX`, `procurementRequestId?`, `supplierId`, `items[]`, `packagingCharges`, `freightCharges`, `otherCharges[]`, `subtotal`, `totalAmount`, `currency`, `deliveryTerms`, `paymentTerms`, `validUntil`, `status`, `supportingDocumentIds[]`).
25. `purchase_orders` — Supplier purchase orders with revisions & payment reconciliation (`poNumber` `JDE-PO-YYYY-XXXX`, `supplierId`, `procurementRequestId?`, `supplierQuotationId?`, `orderId?`, `revisionNumber`, `revisions[]`, `items[]`, `subtotal`, `chargesTotal`, `totalAmount`, `currency`, `deliveryTerms`, `paymentTerms`, `expectedDeliveryDate`, `approvalStatus`, `approvedBy`, `status`, `pdfDocumentId?`, `paymentStatus`, `paymentSummary`, `statusHistory[]`, `activities[]`).
26. `goods_receipts` — Goods receipt notes & QC inspections (`grnNumber` `JDE-GRN-YYYY-XXXX`, `purchaseOrderId`, `supplierId`, `receivedDate`, `items[]` with `ordered`/`received`/`accepted`/`rejected`/`shortage`/`excess`, `qualityInspection`: `{ overallResult: 'pending'|'pass'|'conditional'|'fail', moisturePercent, brokenGrainPercent, foreignMatterPercent, packagingCondition, customSpecs[] }`, `inspectionCompleted`, `inventoryPosted`).
27. `inventory_items` — QC-cleared stock lots (`lotCode` `JDE-INV-YYYY-XXXX`, `productId?`, `productName`, `grade`, `category`, `quantityAvailable`, `unit`, `storageLocation`, `batchLotRef`, `receivedDate`, `supplierId`, `purchaseOrderId`, `goodsReceiptId`, `qcStatus`).

---

## 2. Key Relationships

```mermaid
erDiagram
    ROLES ||--o{ USERS : assigns
    BUYERS ||--o| USERS : portal_account
    CATEGORIES ||--o{ PRODUCTS : categorizes
    BUYERS ||--o{ ENQUIRIES : submits
    USERS ||--o{ ENQUIRIES : assigned_to
    BUYERS ||--o{ QUOTATIONS : receives
    ENQUIRIES ||--o{ QUOTATIONS : converts_to
    QUOTATIONS ||--o| ORDERS : accepted_into
    BUYERS ||--o{ ORDERS : places
    ORDERS ||--o{ PROCUREMENTS : sources_via
    SUPPLIERS ||--o{ PROCUREMENTS : fulfills
    ORDERS ||--o{ SHIPMENTS : ships_via
    ORDERS ||--o{ PAYMENTS : billed_under
    ORDERS ||--o{ DOCUMENTS : attaches
    SHIPMENTS ||--o{ DOCUMENTS : attaches
    MEDIA_ASSETS ||--o{ CMS_PAGES : embeds
    CMS_PAGES ||--o{ CMS_VERSIONS : snapshots
    USERS ||--o{ AUDIT_LOGS : triggers
```

---

## 3. Indexing & Unique Constraints

| Collection | Indexes & Constraints |
|---|---|
| `roles` | `name` (unique) |
| `users` | `email` (unique, lowercase), `roleId`, `buyerId` (sparse) |
| `categories` | `slug` (unique), `isActive` |
| `products` | `slug` (unique), `sku` (unique, sparse), `{ categoryId: 1, status: 1 }`, text index on `(name, shortDescription, origin)` |
| `enquiries` | `referenceCode` (unique), `{ status: 1, createdAt: -1 }`, `{ assignedTo: 1, status: 1 }`, `buyerId`, `email` |
| `buyers` | `{ companyName: 1, country: 1 }`, `primaryEmail` (unique, lowercase), `onboardingStatus`, `invitationTokenHash` (sparse) |
| `suppliers` | `supplierCode` (unique), `companyName`, `verifiedStatus`, `isActive` |
| `supplier_products` | `{ supplierId: 1, category: 1 }`, `productName` |
| `procurement_requests` | `requestNumber` (unique), `{ status: 1, createdAt: -1 }`, `orderId` |
| `supplier_quotations` | `quoteNumber` (unique), `{ procurementRequestId: 1, supplierId: 1 }`, `status` |
| `purchase_orders` | `poNumber` (unique), `{ supplierId: 1, status: 1 }`, `approvalStatus`, `orderId` |
| `goods_receipts` | `grnNumber` (unique), `{ purchaseOrderId: 1, supplierId: 1 }`, `inspectionCompleted` |
| `inventory_items` | `lotCode` (unique), `{ category: 1, qcStatus: 1 }`, `batchLotRef`, `purchaseOrderId`, `goodsReceiptId` |
| `procurements` | `procurementCode` (unique), `orderId`, `supplierId`, `productId`, `status` |
| `quotations` | `quoteNumber` (unique), `{ buyerId: 1, status: 1, createdAt: -1 }`, `enquiryId`, `validUntil` |
| `orders` | `orderNumber` (unique), `quotationId` (unique partialFilterExpression `$type: objectId`), `{ buyerId: 1, orderStatus: 1, createdAt: -1 }`, `{ assignedTo: 1, orderStatus: 1 }`, `{ destinationCountry: 1, orderStatus: 1 }`, `{ paymentStatus: 1, createdAt: -1 }`, `orderDate` |
| `rfqs` | `rfqNumber` (unique), `{ buyerId: 1, status: 1, createdAt: -1 }`, `enquiryId`, `{ assignedTo: 1, status: 1 }`, `{ destinationCountry: 1, status: 1 }`, `preferredDeliveryDate` |
| `shipments` | `shipmentNumber` (unique), `{ orderId: 1, status: 1 }`, `{ buyerId: 1, status: 1 }`, `trackingReference` (sparse), `billOfLadingNumber` (sparse), `{ destinationPort: 1, createdAt: -1 }` |
| `documents` | `storageKey` (unique), `{ buyerId: 1, visibility: 1 }`, `{ orderId: 1, category: 1 }`, `shipmentId` |
| `payments` | `invoiceNumber` (unique, sparse), `{ orderId: 1, createdAt: -1 }`, `{ buyerId: 1, status: 1 }` |
| `notifications` | `{ recipientUserId: 1, readAt: 1, createdAt: -1 }`, `eventType` |
| `cms_pages` | `slug` (unique), `{ status: 1, visibility: 1 }`, `scheduledPublishAt` |
| `cms_versions` | `{ entityType: 1, entityId: 1, versionNumber: -1 }`, `publishedAt` |
| `cms_site_settings` | `key` (unique) |
| `cms_faqs` | `{ category: 1, sortOrder: 1 }`, `isPublished` |
| `media_assets` | `storageKey` (unique), `folder`, `tags`, text index on `(title, altText)` |
| `audit_logs` | `{ actorUserId: 1, createdAt: -1 }`, `{ resourceType: 1, resourceId: 1, createdAt: -1 }`, `createdAt` |

---

## 4. Credential Verification Rule (Non-Fabrication Guarantee)

Company credentials (GST, IEC, APEDA, FSSAI, ISO, export tenure, supplier badges) are stored inside CMS configuration as:
```json
{
  "key": "iec_code",
  "label": "Importer Exporter Code (IEC)",
  "value": "",
  "verified": false,
  "verifiedAt": null,
  "evidenceDocumentId": null
}
```
The public CMS serializer strips every item where `verified !== true || !value`. Seed data ships with all statutory numbers empty and `verified: false`.
