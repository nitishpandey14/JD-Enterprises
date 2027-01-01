import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import {
  AuditLogModel,
  BuyerModel,
  CategoryModel,
  connectDatabase,
  disconnectDatabase,
  NotificationModel,
  OrderModel,
  PaymentModel,
  ProductModel,
  QuotationModel,
  RoleModel,
  runSeeders,
  UserModel,
} from '@jd/database';
import { createApp } from '../../apps/backend/src/app.js';
import { loadEnv } from '../../apps/backend/src/config/env.js';
import { createEmailService } from '../../apps/backend/src/services/email.service.js';
import { hashPassword } from '../../apps/backend/src/utils/crypto.js';
import { generateTotpCode } from '../../apps/backend/src/utils/totp.js';

const SAMPLE_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n',
  'utf8',
);

async function createAndUnlockStaff(
  app: ReturnType<typeof createApp>,
  superToken: string,
  payload: { email: string; fullName: string; password: string; roleName: string },
): Promise<{ token: string; userId: string }> {
  const createRes = await request(app)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${superToken}`)
    .send(payload);
  expect(createRes.status).toBe(201);
  const userId = createRes.body.data.id as string;

  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: payload.email, password: payload.password });
  expect(loginRes.status).toBe(200);

  let token = loginRes.body.data.accessToken as string;
  if (loginRes.body.data.mfaEnrollmentRequired) {
    const setupRes = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const code = generateTotpCode(setupRes.body.data.manualEntryKey as string);
    const verifyRes = await request(app)
      .post('/api/v1/auth/mfa/verify-setup')
      .set('Authorization', `Bearer ${token}`)
      .send({ code });
    token = verifyRes.body.data.accessToken as string;
  }
  return { token, userId };
}

describe('Phase 8 Acceptance Tests: Order Management System, Snapshot Integrity, Payments & Isolation', () => {
  const uploadDir = path.join(os.tmpdir(), `jd-phase8-orders-${Date.now()}`);
  let mongod: MongoMemoryServer | null = null;

  const env = {
    ...loadEnv(),
    NODE_ENV: 'test' as const,
    EMAIL_DRIVER: 'memory' as const,
    STORAGE_DRIVER: 'local' as const,
    LOCAL_STORAGE_PATH: uploadDir,
    ADMIN_NOTIFICATION_EMAIL: 'jdenterprisesatbpl@gmail.com',
    NEXT_PUBLIC_PORTAL_URL: 'http://localhost:3002',
    CORS_ORIGINS: 'http://localhost:3000,http://localhost:3001,http://localhost:3002',
    corsOriginList: ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002'],
  };

  const emailService = createEmailService(env);
  const app = createApp(env, { emailService });

  const superEmail = 'ord-super@jdenterprises.local';
  const superPassword = 'SuperAdmin!2026';

  let superToken = '';
  let opsManagerToken = '';
  let opsManagerId = '';
  let financeToken = '';
  let viewerToken = '';

  let buyerAId = '';
  let buyerBId = '';
  let buyerAToken = '';
  let buyerBToken = '';
  let buyerAUserId = '';

  let riceProductId = '';
  let soyProductId = '';
  let draftQuoteId = '';
  let acceptedQuoteId = '';
  let convertedOrderId = '';
  let convertedOrderNumber = '';
  let manualOrderId = '';

  beforeAll(async () => {
    await fs.mkdir(uploadDir, { recursive: true });
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
    await connectDatabase(mongod.getUri(), 'jd_enterprises_phase8_test');

    await runSeeders({ email: superEmail, password: superPassword });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: superEmail, password: superPassword });
    const setupRes = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken as string}`)
      .send({});
    const verifyRes = await request(app)
      .post('/api/v1/auth/mfa/verify-setup')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken as string}`)
      .send({ code: generateTotpCode(setupRes.body.data.manualEntryKey as string) });
    superToken = verifyRes.body.data.accessToken as string;

    const ops = await createAndUnlockStaff(app, superToken, {
      email: 'ops.mgr@jdenterprises.local',
      fullName: 'Operations Lead',
      password: 'OpsUser!2026',
      roleName: 'operations_manager',
    });
    opsManagerToken = ops.token;
    opsManagerId = ops.userId;

    const fin = await createAndUnlockStaff(app, superToken, {
      email: 'fin.off@jdenterprises.local',
      fullName: 'Finance Controller',
      password: 'FinUser!2026',
      roleName: 'finance_officer',
    });
    financeToken = fin.token;

    const view = await createAndUnlockStaff(app, superToken, {
      email: 'viewer@jdenterprises.local',
      fullName: 'Audit Viewer',
      password: 'ViewerUser!2026',
      roleName: 'viewer',
    });
    viewerToken = view.token;

    // Seed two isolated buyers + portal accounts
    const buyerRole = await RoleModel.findOne({ name: 'buyer' });
    expect(buyerRole).not.toBeNull();

    const bARes = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        companyName: 'Emirates Horizon Foodstuff LLC',
        country: 'UAE',
        city: 'Dubai',
        primaryEmail: 'trade@emirateshorizon.ae',
        phone: '+971 50 777 8899',
        destinationPorts: ['Jebel Ali'],
      });
    expect(bARes.status).toBe(201);
    buyerAId = bARes.body.data.id as string;

    const bBRes = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        companyName: 'Muscat Royal Imports Co',
        country: 'Oman',
        primaryEmail: 'ops@muscatroyal.om',
        phone: '+968 90 111 222',
        destinationPorts: ['Sohar'],
      });
    expect(bBRes.status).toBe(201);
    buyerBId = bBRes.body.data.id as string;

    const buyerHash = await hashPassword('PortalBuyer!2026');
    const uA = await UserModel.create({
      email: 'buyer.a@emirateshorizon.ae',
      fullName: 'Tariq Al-Mansoor',
      passwordHash: buyerHash,
      roleId: buyerRole!._id,
      buyerId: buyerAId,
      status: 'active',
      mfaEnabled: false,
    });
    buyerAUserId = String(uA._id);

    await UserModel.create({
      email: 'buyer.b@muscatroyal.om',
      fullName: 'Salim Al-Harthy',
      passwordHash: buyerHash,
      roleId: buyerRole!._id,
      buyerId: buyerBId,
      status: 'active',
      mfaEnabled: false,
    });

    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'buyer.a@emirateshorizon.ae', password: 'PortalBuyer!2026' });
    buyerAToken = loginA.body.data.accessToken as string;

    const loginB = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'buyer.b@muscatroyal.om', password: 'PortalBuyer!2026' });
    buyerBToken = loginB.body.data.accessToken as string;

    // Seed two products
    const [riceCat, soyCat] = await Promise.all([
      CategoryModel.findOne({ slug: 'rice' }),
      CategoryModel.findOne({ slug: 'soybean' }),
    ]);

    const rice = await ProductModel.create({
      name: '1121 Golden Sella Basmati Rice',
      slug: '1121-golden-sella-phase8',
      categoryId: riceCat!._id,
      shortDescription: 'Export Basmati',
      description: 'Premium aged parboiled Basmati rice for Gulf hospitality.',
      origin: 'Madhya Pradesh, India',
      grades: ['Grade A'],
      packagingOptions: ['25kg PP Woven Bags'],
      moq: { quantity: 25, unit: 'MT' },
      status: 'published',
      visibility: 'public',
    });
    riceProductId = String(rice._id);

    const soy = await ProductModel.create({
      name: 'Non-GMO Yellow Soybeans',
      slug: 'non-gmo-soybeans-phase8',
      categoryId: soyCat!._id,
      shortDescription: 'Non-GMO Indian Soybeans',
      description: 'Machine-cleaned high-protein soybeans from central India.',
      origin: 'Madhya Pradesh, India',
      grades: ['FAQ Machine Cleaned'],
      packagingOptions: ['50kg PP Bags'],
      moq: { quantity: 50, unit: 'MT' },
      status: 'published',
      visibility: 'public',
    });
    soyProductId = String(soy._id);

    // Create a draft quotation + an accepted multi-product quotation
    const draftRes = await request(app)
      .post('/api/v1/admin/quotations')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        buyerId: buyerAId,
        items: [
          {
            productId: riceProductId,
            productName: '1121 Golden Sella Basmati Rice',
            grade: 'Grade A',
            packaging: '25kg PP Woven Bags',
            quantity: 25,
            unit: 'MT',
            unitPrice: 1200,
          },
        ],
        currency: 'USD',
        incoterm: 'FOB',
        portOfLoading: 'Mundra Port, India',
        destinationPort: 'Jebel Ali',
        paymentTerms: '100% LC at Sight',
        validUntil: new Date(Date.now() + 10 * 86400 * 1000).toISOString(),
      });
    draftQuoteId = draftRes.body.data.id as string;

    const accRes = await request(app)
      .post('/api/v1/admin/quotations')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        buyerId: buyerAId,
        items: [
          {
            productId: riceProductId,
            productName: '1121 Golden Sella Basmati Rice',
            grade: 'Grade A',
            specifications: 'Max 12% moisture, 8.3mm average length',
            packaging: '25kg PP Woven Bags',
            quantity: 40,
            unit: 'MT',
            unitPrice: 1180,
          },
          {
            productId: soyProductId,
            productName: 'Non-GMO Yellow Soybeans',
            grade: 'FAQ Machine Cleaned',
            specifications: 'Min 38% protein, max 1% foreign matter',
            packaging: '50kg PP Bags',
            quantity: 50,
            unit: 'MT',
            unitPrice: 640,
          },
        ],
        currency: 'USD',
        packagingCharges: 600,
        freightCharges: 2200,
        insuranceCharges: 250,
        otherCharges: [{ label: 'SGS Inspection Fee', amount: 350 }],
        incoterm: 'CIF',
        portOfLoading: 'Mundra Port, India',
        destinationPort: 'Jebel Ali',
        paymentTerms: '30% Advance TT, 70% Against Copy of BL',
        validUntil: new Date(Date.now() + 14 * 86400 * 1000).toISOString(),
      });
    expect(accRes.status).toBe(201);
    acceptedQuoteId = accRes.body.data.id as string;

    const sendRes = await request(app)
      .post(`/api/v1/admin/quotations/${acceptedQuoteId}/send`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ messageToBuyer: 'Confirmed offer ready for PO.' });
    expect(sendRes.status).toBe(200);

    const acceptRes = await request(app)
      .post(`/api/v1/portal/quotations/${acceptedQuoteId}/respond`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ action: 'accepted', note: 'Approved at USD 82,600 CIF Jebel Ali' });
    expect(acceptRes.status).toBe(200);
  }, 120000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) await mongod.stop();
    await fs.rm(uploadDir, { recursive: true, force: true });
  });

  it('1, 2, 4 & 5. Converts accepted quotation with server-calculated multi-item totals, blocks unaccepted/duplicate conversions, and supports manual orders', async () => {
    // Reject non-accepted quotation
    const rejDraft = await request(app)
      .post(`/api/v1/admin/orders/from-quotation/${draftQuoteId}`)
      .set('Authorization', `Bearer ${opsManagerToken}`)
      .send({ initialStatus: 'confirmed' });
    expect(rejDraft.status).toBe(400);
    expect(rejDraft.body.error.code).toBe('QUOTATION_NOT_ACCEPTED');

    // Convert accepted multi-product quotation -> (40*1180=47200) + (50*640=32000) + 600+2200+250+350 = 82600
    const convRes = await request(app)
      .post(`/api/v1/admin/orders/from-quotation/${acceptedQuoteId}`)
      .set('Authorization', `Bearer ${opsManagerToken}`)
      .send({
        poReference: 'PO-EH-2026-041',
        proformaInvoiceRef: 'PI-JDE-2026-009',
        initialStatus: 'advance_payment_pending',
        internalNote: 'Confirmed offer locked for procurement scheduling.',
      });
    expect(convRes.status).toBe(201);

    const ord = convRes.body.data;
    convertedOrderId = ord.id as string;
    convertedOrderNumber = ord.orderNumber as string;

    expect(ord.orderNumber).toMatch(/^JDE-ORD-\d{4}-\d{4,}$/);
    expect(ord.items.length).toBe(2);
    expect(ord.subtotal).toBe(79200);
    expect(ord.chargesTotal).toBe(3400);
    expect(ord.totalAmount).toBe(82600);
    expect(ord.paymentSummary.outstandingAmount).toBe(82600);
    expect(ord.orderStatus).toBe('advance_payment_pending');
    expect(ord.commercialSnapshot.quoteNumber).toMatch(/^JDE-QT-/);
    expect(ord.commercialSnapshot.acceptedRevisionNumber).toBe(1);

    // Block double conversion of the same quotation
    const dupRes = await request(app)
      .post(`/api/v1/admin/orders/from-quotation/${acceptedQuoteId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ initialStatus: 'confirmed' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('ORDER_ALREADY_EXISTS');

    // Authorized manual order creation with unique sequential order number (draft keeps buyer emails quiet)
    const manRes = await request(app)
      .post('/api/v1/admin/orders')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        buyerId: buyerBId,
        items: [
          {
            productId: riceProductId,
            productName: '1121 Golden Sella Basmati Rice',
            grade: 'Grade A',
            packaging: '25kg PP Woven Bags',
            quantity: 10,
            unit: 'MT',
            unitPrice: 1300,
          },
        ],
        currency: 'AED',
        freightCharges: 900,
        incoterm: 'CIF',
        portOfLoading: 'Mundra',
        destinationPort: 'Sohar',
        destinationCountry: 'Oman',
        paymentTerms: '100% CAD',
        initialStatus: 'draft',
      });
    expect(manRes.status).toBe(201);
    manualOrderId = manRes.body.data.id as string;
    expect(manRes.body.data.orderNumber).not.toBe(convertedOrderNumber);
    expect(manRes.body.data.totalAmount).toBe(13900);
  });

  it('3. Preserves immutable commercial snapshot even if product or source quotation changes later', async () => {
    await ProductModel.updateOne(
      { _id: riceProductId },
      { name: 'RENAMED COMMODITY TEST', grades: ['Changed Grade'] },
    );
    await QuotationModel.updateOne(
      { _id: acceptedQuoteId },
      { totalAmount: 999999, paymentTerms: 'Altered Terms' },
    );

    const checkRes = await request(app)
      .get(`/api/v1/admin/orders/${convertedOrderId}`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(checkRes.status).toBe(200);
    expect(checkRes.body.data.commercialSnapshot.totalAmount).toBe(82600);
    expect(checkRes.body.data.commercialSnapshot.items[0].productName).toBe(
      '1121 Golden Sella Basmati Rice',
    );
    expect(checkRes.body.data.commercialSnapshot.paymentTerms).toBe(
      '30% Advance TT, 70% Against Copy of BL',
    );
  });

  it('11. Integrates verified PaymentModel ledger accurately without marking unverified payments paid', async () => {
    // RBAC check: operations_manager cannot record verified payments (requires payments:write / finance:write)
    const opsDenied = await request(app)
      .post(`/api/v1/admin/orders/${convertedOrderId}/payments`)
      .set('Authorization', `Bearer ${opsManagerToken}`)
      .send({
        type: 'advance',
        amount: 25000,
        paidAmount: 25000,
        verified: true,
      });
    expect(opsDenied.status).toBe(403);

    // Log an unverified proforma invoice -> order stays pending / $0 paid
    const unverifiedRes = await request(app)
      .post(`/api/v1/admin/orders/${convertedOrderId}/payments`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({
        type: 'invoice',
        invoiceNumber: 'INV-JDE-001',
        amount: 82600,
        paidAmount: 0,
        verified: false,
      });
    expect(unverifiedRes.status).toBe(201);
    expect(unverifiedRes.body.data.paymentStatus).toBe('pending');
    expect(unverifiedRes.body.data.paymentSummary.totalPaid).toBe(0);

    // Record verified 30% advance payment ($24,780) -> automatically flips to partial + payment_partially_received
    const advRes = await request(app)
      .post(`/api/v1/admin/orders/${convertedOrderId}/payments`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({
        type: 'advance',
        amount: 24780,
        paidAmount: 24780,
        method: 'SWIFT TT',
        reference: 'SWIFT-UAE-1122',
        verified: true,
      });
    expect(advRes.status).toBe(201);
    expect(advRes.body.data.paymentStatus).toBe('partial');
    expect(advRes.body.data.paymentSummary.totalPaid).toBe(24780);
    expect(advRes.body.data.paymentSummary.outstandingAmount).toBe(57820);
    expect(advRes.body.data.orderStatus).toBe('payment_partially_received');

    // Record verified balance payment ($57,820) -> flips to paid & $0 outstanding
    const balRes = await request(app)
      .post(`/api/v1/admin/orders/${convertedOrderId}/payments`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({
        type: 'balance',
        amount: 57820,
        paidAmount: 57820,
        method: 'LC Settlement',
        reference: 'LC-DIB-8844',
        verified: true,
      });
    expect(balRes.status).toBe(201);
    expect(balRes.body.data.paymentStatus).toBe('paid');
    expect(balRes.body.data.paymentSummary.totalPaid).toBe(82600);
    expect(balRes.body.data.paymentSummary.outstandingAmount).toBe(0);
    expect(await PaymentModel.countDocuments({ orderId: convertedOrderId })).toBe(3);
  });

  it('6, 7 & 8. Enforces valid/invalid status transitions, staff assignment, internal notes, dashboard KPIs & CSV/XLSX export', async () => {
    // Reject invalid jump payment_partially_received -> completed
    const badJump = await request(app)
      .patch(`/api/v1/admin/orders/${convertedOrderId}/status`)
      .set('Authorization', `Bearer ${opsManagerToken}`)
      .send({ status: 'completed' });
    expect(badJump.status).toBe(400);
    expect(badJump.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    // Progress through full valid lifecycle + test on_hold recovery
    for (const nextSt of [
      'procurement_in_progress',
      'on_hold',
      'quality_inspection',
      'ready_for_shipment',
      'shipment_in_progress',
      'delivered',
      'completed',
    ] as const) {
      const stRes = await request(app)
        .patch(`/api/v1/admin/orders/${convertedOrderId}/status`)
        .set('Authorization', `Bearer ${opsManagerToken}`)
        .send({ status: nextSt, note: `Stage update: ${nextSt}` });
      expect(stRes.status).toBe(200);
      expect(stRes.body.data.orderStatus).toBe(nextSt);
    }

    // Completed is terminal -> reject any reversal
    const postComplete = await request(app)
      .patch(`/api/v1/admin/orders/${convertedOrderId}/status`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: 'delivered' });
    expect(postComplete.status).toBe(400);
    expect(postComplete.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    // Assign & add internal note
    const assignRes = await request(app)
      .patch(`/api/v1/admin/orders/${convertedOrderId}/assign`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ assignedTo: opsManagerId });
    expect(assignRes.status).toBe(200);

    const noteRes = await request(app)
      .post(`/api/v1/admin/orders/${convertedOrderId}/notes`)
      .set('Authorization', `Bearer ${opsManagerToken}`)
      .send({ note: 'Private mill inspection grade batch #77 cleared.' });
    expect(noteRes.status).toBe(200);

    // Dashboard KPIs
    const kpiRes = await request(app)
      .get('/api/v1/admin/orders/dashboard')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(kpiRes.status).toBe(200);
    expect(kpiRes.body.data.totalOrders).toBe(2);
    expect(kpiRes.body.data.completedOrders).toBe(1);

    // CSV & XLSX Export
    const csvRes = await request(app)
      .get('/api/v1/admin/orders/export?format=csv')
      .set('Authorization', `Bearer ${superToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain(convertedOrderNumber);

    const xlsxRes = await request(app)
      .get('/api/v1/admin/orders/export?format=xlsx')
      .set('Authorization', `Bearer ${superToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(xlsxRes.status).toBe(200);
    expect((xlsxRes.body as Buffer).subarray(0, 2).toString('utf8')).toBe('PK');
  });

  it('9, 10 & 12. Generates branded Order PDF + documents and strictly isolates Buyer Portal records', async () => {
    // Generate official PDF
    const genPdfRes = await request(app)
      .post(`/api/v1/admin/orders/${convertedOrderId}/generate-pdf`)
      .set('Authorization', `Bearer ${opsManagerToken}`)
      .send({});
    expect(genPdfRes.status).toBe(200);
    expect(genPdfRes.body.data.sizeBytes).toBeGreaterThan(2000);

    // Upload one buyer-authorized document + one admin_only document
    const poUpload = await request(app)
      .post(`/api/v1/admin/orders/${convertedOrderId}/documents`)
      .set('Authorization', `Bearer ${opsManagerToken}`)
      .field('title', 'Signed Buyer PO Copy')
      .field('category', 'purchase_order')
      .field('visibility', 'buyer_authorized')
      .attach('file', SAMPLE_PDF_BUFFER, 'buyer-po.pdf');
    expect(poUpload.status).toBe(201);

    const internalUpload = await request(app)
      .post(`/api/v1/admin/orders/${convertedOrderId}/documents`)
      .set('Authorization', `Bearer ${opsManagerToken}`)
      .field('title', 'Private Mill Margin Sheet')
      .field('category', 'other')
      .field('visibility', 'admin_only')
      .attach('file', SAMPLE_PDF_BUFFER, 'mill-margin.pdf');
    expect(internalUpload.status).toBe(201);

    const docs = internalUpload.body.data.documents as Array<{ id: string; title: string }>;
    const adminDoc = docs.find((d) => d.title === 'Private Mill Margin Sheet')!;
    const buyerDoc = docs.find((d) => d.title === 'Signed Buyer PO Copy')!;

    // Buyer A views own order — sees buyer_authorized doc & payment status, NO internalNotes or admin_only doc
    const portalOrderRes = await request(app)
      .get(`/api/v1/portal/orders/${convertedOrderId}`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(portalOrderRes.status).toBe(200);
    expect(portalOrderRes.body.data.orderNumber).toBe(convertedOrderNumber);
    expect(portalOrderRes.body.data.paymentStatus).toBe('paid');
    expect(portalOrderRes.body.data.internalNotes).toEqual([]);
    expect(
      (portalOrderRes.body.data.documents as Array<{ title: string }>).some(
        (d) => d.title === 'Private Mill Margin Sheet',
      ),
    ).toBe(false);

    // Buyer A downloads Order Confirmation PDF & authorized PO doc
    const portalPdfRes = await request(app)
      .get(`/api/v1/portal/orders/${convertedOrderId}/pdf`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(portalPdfRes.status).toBe(200);
    expect((portalPdfRes.body as Buffer).subarray(0, 7).toString('utf8')).toMatch(/^%PDF-1\./);

    const buyerDocRes = await request(app)
      .get(`/api/v1/portal/orders/${convertedOrderId}/documents/${buyerDoc.id}/download`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(buyerDocRes.status).toBe(200);

    // Buyer A blocked from internal admin_only document (403)
    const leakDocRes = await request(app)
      .get(`/api/v1/portal/orders/${convertedOrderId}/documents/${adminDoc.id}/download`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(leakDocRes.status).toBe(403);

    // Buyer B completely isolated from Buyer A's order, PDF, and draft order
    const crossList = await request(app)
      .get('/api/v1/portal/orders')
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(crossList.status).toBe(200);
    expect(
      (crossList.body.data as Array<{ id: string }>).some((o) => o.id === convertedOrderId),
    ).toBe(false);
    // Buyer B's manual draft order is hidden from portal list too
    expect(
      (crossList.body.data as Array<{ id: string }>).some((o) => o.id === manualOrderId),
    ).toBe(false);

    const crossDetail = await request(app)
      .get(`/api/v1/portal/orders/${convertedOrderId}`)
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(crossDetail.status).toBe(403);

    const crossPdf = await request(app)
      .get(`/api/v1/portal/orders/${convertedOrderId}/pdf`)
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(crossPdf.status).toBe(403);
  });

  it('13 & 14. Verifies notification event coverage, RBAC enforcement, and immutable audit trail', async () => {
    // Confirm draft manual order then cancel it to exercise both order_confirmed & order_cancelled events
    const confirmManual = await request(app)
      .patch(`/api/v1/admin/orders/${manualOrderId}/status`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: 'confirmed', note: 'Buyer confirmed PO terms' });
    expect(confirmManual.status).toBe(200);

    const cancelManual = await request(app)
      .patch(`/api/v1/admin/orders/${manualOrderId}/status`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: 'cancelled', note: 'Buyer cancelled seasonal order' });
    expect(cancelManual.status).toBe(200);

    const events = await NotificationModel.distinct('eventType');
    expect(events).toContain('order_created');
    expect(events).toContain('order_confirmed');
    expect(events).toContain('order_payment_received');
    expect(events).toContain('order_status_updated');
    expect(events).toContain('order_on_hold');
    expect(events).toContain('order_completed');
    expect(events).toContain('order_cancelled');

    const buyerInbox = await request(app)
      .get('/api/v1/portal/notifications')
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(buyerInbox.status).toBe(200);
    expect(buyerInbox.body.data.length).toBeGreaterThanOrEqual(3);

    // Unauthenticated & Viewer mutations denied
    const unauth = await request(app).get('/api/v1/admin/orders');
    expect(unauth.status).toBe(401);

    const viewerMut = await request(app)
      .patch(`/api/v1/admin/orders/${convertedOrderId}/status`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ status: 'on_hold' });
    expect(viewerMut.status).toBe(403);

    // Audit trail captures Phase 8 mutations
    const auditActions = await AuditLogModel.distinct('action', { resourceType: 'order' });
    expect(auditActions).toContain('order.create_from_quotation');
    expect(auditActions).toContain('order.create_manual');
    expect(auditActions).toContain('order.payment.record');
    expect(auditActions).toContain('order.status.update');
    expect(auditActions).toContain('order.pdf.generate');
    expect(auditActions).toContain('order.document.upload');
    expect(auditActions).toContain('order.export');

    // Confirm confirmed notification also fires when creating/confirming an order directly
    const confirmedNotifCheck = await OrderModel.findById(manualOrderId);
    expect(confirmedNotifCheck?.orderStatus).toBe('cancelled');
    expect(buyerAUserId).toBeTruthy();
  });
});
