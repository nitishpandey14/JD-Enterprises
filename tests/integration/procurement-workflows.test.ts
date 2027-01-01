import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import {
  AuditLogModel,
  connectDatabase,
  disconnectDatabase,
  InventoryItemModel,
  PaymentModel,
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

describe('Phase 9 Acceptance Tests: Suppliers, Procurement Requests, Quotes, POs, GRN, QC, Inventory & Outbound Payments', () => {
  const uploadDir = path.join(os.tmpdir(), `jd-phase9-proc-${Date.now()}`);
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

  const superEmail = 'proc-super@jdenterprises.local';
  const superPassword = 'SuperAdmin!2026';

  let superToken = '';
  let opsToken = '';
  let financeToken = '';
  let viewerToken = '';
  let buyerToken = '';

  let supplier1Id = '';
  let supplier2Id = '';
  let supplierProductId = '';
  let prId = '';
  let quote1Id = '';
  let quote2Id = '';
  let poId = '';
  let poNumber = '';
  let grnFailId = '';
  let grnPartialId = '';

  beforeAll(async () => {
    await fs.mkdir(uploadDir, { recursive: true });
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
    await connectDatabase(mongod.getUri(), 'jd_enterprises_phase9_test');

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

    opsToken = (
      await createAndUnlockStaff(app, superToken, {
        email: 'proc.ops@jdenterprises.local',
        fullName: 'Procurement Specialist',
        password: 'OpsUser!2026',
        roleName: 'operations_manager',
      })
    ).token;

    financeToken = (
      await createAndUnlockStaff(app, superToken, {
        email: 'proc.fin@jdenterprises.local',
        fullName: 'Finance Manager',
        password: 'FinUser!2026',
        roleName: 'finance_manager',
      })
    ).token;

    viewerToken = (
      await createAndUnlockStaff(app, superToken, {
        email: 'proc.view@jdenterprises.local',
        fullName: 'Procurement Auditor',
        password: 'ViewerUser!2026',
        roleName: 'viewer',
      })
    ).token;

    const buyerRole = await RoleModel.findOne({ name: 'buyer' });
    const buyerPasswordHash = await hashPassword('BuyerPass!2026');
    await UserModel.create({
      fullName: 'External Buyer',
      email: 'ext.buyer@importer.local',
      passwordHash: buyerPasswordHash,
      roleId: buyerRole!._id,
      status: 'active',
      mfaEnabled: false,
      mfaEnforced: false,
    });
    const bLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ext.buyer@importer.local', password: 'BuyerPass!2026' });
    buyerToken = bLogin.body.data.accessToken as string;
  }, 60000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) await mongod.stop();
    await fs.rm(uploadDir, { recursive: true, force: true });
  });

  it('AT1 & AT2 & AT3: creates supplier in pending verification (never auto-verified), updates, and explicitly verifies', async () => {
    const res1 = await request(app)
      .post('/api/v1/admin/suppliers')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        companyName: 'Raisen Agro Basmati Mills',
        businessType: 'mill',
        location: 'Raisen',
        state: 'Madhya Pradesh',
        country: 'India',
        email: 'sales@raisen-mills.in',
        phone: '+91 98260 11223',
        productCategories: ['rice', 'soybean'],
        productsSupplied: ['1121 Steam Basmati', 'Yellow Soybean'],
        contacts: [
          {
            name: 'Vikram Tiwari',
            role: 'Mill Director',
            phone: '+91 98260 11223',
            isPrimary: true,
          },
        ],
      });
    expect(res1.status).toBe(201);
    expect(res1.body.data.supplierCode).toMatch(/^JDE-SUP-\d{4}-\d{4}$/);
    expect(res1.body.data.verifiedStatus).toBe('pending');
    supplier1Id = res1.body.data.id;

    // Create second supplier for quotation comparison
    const res2 = await request(app)
      .post('/api/v1/admin/suppliers')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        companyName: 'Malwa Non-GMO Processors',
        businessType: 'processor',
        location: 'Sehore',
        state: 'Madhya Pradesh',
        country: 'India',
        productCategories: ['soybean'],
      });
    expect(res2.status).toBe(201);
    expect(res2.body.data.verifiedStatus).toBe('pending');
    supplier2Id = res2.body.data.id;

    // Update supplier profile + add internal note
    const upd = await request(app)
      .patch(`/api/v1/admin/suppliers/${supplier1Id}`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ region: 'Central Madhya Pradesh Belt' });
    expect(upd.status).toBe(200);
    expect(upd.body.data.region).toBe('Central Madhya Pradesh Belt');

    const noteRes = await request(app)
      .post(`/api/v1/admin/suppliers/${supplier1Id}/notes`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ note: 'Site inspection checked 10 MT/hr Sortex line.' });
    expect(noteRes.status).toBe(200);
    expect(noteRes.body.data.internalNotes.length).toBe(1);

    // Operations viewer cannot verify suppliers (403); super admin explicitly verifies
    const forbiddenVerify = await request(app)
      .post(`/api/v1/admin/suppliers/${supplier1Id}/verify`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ verifiedStatus: 'verified' });
    expect(forbiddenVerify.status).toBe(403);

    const verified = await request(app)
      .post(`/api/v1/admin/suppliers/${supplier1Id}/verify`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ verifiedStatus: 'verified', note: 'Verified physical mill credentials' });
    expect(verified.status).toBe(200);
    expect(verified.body.data.verifiedStatus).toBe('verified');
    expect(verified.body.data.verifiedAt).toBeTruthy();

    // Verify Supplier Private Document upload + download
    const docUpload = await request(app)
      .post(`/api/v1/admin/suppliers/${supplier1Id}/documents`)
      .set('Authorization', `Bearer ${opsToken}`)
      .field('title', 'Sortex Lab Certificate')
      .field('category', 'supplier_compliance')
      .attach('file', SAMPLE_PDF_BUFFER, 'mill-compliance.pdf');
    expect(docUpload.status).toBe(201);
    const uploadedDocId = docUpload.body.data.documents[0].id as string;

    const dl = await request(app)
      .get(`/api/v1/admin/suppliers/${supplier1Id}/documents/${uploadedDocId}/download`)
      .set('Authorization', `Bearer ${opsToken}`);
    expect(dl.status).toBe(200);
  });

  it('AT4: manages Supplier Product Catalogue (Rice & Soybean)', async () => {
    const prod = await request(app)
      .post(`/api/v1/admin/suppliers/${supplier1Id}/products`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        category: 'rice',
        productName: '1121 Steam Basmati Rice',
        grade: 'Sortex Clean Export Grade A',
        specifications: 'Moisture <= 12.5%, Broken <= 1%',
        availableQuantity: 250,
        unit: 'MT',
        packaging: '25 kg PP Woven Bags',
        origin: 'Raisen, Madhya Pradesh, India',
        indicativePrice: 63500,
        currency: 'INR',
      });
    expect(prod.status).toBe(201);
    supplierProductId = prod.body.data.id;
    expect(prod.body.data.availableQuantity).toBe(250);

    const patchProd = await request(app)
      .patch(`/api/v1/admin/suppliers/${supplier1Id}/products/${supplierProductId}`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ indicativePrice: 63000 });
    expect(patchProd.status).toBe(200);
    expect(patchProd.body.data.indicativePrice).toBe(63000);
  });

  it('AT5 & AT6 & AT7 & AT8: creates Procurement Request, records competing supplier quotes, compares them, and approves PR', async () => {
    const prRes = await request(app)
      .post('/api/v1/admin/procurement/requests')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        preferredSupplierIds: [supplier1Id, supplier2Id],
        items: [
          {
            productName: 'Non-GMO Yellow Soybean',
            grade: 'Sortex Food Grade',
            specifications: 'Max 11.0% moisture, 38%+ protein',
            quantity: 25,
            unit: 'MT',
            packagingRequirement: '50 kg PP Woven Bags',
          },
        ],
        submitImmediately: true,
        notes: 'Q1 Dubai buyer allocation sourcing',
      });
    expect(prRes.status).toBe(201);
    prId = prRes.body.data.id;
    expect(prRes.body.data.requestNumber).toMatch(/^JDE-PR-\d{4}-\d{4}$/);

    const validUntil = new Date(Date.now() + 14 * 86_400_000).toISOString();
    const q1 = await request(app)
      .post('/api/v1/admin/procurement/quotations')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        procurementRequestId: prId,
        supplierId: supplier1Id,
        items: [
          {
            productName: 'Non-GMO Yellow Soybean',
            grade: 'Sortex Food Grade',
            packaging: '50 kg PP Woven Bags',
            quantity: 25,
            unit: 'MT',
            unitPrice: 46000,
          },
        ],
        packagingCharges: 5000,
        freightCharges: 15000,
        otherCharges: [],
        currency: 'INR',
        deliveryTerms: 'Delivered Bhopal Warehouse',
        paymentTerms: '25% Advance, 75% After QC',
        validUntil,
        status: 'under_comparison',
      });
    expect(q1.status).toBe(201);
    quote1Id = q1.body.data.id;
    expect(q1.body.data.totalAmount).toBe(25 * 46000 + 20000);

    const q2 = await request(app)
      .post('/api/v1/admin/procurement/quotations')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        procurementRequestId: prId,
        supplierId: supplier2Id,
        items: [
          {
            productName: 'Non-GMO Yellow Soybean',
            grade: 'Sortex Food Grade',
            packaging: '50 kg PP Woven Bags',
            quantity: 25,
            unit: 'MT',
            unitPrice: 48500,
          },
        ],
        packagingCharges: 5000,
        freightCharges: 15000,
        otherCharges: [],
        currency: 'INR',
        deliveryTerms: 'Ex-Mill Sehore',
        paymentTerms: '50% Advance',
        validUntil,
        status: 'under_comparison',
      });
    expect(q2.status).toBe(201);
    quote2Id = q2.body.data.id;

    // Compare quotations side-by-side
    const cmp = await request(app)
      .get(`/api/v1/admin/procurement/quotations/compare?procurementRequestId=${prId}`)
      .set('Authorization', `Bearer ${opsToken}`);
    expect(cmp.status).toBe(200);
    expect(cmp.body.data.quotations.length).toBe(2);
    expect(cmp.body.data.lowestTotalByCurrency[0].quotationId).toBe(quote1Id);

    // Approve PR with winning Supplier 1
    const approveRes = await request(app)
      .post(`/api/v1/admin/procurement/requests/${prId}/approve`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        decision: 'approved',
        selectedSupplierId: supplier1Id,
        note: 'Verified lowest landed delivered Bhopal quote from verified supplier',
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('approved');
  });

  it('AT9: creates Purchase Order from approved quotation, handles revisions & approval, and generates branded PO PDF', async () => {
    const poRes = await request(app)
      .post(`/api/v1/admin/procurement/purchase-orders/from-quotation/${quote1Id}`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ submitForApproval: true });
    expect(poRes.status).toBe(201);
    poId = poRes.body.data.id;
    poNumber = poRes.body.data.poNumber;
    expect(poNumber).toMatch(/^JDE-PO-\d{4}-\d{4}$/);
    expect(poRes.body.data.totalAmount).toBe(1170000);

    // Approve & issue PO
    const poApprove = await request(app)
      .post(`/api/v1/admin/procurement/purchase-orders/${poId}/approve`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ decision: 'approved', issueImmediately: true, note: 'Approved PO for sourcing' });
    expect(poApprove.status).toBe(200);
    expect(poApprove.body.data.status).toBe('issued');

    // Revise PO (snapshots R1 and requires fresh approval)
    const rev = await request(app)
      .post(`/api/v1/admin/procurement/purchase-orders/${poId}/revise`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        revisionNote: 'Updated delivery window note',
        deliveryTerms: 'Delivered Bhopal Warehouse — Dock B',
      });
    expect(rev.status).toBe(200);
    expect(rev.body.data.revisionNumber).toBe(2);
    expect(rev.body.data.status).toBe('pending_approval');
    expect(rev.body.data.revisions.length).toBe(1);

    // Confirm unapproved revised PO blocks GRN creation, then re-approve R2 cleanly
    const blockedGrn = await request(app)
      .post(`/api/v1/admin/procurement/purchase-orders/${poId}/goods-receipts`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ items: [{ poItemIndex: 0, receivedQuantity: 5 }] });
    expect(blockedGrn.status).toBe(400);

    const reApprove = await request(app)
      .post(`/api/v1/admin/procurement/purchase-orders/${poId}/approve`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ decision: 'approved', issueImmediately: true, note: 'Re-approved R2' });
    expect(reApprove.status).toBe(200);
    expect(reApprove.body.data.status).toBe('issued');

    // Generate & stream branded PO PDF
    const pdfGen = await request(app)
      .post(`/api/v1/admin/procurement/purchase-orders/${poId}/generate-pdf`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({});
    expect(pdfGen.status).toBe(200);
    expect(pdfGen.body.data.documentId).toBeTruthy();

    const pdfDl = await request(app)
      .get(`/api/v1/admin/procurement/purchase-orders/${poId}/pdf`)
      .set('Authorization', `Bearer ${opsToken}`);
    expect(pdfDl.status).toBe(200);
    expect(pdfDl.headers['content-type']).toContain('application/pdf');
  });

  it('AT10 & AT11 & AT12 & AT13: records GRNs, blocks uninspected/failed stock, updates inventory STRICTLY for QC-accepted qty', async () => {
    // 1. Goods Receipt Lot A — arrives short (10 MT received of 25 MT ordered), later FAILS QC -> 0 inventory!
    const grn1 = await request(app)
      .post(`/api/v1/admin/procurement/purchase-orders/${poId}/goods-receipts`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        items: [
          {
            poItemIndex: 0,
            receivedQuantity: 10,
            storageLocation: 'Quarantine Bay A',
          },
        ],
        notes: 'First truck arrival',
      });
    expect(grn1.status).toBe(201);
    grnFailId = grn1.body.data.id;
    expect(grn1.body.data.items[0].shortageQuantity).toBe(15);
    expect(grn1.body.data.items[0].acceptedQuantity).toBe(0);
    expect(grn1.body.data.inventoryPosted).toBe(false);

    // Confirm inventory count is STILL 0 before QC inspection!
    expect(await InventoryItemModel.countDocuments({})).toBe(0);

    // Fail QC on Lot A (even if someone inspects as 'fail', acceptedQuantity stays 0 & inventory remains 0!)
    const qcFail = await request(app)
      .post(`/api/v1/admin/procurement/goods-receipts/${grnFailId}/inspect`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        overallResult: 'fail',
        moisturePercent: 16.5,
        packagingCondition: 'Moisture damage observed',
        notes: 'Rejected lot — moisture 16.5% > 11% spec',
      });
    expect(qcFail.status).toBe(200);
    expect(qcFail.body.data.inventoryCreatedCount).toBe(0);
    expect(qcFail.body.data.grn.items[0].acceptedQuantity).toBe(0);
    expect(qcFail.body.data.grn.items[0].rejectedQuantity).toBe(10);
    expect(await InventoryItemModel.countDocuments({})).toBe(0);

    // 2. Goods Receipt Lot B — arrives 20 MT: 18 MT accepted cleanly, 2 MT rejected (torn sacks) -> inventory += 18 MT ONLY!
    const grn2 = await request(app)
      .post(`/api/v1/admin/procurement/purchase-orders/${poId}/goods-receipts`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        items: [
          {
            poItemIndex: 0,
            receivedQuantity: 20,
            storageLocation: 'Bhopal Warehouse Shed 2',
          },
        ],
      });
    expect(grn2.status).toBe(201);
    grnPartialId = grn2.body.data.id;

    const qcConditional = await request(app)
      .post(`/api/v1/admin/procurement/goods-receipts/${grnPartialId}/inspect`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        overallResult: 'conditional',
        productGradeChecked: 'Sortex Food Grade',
        moisturePercent: 10.6,
        brokenGrainPercent: 0.4,
        foreignMatterPercent: 0.1,
        packagingCondition: '90% intact; 40 bags damaged rejected',
        itemDecisions: [
          {
            poItemIndex: 0,
            acceptedQuantity: 18,
            rejectedQuantity: 2,
            storageLocation: 'Bhopal Warehouse Shed 2',
            batchLotRef: 'SOY-BPL-2026-018',
          },
        ],
        notes: 'Accepted 18 MT clean stock; rejected 2 MT damaged sacks',
      });
    expect(qcConditional.status).toBe(200);
    expect(qcConditional.body.data.inventoryCreatedCount).toBe(1);
    expect(qcConditional.body.data.grn.items[0].acceptedQuantity).toBe(18);
    expect(qcConditional.body.data.grn.items[0].rejectedQuantity).toBe(2);

    const invList = await request(app)
      .get('/api/v1/admin/procurement/inventory?category=soybean')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(invList.status).toBe(200);
    expect(invList.body.data.length).toBe(1);
    expect(invList.body.data[0].quantityAvailable).toBe(18);
    expect(invList.body.data[0].batchLotRef).toBe('SOY-BPL-2026-018');
    expect(invList.body.data[0].qcStatus).toBe('conditional');
  });

  it('AT14 & AT15: enforces unverified vs verified supplier payments, reconciliation, RBAC boundaries & audit logs', async () => {
    // Unverified advance does NOT mark PO partially paid or reduce outstandingAmount
    const unverifiedPay = await request(app)
      .post(`/api/v1/admin/procurement/purchase-orders/${poId}/payments`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({
        type: 'advance',
        amount: 300000,
        paidAmount: 300000,
        invoiceNumber: 'SUP-ADV-001',
        method: 'NEFT',
        reference: 'UTR-PENDING-111',
        verified: false,
      });
    expect(unverifiedPay.status).toBe(201);
    expect(unverifiedPay.body.data.paymentStatus).toBe('pending');
    expect(unverifiedPay.body.data.paymentSummary.totalPaid).toBe(0);
    expect(unverifiedPay.body.data.paymentSummary.unverifiedPending).toBe(300000);
    expect(unverifiedPay.body.data.paymentSummary.outstandingAmount).toBe(1170000);

    const paymentId = unverifiedPay.body.data.payments[0].id as string;

    // Verify outbound payment -> PO flips to 'partial' and outstandingAmount reduces by 300,000!
    const verifiedPay = await request(app)
      .patch(`/api/v1/admin/procurement/purchase-orders/${poId}/payments/${paymentId}/verify`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({});
    expect(verifiedPay.status).toBe(200);
    expect(verifiedPay.body.data.paymentStatus).toBe('partial');
    expect(verifiedPay.body.data.paymentSummary.totalPaid).toBe(300000);
    expect(verifiedPay.body.data.paymentSummary.unverifiedPending).toBe(0);
    expect(verifiedPay.body.data.paymentSummary.outstandingAmount).toBe(870000);

    const dbPayment = await PaymentModel.findById(paymentId);
    expect(dbPayment?.direction).toBe('outbound');
    expect(dbPayment?.verified).toBe(true);

    // Dashboard summary check
    const dash = await request(app)
      .get('/api/v1/admin/procurement/dashboard')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.totalSuppliers).toBeGreaterThanOrEqual(2);
    expect(dash.body.data.expenditureByCurrency[0].verifiedPaid).toBe(300000);

    // External buyer CANNOT read suppliers or procurement endpoints (403)
    const buyerDenied = await request(app)
      .get('/api/v1/admin/suppliers')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(buyerDenied.status).toBe(403);

    const buyerProcDenied = await request(app)
      .get('/api/v1/admin/procurement/purchase-orders')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(buyerProcDenied.status).toBe(403);

    // Audit log recorded supplier verification, PO approval, QC inspection & payment verification
    const allAudits = await AuditLogModel.find({}).lean();
    const expectedActions = new Set([
      'supplier.verify',
      'procurement.po.approve',
      'procurement.grn.inspect',
      'procurement.po.payment.verify',
    ]);
    const matchedAudits = allAudits.filter((a) => expectedActions.has(a.action));
    expect(matchedAudits.length).toBeGreaterThanOrEqual(4);
  });
});
