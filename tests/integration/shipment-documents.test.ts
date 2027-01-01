import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import {
  AuditLogModel,
  BuyerModel,
  connectDatabase,
  disconnectDatabase,
  DocumentModel,
  NotificationModel,
  OrderModel,
  RoleModel,
  runSeeders,
  ShipmentModel,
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

const INVALID_HTML_BUFFER = Buffer.from(
  '<!doctype html><html><script>alert(1)</script></html>',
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

describe('Phase 10 Acceptance Tests: Shipment Management, Export Docs, PDF Generation & Private Doc Authorization', () => {
  const uploadDir = path.join(os.tmpdir(), `jd-phase10-shipments-${Date.now()}`);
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

  const superEmail = 'shp-super@jdenterprises.local';
  const superPassword = 'SuperAdmin!2026';

  let superToken = '';
  let opsToken = '';
  let contentEditorToken = '';
  let buyerAToken = '';
  let buyerBToken = '';

  let buyerAId = '';
  let buyerBId = '';
  let buyerAUserId = '';
  let orderAId = '';
  let shipmentId = '';
  let shipmentNumber = '';
  let ciDocId = '';
  let siDocId = '';
  let uploadedPhytoDocId = '';

  beforeAll(async () => {
    await fs.mkdir(uploadDir, { recursive: true });
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
    await connectDatabase(mongod.getUri(), 'jd_enterprises_phase10_test');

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
      email: 'ops.shp@jdenterprises.local',
      fullName: 'Logistics Lead',
      password: 'OpsUser!2026',
      roleName: 'operations_manager',
    });
    opsToken = ops.token;

    const editor = await createAndUnlockStaff(app, superToken, {
      email: 'editor.shp@jdenterprises.local',
      fullName: 'CMS Editor',
      password: 'EditorUser!2026',
      roleName: 'content_editor',
    });
    contentEditorToken = editor.token;

    const buyerRole = await RoleModel.findOne({ name: 'buyer' });
    expect(buyerRole).not.toBeNull();

    const bARes = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        companyName: 'Red Sea Foods Trading LLC',
        country: 'UAE',
        city: 'Dubai',
        primaryEmail: 'import@redseafoods.ae',
        phone: '+971 50 998 1122',
        destinationPorts: ['Jebel Ali'],
      });
    expect(bARes.status).toBe(201);
    buyerAId = bARes.body.data.id as string;

    const bBRes = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        companyName: 'Doha Harvest Imports WLL',
        country: 'Qatar',
        primaryEmail: 'supply@dohaharvest.qa',
        phone: '+974 55 111 222',
        destinationPorts: ['Hamad Port'],
      });
    expect(bBRes.status).toBe(201);
    buyerBId = bBRes.body.data.id as string;

    const buyerHash = await hashPassword('PortalBuyer!2026');
    const uA = await UserModel.create({
      email: 'buyer.a@redseafoods.ae',
      fullName: 'Omar Haddad',
      passwordHash: buyerHash,
      roleId: buyerRole!._id,
      buyerId: buyerAId,
      status: 'active',
      mfaEnabled: false,
    });
    buyerAUserId = String(uA._id);

    await UserModel.create({
      email: 'buyer.b@dohaharvest.qa',
      fullName: 'Nasser Al Thani',
      passwordHash: buyerHash,
      roleId: buyerRole!._id,
      buyerId: buyerBId,
      status: 'active',
      mfaEnabled: false,
    });

    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'buyer.a@redseafoods.ae', password: 'PortalBuyer!2026' });
    buyerAToken = loginA.body.data.accessToken as string;

    const loginB = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'buyer.b@dohaharvest.qa', password: 'PortalBuyer!2026' });
    buyerBToken = loginB.body.data.accessToken as string;

    // Create manual export order ready for shipment for Buyer A
    const orderRes = await request(app)
      .post('/api/v1/admin/orders')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        buyerId: buyerAId,
        items: [
          {
            productName: '1121 Steam Basmati Rice',
            grade: 'Sortex Export Grade A',
            specifications: 'Moisture <= 12.5%, Broken <= 1%',
            packaging: '25 kg PP Woven Bags',
            quantity: 25,
            unit: 'MT',
            unitPrice: 1200,
          },
        ],
        currency: 'USD',
        freightCharges: 1500,
        insuranceCharges: 250,
        incoterm: 'CIF',
        portOfLoading: 'Nhava Sheva',
        destinationPort: 'Jebel Ali',
        destinationCountry: 'UAE',
        paymentTerms: '30% Advance, 70% against B/L Scan',
        initialStatus: 'confirmed',
        poReference: 'PO-RSF-2026-01',
      });
    expect(orderRes.status).toBe(201);
    orderAId = orderRes.body.data.id as string;

    for (const st of ['procurement_in_progress', 'ready_for_shipment']) {
      const tr = await request(app)
        .patch(`/api/v1/admin/orders/${orderAId}/status`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ status: st, note: `Prepared for ${st}` });
      expect(tr.status).toBe(200);
    }
  }, 60000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) await mongod.stop();
    await fs.rm(uploadDir, { recursive: true, force: true });
  }, 30000);

  it('1. Configures export checklist template & schedules Shipment linked to Export Order', async () => {
    // Verify configurable checklist seeded & customizable
    const getCfg = await request(app)
      .get('/api/v1/admin/documents/checklist-config')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(getCfg.status).toBe(200);
    expect(getCfg.body.data.items.length).toBeGreaterThanOrEqual(5);

    const updatedItems = [
      ...getCfg.body.data.items,
      {
        code: 'fumigation_cert',
        label: 'Phytosanitary & Fumigation Attestation',
        category: 'fumigation_certificate',
        required: true,
        enabled: true,
        buyerVisibleByDefault: true,
        sortOrder: getCfg.body.data.items.length + 1,
      },
    ];
    const patchCfg = await request(app)
      .patch('/api/v1/admin/documents/checklist-config')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ items: updatedItems });
    expect(patchCfg.status).toBe(200);
    expect(
      (patchCfg.body.data.items as Array<{ code: string }>).some(
        (i) => i.code === 'fumigation_cert',
      ),
    ).toBe(true);

    // Schedule shipment
    const outboxBefore = emailService.getMemoryOutbox().length;
    const shpRes = await request(app)
      .post('/api/v1/admin/shipments')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        orderId: orderAId,
        shippingLine: 'MSC Mediterranean Shipping',
        vesselName: 'MSC Ariana',
        voyageNumber: 'V412W',
        bookingReference: 'BKG-JNPT-8891',
        containerType: '1 x 20ft FCL',
        containerNumbers: ['MSCU5567891'],
        sealNumbers: ['SL-IND-4421'],
        trackingReference: 'TRK-MSC-8891',
        estimatedDeparture: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        estimatedArrival: new Date(Date.now() + 9 * 86_400_000).toISOString(),
      });

    expect(shpRes.status).toBe(201);
    shipmentId = shpRes.body.data.id as string;
    shipmentNumber = shpRes.body.data.shipmentNumber as string;
    expect(shipmentNumber).toMatch(/^JDE-SHP-\d{4}-\d{4}$/);
    expect(shpRes.body.data.netWeightKg).toBe(25000);
    expect(shpRes.body.data.packagesCount).toBe(1000);
    expect(
      (shpRes.body.data.checklist as Array<{ code: string }>).some(
        (c) => c.code === 'fumigation_cert',
      ),
    ).toBe(true);
    expect(emailService.getMemoryOutbox().length).toBeGreaterThan(outboxBefore);
  });

  it('2. Updates vessel/B/L details, enforces valid vs invalid transitions, logs milestones & syncs Order lifecycle', async () => {
    const patchRes = await request(app)
      .patch(`/api/v1/admin/shipments/${shipmentId}`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        billOfLadingNumber: 'MEDUIN889122',
        shippingInstructionsNotes: 'Clean shipped on board B/L; notify Red Sea Foods Dubai',
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.billOfLadingNumber).toBe('MEDUIN889122');

    // Invalid skip scheduled -> delivered blocked
    const invalidTr = await request(app)
      .patch(`/api/v1/admin/shipments/${shipmentId}/status`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ status: 'delivered' });
    expect(invalidTr.status).toBe(400);
    expect(invalidTr.body.error.code).toBe('INVALID_SHIPMENT_TRANSITION');

    // Valid transition: scheduled -> stuffing -> gate_in -> departed
    for (const nextSt of ['stuffing', 'gate_in', 'departed']) {
      const tr = await request(app)
        .patch(`/api/v1/admin/shipments/${shipmentId}/status`)
        .set('Authorization', `Bearer ${opsToken}`)
        .send({
          status: nextSt,
          location: 'Nhava Sheva GTI Terminal',
          note: `Moved to ${nextSt}`,
          notifyBuyer: nextSt === 'departed',
          syncOrderStatus: true,
        });
      expect(tr.status).toBe(200);
      expect(tr.body.data.status).toBe(nextSt);
    }

    // Linked order automatically advanced ready_for_shipment -> shipment_in_progress
    const ordCheck = await OrderModel.findById(orderAId);
    expect(ordCheck!.orderStatus).toBe('shipment_in_progress');

    // Add manual shipping milestone + internal note
    const msRes = await request(app)
      .post(`/api/v1/admin/shipments/${shipmentId}/milestones`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        code: 'STRAIT_PASSAGE',
        title: 'Vessel Entered Arabian Sea Corridor',
        location: 'Arabian Sea',
        notes: 'On schedule for Jebel Ali berthing',
        notifyBuyer: true,
      });
    expect(msRes.status).toBe(201);
    expect(
      (msRes.body.data.milestones as Array<{ code: string }>).some(
        (m) => m.code === 'STRAIT_PASSAGE',
      ),
    ).toBe(true);

    const noteRes = await request(app)
      .post(`/api/v1/admin/shipments/${shipmentId}/notes`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ note: 'INTERNAL ONLY: CHA settled port handling fee INR 14,500' });
    expect(noteRes.status).toBe(201);
    expect(noteRes.body.data.internalNotes).toHaveLength(1);

    // Notification persisted for Buyer A
    const notifCount = await NotificationModel.countDocuments({
      recipientUserId: buyerAUserId,
      eventType: 'shipment_milestone',
    });
    expect(notifCount).toBeGreaterThanOrEqual(2);
  });

  it('3. Generates branded Commercial Invoice, Packing List & Shipping Instructions PDFs and updates checklist', async () => {
    const ciRes = await request(app)
      .post(`/api/v1/admin/shipments/${shipmentId}/pdfs/commercial_invoice`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        hsCode: '1006.30.20',
        notifyParty: 'Red Sea Logistics Customs Desk',
        visibility: 'buyer_authorized',
      });
    expect(ciRes.status).toBe(201);
    expect(ciRes.body.data.documentNumber).toMatch(/^JDE-CI-\d{4}-\d{4}$/);
    ciDocId = ciRes.body.data.documentId as string;

    const plRes = await request(app)
      .post(`/api/v1/admin/shipments/${shipmentId}/pdfs/packing_list`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        marksAndNumbers: 'JD ENTERPRISES / JEBEL ALI / 1000 BAGS',
        visibility: 'buyer_authorized',
      });
    expect(plRes.status).toBe(201);
    expect(plRes.body.data.documentNumber).toMatch(/^JDE-PL-\d{4}-\d{4}$/);

    // Shipping Instructions defaults to admin_only private visibility
    const siRes = await request(app)
      .post(`/api/v1/admin/shipments/${shipmentId}/pdfs/shipping_instructions`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({});
    expect(siRes.status).toBe(201);
    siDocId = siRes.body.data.documentId as string;

    // Verify real %PDF-1. binary downloaded via Admin API
    const ciDl = await request(app)
      .get(`/api/v1/admin/documents/${ciDocId}/download`)
      .set('Authorization', `Bearer ${opsToken}`)
      .responseType('blob');
    expect(ciDl.status).toBe(200);
    expect(ciDl.headers['content-type']).toContain('application/pdf');
    const ciBuf = Buffer.isBuffer(ciDl.body) ? ciDl.body : Buffer.from(ciDl.body);
    expect(ciBuf.subarray(0, 7).toString('utf8')).toMatch(/^%PDF-1\./);

    // Checklist items auto-verified when PDFs generated
    const updatedSh = await ShipmentModel.findById(shipmentId);
    const ciCheck = updatedSh!.checklist.find((i) => i.code === 'commercial_invoice');
    const plCheck = updatedSh!.checklist.find((i) => i.code === 'packing_list');
    expect(ciCheck?.status).toBe('verified');
    expect(plCheck?.status).toBe('verified');
    expect(String(ciCheck?.documentId)).toBe(ciDocId);
  });

  it('4. Uploads private export document with magic-byte check, approves checklist status, and deletes safely', async () => {
    // Reject HTML/script spoofed as PDF
    const badUpload = await request(app)
      .post('/api/v1/admin/documents/upload')
      .set('Authorization', `Bearer ${opsToken}`)
      .field('title', 'Malicious Script')
      .field('category', 'phytosanitary_certificate')
      .attach('file', INVALID_HTML_BUFFER, {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });
    expect(badUpload.status).toBe(400);

    // Upload valid Phytosanitary PDF linked to checklist
    const goodUpload = await request(app)
      .post('/api/v1/admin/documents/upload')
      .set('Authorization', `Bearer ${opsToken}`)
      .field('title', 'APEDA Phytosanitary Certificate #PHY-772')
      .field('category', 'phytosanitary_certificate')
      .field('visibility', 'buyer_authorized')
      .field('shipmentId', shipmentId)
      .field('checklistItemCode', 'phytosanitary_certificate')
      .field('checklistStatus', 'submitted')
      .attach('file', SAMPLE_PDF_BUFFER, 'phyto-772.pdf');
    expect(goodUpload.status).toBe(201);
    uploadedPhytoDocId = goodUpload.body.data.id as string;

    // Approve document & checklist status
    const approveDoc = await request(app)
      .patch(`/api/v1/admin/documents/${uploadedPhytoDocId}/checklist`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ checklistStatus: 'approved' });
    expect(approveDoc.status).toBe(200);
    expect(approveDoc.body.data.checklistStatus).toBe('approved');

    // Also test direct delete by super_admin unlinks checklist cleanly
    const tempUpload = await request(app)
      .post('/api/v1/admin/documents/upload')
      .set('Authorization', `Bearer ${superToken}`)
      .field('title', 'Draft Quality Annex')
      .field('category', 'quality_report')
      .field('visibility', 'admin_only')
      .field('shipmentId', shipmentId)
      .field('checklistItemCode', 'quality_report')
      .attach('file', SAMPLE_PDF_BUFFER, 'temp-qc.pdf');
    expect(tempUpload.status).toBe(201);
    const tempDocId = tempUpload.body.data.id as string;

    const delRes = await request(app)
      .delete(`/api/v1/admin/documents/${tempDocId}`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(delRes.status).toBe(200);
    expect(await DocumentModel.findById(tempDocId)).toBeNull();
  });

  it('5. Enforces strict document authorization (401/403) and strict Buyer Portal tenant isolation', async () => {
    // 401 when unauthenticated
    const unauthAdminDl = await request(app).get(`/api/v1/admin/documents/${ciDocId}/download`);
    expect(unauthAdminDl.status).toBe(401);

    const unauthPortalDl = await request(app).get(`/api/v1/portal/documents/${ciDocId}/download`);
    expect(unauthPortalDl.status).toBe(401);

    // 403 when staff role lacks documents/shipments permissions
    const forbiddenEditor = await request(app)
      .get(`/api/v1/admin/documents/${ciDocId}/download`)
      .set('Authorization', `Bearer ${contentEditorToken}`);
    expect(forbiddenEditor.status).toBe(403);

    const forbiddenOpsDelete = await request(app)
      .delete(`/api/v1/admin/documents/${ciDocId}`)
      .set('Authorization', `Bearer ${opsToken}`);
    // operations_manager intentionally does not hold documents:delete (reserved for admin/super_admin)
    expect(forbiddenOpsDelete.status).toBe(403);

    // Buyer A views own shipment (with internal notes & admin_only SI redacted) and downloads Buyer-authorized CI PDF
    const buyerAShp = await request(app)
      .get(`/api/v1/portal/shipments/${shipmentId}`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(buyerAShp.status).toBe(200);
    expect(buyerAShp.body.data.internalNotes).toEqual([]);
    const buyerDocIds = (buyerAShp.body.data.documents as Array<{ id: string }>).map((d) => d.id);
    expect(buyerDocIds).toContain(ciDocId);
    expect(buyerDocIds).toContain(uploadedPhytoDocId);
    expect(buyerDocIds).not.toContain(siDocId); // admin_only must NEVER leak to buyer!

    const buyerACiDl = await request(app)
      .get(`/api/v1/portal/documents/${ciDocId}/download`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .responseType('blob');
    expect(buyerACiDl.status).toBe(200);

    // Buyer A attempting to download own admin_only Shipping Instructions gets 403 FORBIDDEN!
    const buyerAAdminOnlyBlock = await request(app)
      .get(`/api/v1/portal/documents/${siDocId}/download`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(buyerAAdminOnlyBlock.status).toBe(403);

    // Buyer B strict tenant isolation across shipment list, shipment detail, document list & document download
    const buyerBList = await request(app)
      .get('/api/v1/portal/shipments')
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(buyerBList.status).toBe(200);
    expect(buyerBList.body.data).toEqual([]);

    const buyerBShp = await request(app)
      .get(`/api/v1/portal/shipments/${shipmentId}`)
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(buyerBShp.status).toBe(403);

    const buyerBDocs = await request(app)
      .get('/api/v1/portal/documents')
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(buyerBDocs.status).toBe(200);
    expect(buyerBDocs.body.data).toEqual([]);

    const buyerBDlBlock = await request(app)
      .get(`/api/v1/portal/documents/${ciDocId}/download`)
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(buyerBDlBlock.status).toBe(403);
  });

  it('6. Computes live Shipment Dashboard KPIs, exports CSV, and writes immutable Audit Logs', async () => {
    const dashRes = await request(app)
      .get('/api/v1/admin/shipments/dashboard')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(dashRes.status, JSON.stringify(dashRes.body)).toBe(200);
    expect(dashRes.body.data.totalShipments).toBe(1);
    expect(dashRes.body.data.inTransitCount).toBe(1);
    expect(dashRes.body.data.totalDocuments).toBeGreaterThanOrEqual(4);
    expect(dashRes.body.data.buyerAuthorizedDocuments).toBeGreaterThanOrEqual(3);

    const csvRes = await request(app)
      .get('/api/v1/admin/shipments/export')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain(shipmentNumber);
    expect(csvRes.text).toContain('Red Sea Foods Trading LLC');

    const searchShip = await request(app)
      .get('/api/v1/admin/shipments?search=MEDUIN889122')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(searchShip.status).toBe(200);
    expect(searchShip.body.data).toHaveLength(1);

    const searchDocs = await request(app)
      .get('/api/v1/admin/documents?search=Commercial')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(searchDocs.status).toBe(200);
    expect(searchDocs.body.data.length).toBeGreaterThanOrEqual(1);

    const auditRows = await AuditLogModel.find({}).select('action').lean();
    const expectedActions = new Set([
      'shipment.create',
      'shipment.status_change',
      'shipment.pdf.commercial_invoice',
      'document.upload',
      'document.download',
      'document.delete',
    ]);
    const matchedAudits = auditRows.filter((a) => expectedActions.has(a.action));
    expect(matchedAudits.length).toBeGreaterThanOrEqual(5);
  });
});
