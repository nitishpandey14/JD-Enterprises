import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import {
  BuyerModel,
  connectDatabase,
  disconnectDatabase,
  NotificationModel,
  QuotationModel,
  RfqModel,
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

describe('Phase 7 Acceptance Tests: RFQ & Quotation Workflows + Buyer Portal Response', () => {
  const uploadDir = path.join(os.tmpdir(), `jd-phase7-rfq-qt-${Date.now()}`);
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

  const superEmail = 'qt-super@jdenterprises.local';
  const superPassword = 'SuperAdmin!2026';

  let superToken = '';
  let salesExecToken = '';
  let viewerToken = '';

  let buyerAId = '';
  let buyerBId = '';
  let buyerAToken = '';
  let buyerBToken = '';

  let portalRfqId = '';
  let enquiryIdForRfq = '';
  let convertedRfqId = '';

  let quotation1Id = '';
  let quote1Number = '';
  let quotation2Id = '';

  beforeAll(async () => {
    await fs.mkdir(uploadDir, { recursive: true });
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
    await connectDatabase(mongod.getUri(), 'jd_enterprises_phase7_test');

    await runSeeders({ email: superEmail, password: superPassword });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: superEmail, password: superPassword });
    const setupToken = loginRes.body.data.accessToken as string;
    const mfaSetup = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${setupToken}`)
      .send({});
    const code = generateTotpCode(mfaSetup.body.data.manualEntryKey as string);
    const mfaVerify = await request(app)
      .post('/api/v1/auth/mfa/verify-setup')
      .set('Authorization', `Bearer ${setupToken}`)
      .send({ code });
    superToken = mfaVerify.body.data.accessToken as string;

    salesExecToken = (
      await createAndUnlockStaff(app, superToken, {
        email: 'sales.p7@jdenterprises.local',
        fullName: 'Phase7 Sales Exec',
        password: 'SalesPassword!2026',
        roleName: 'sales_executive',
      })
    ).token;

    viewerToken = (
      await createAndUnlockStaff(app, superToken, {
        email: 'viewer.p7@jdenterprises.local',
        fullName: 'Phase7 Viewer',
        password: 'ViewerPassword!2026',
        roleName: 'viewer',
      })
    ).token;

    // Create two isolated Buyer records & Portal logins
    const bARes = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        companyName: 'Emirates Pearl Foodstuff LLC',
        country: 'UAE',
        city: 'Dubai',
        primaryEmail: 'procurement@emiratespearl.ae',
        phone: '+971501119900',
        preferredIncoterms: 'CIF',
        preferredCurrency: 'USD',
        destinationPorts: ['Jebel Ali'],
        onboardingStatus: 'active',
      });
    expect(bARes.status).toBe(201);
    buyerAId = bARes.body.data.id as string;

    const bBRes = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        companyName: 'Doha Oasis Grains Co',
        country: 'Qatar',
        city: 'Doha',
        primaryEmail: 'buying@dohaoasis.qa',
        phone: '+97455112233',
        preferredIncoterms: 'CFR',
        preferredCurrency: 'USD',
        destinationPorts: ['Hamad Port'],
        onboardingStatus: 'active',
      });
    expect(bBRes.status).toBe(201);
    buyerBId = bBRes.body.data.id as string;

    const buyerRole = await RoleModel.findOne({ name: 'buyer' });
    expect(buyerRole).not.toBeNull();

    await UserModel.create({
      email: 'buyer-a@emiratespearl.ae',
      fullName: 'Rashid Al Maktoum',
      passwordHash: await hashPassword('BuyerPortal!2026'),
      roleId: buyerRole!._id,
      buyerId: buyerAId,
      status: 'active',
      mfaEnabled: false,
    });

    await UserModel.create({
      email: 'buyer-b@dohaoasis.qa',
      fullName: 'Khalid Al Thani',
      passwordHash: await hashPassword('BuyerPortal!2026'),
      roleId: buyerRole!._id,
      buyerId: buyerBId,
      status: 'active',
      mfaEnabled: false,
    });

    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'buyer-a@emiratespearl.ae', password: 'BuyerPortal!2026' });
    buyerAToken = loginA.body.data.accessToken as string;

    const loginB = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'buyer-b@dohaoasis.qa', password: 'BuyerPortal!2026' });
    buyerBToken = loginB.body.data.accessToken as string;
  }, 60_000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) {
      await mongod.stop();
    }
    await fs.rm(uploadDir, { recursive: true, force: true });
  });

  it('1 & 3. Creates multi-product RFQ from Buyer Portal with attachment, unique JDE-RFQ ID, and triggers notifications', async () => {
    const outboxBefore = emailService.getMemoryOutbox().length;

    const attRes = await request(app)
      .post('/api/v1/portal/rfqs/attachments')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .attach('file', SAMPLE_PDF_BUFFER, {
        filename: 'emirates-bag-artwork.pdf',
        contentType: 'application/pdf',
      });
    expect(attRes.status).toBe(201);
    const attDocId = attRes.body.data.documentId as string;

    const createRes = await request(app)
      .post('/api/v1/portal/rfqs')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        submitImmediately: true,
        destinationCountry: 'UAE',
        destinationPort: 'Jebel Ali',
        incoterm: 'CIF',
        paymentPreferences: '30% Advance TT, 70% Against Copy BL',
        buyerNotes: 'Require SGS lab moisture report before loading.',
        attachmentIds: [attDocId],
        items: [
          {
            productName: '1121 Steam Basmati Rice',
            grade: 'Export Grade A',
            specifications: 'Max moisture 12.5%, broken max 1%',
            quantity: 50,
            unit: 'MT',
            packagingRequirement: '25 kg PP Woven Bags',
          },
          {
            productName: 'Non-GMO Yellow Soybean',
            grade: 'Food Grade',
            specifications: 'Protein min 39%',
            quantity: 25,
            unit: 'MT',
            packagingRequirement: '50 kg Jute Bags',
          },
        ],
      });

    expect(createRes.status).toBe(201);
    portalRfqId = createRes.body.data.id as string;
    expect(createRes.body.data.rfqNumber).toMatch(/^JDE-RFQ-\d{4}-\d{4,}$/);
    expect(createRes.body.data.items).toHaveLength(2);
    expect(createRes.body.data.attachments).toHaveLength(1);
    expect(createRes.body.data.status).toBe('submitted');

    // Notifications: admin alert + buyer ack
    const outboxAfter = emailService.getMemoryOutbox();
    expect(outboxAfter.length).toBeGreaterThanOrEqual(outboxBefore + 2);
  });

  it('2. Converts an existing Enquiry into an RFQ maintaining Enquiry -> Buyer -> RFQ links', async () => {
    const enqCreate = await request(app)
      .post('/api/v1/admin/crm/enquiries')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        type: 'rfq',
        source: 'manual_admin',
        companyName: 'Emirates Pearl Foodstuff LLC',
        contactName: 'Rashid Al Maktoum',
        email: 'procurement@emiratespearl.ae',
        phone: '+971501119900',
        country: 'UAE',
        productInterest: '1121 Golden Sella Basmati Rice',
        quantity: '40 MT',
        packagingRequirement: '40 kg Jute Bags',
        preferredIncoterm: 'CIF',
        destinationPort: 'Jebel Ali',
        buyerId: buyerAId,
        message: 'Enquiry for 40 MT Golden Sella Rice ready for formal RFQ conversion.',
      });
    expect(enqCreate.status).toBe(201);
    enquiryIdForRfq = enqCreate.body.data.id as string;

    const convRes = await request(app)
      .post(`/api/v1/admin/rfqs/from-enquiry/${enquiryIdForRfq}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({});
    expect(convRes.status).toBe(201);
    convertedRfqId = convRes.body.data.id as string;
    expect(convRes.body.data.enquiry.id).toBe(enquiryIdForRfq);
    expect(convRes.body.data.buyer.id).toBe(buyerAId);
    expect(convRes.body.data.source).toBe('converted_enquiry');

    // Duplicate conversion prevented cleanly
    const dupConv = await request(app)
      .post(`/api/v1/admin/rfqs/from-enquiry/${enquiryIdForRfq}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({});
    expect(dupConv.status).toBe(409);
  });

  it('4, 5 & 6. Validates pricing/quantities server-side, creates quotation from RFQ, and generates real branded PDF', async () => {
    // Reject invalid negative quantity
    const badRes = await request(app)
      .post('/api/v1/admin/quotations')
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({
        buyerId: buyerAId,
        rfqId: portalRfqId,
        currency: 'USD',
        incoterm: 'CIF',
        portOfLoading: 'Mundra Port, India',
        destinationPort: 'Jebel Ali',
        paymentTerms: '30% Advance TT, 70% Against Copy BL',
        validUntil: new Date(Date.now() + 14 * 86_400_000).toISOString(),
        items: [
          {
            productName: '1121 Steam Basmati Rice',
            grade: 'Export Grade A',
            packaging: '25 kg PP Woven Bags',
            quantity: -5,
            unit: 'MT',
            unitPrice: 1100,
          },
        ],
      });
    expect(badRes.status).toBe(400);

    // Client tries passing bogus totalAmount/subtotal -> server calculates exact true figures!
    const createQt = await request(app)
      .post('/api/v1/admin/quotations')
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({
        buyerId: buyerAId,
        rfqId: portalRfqId,
        currency: 'USD',
        packagingCharges: 300,
        freightCharges: 2200,
        insuranceCharges: 150,
        otherCharges: [{ label: 'SGS Inspection', amount: 250 }],
        subtotal: 1,
        totalAmount: 1,
        incoterm: 'CIF',
        portOfLoading: 'Mundra Port, India',
        destinationPort: 'Jebel Ali',
        paymentTerms: '30% Advance TT, 70% Against Copy BL',
        validUntil: new Date(Date.now() + 14 * 86_400_000).toISOString(),
        notes: 'First official multi-commodity quotation.',
        items: [
          {
            productName: '1121 Steam Basmati Rice',
            grade: 'Export Grade A',
            specifications: 'Max moisture 12.5%, broken max 1%',
            packaging: '25 kg PP Woven Bags',
            quantity: 50,
            unit: 'MT',
            unitPrice: 1100,
          },
          {
            productName: 'Non-GMO Yellow Soybean',
            grade: 'Food Grade',
            specifications: 'Protein min 39%',
            packaging: '50 kg Jute Bags',
            quantity: 25,
            unit: 'MT',
            unitPrice: 600,
          },
        ],
      });

    expect(createQt.status).toBe(201);
    quotation1Id = createQt.body.data.id as string;
    quote1Number = createQt.body.data.quoteNumber as string;
    expect(quote1Number).toMatch(/^JDE-QT-\d{4}-\d{4,}$/);
    // Server math: 50*1100 (55000) + 25*600 (15000) = 70000; charges = 2900; total = 72900
    expect(createQt.body.data.subtotal).toBe(70000);
    expect(createQt.body.data.chargesTotal).toBe(2900);
    expect(createQt.body.data.totalAmount).toBe(72900);
    expect(createQt.body.data.status).toBe('draft');

    // Generate PDF explicitly and download binary
    const genPdfRes = await request(app)
      .post(`/api/v1/admin/quotations/${quotation1Id}/generate-pdf`)
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({});
    expect(genPdfRes.status).toBe(200);
    expect(genPdfRes.body.data.filename).toContain(quote1Number);

    const dlPdfRes = await request(app)
      .get(`/api/v1/admin/quotations/${quotation1Id}/pdf`)
      .set('Authorization', `Bearer ${salesExecToken}`)
      .responseType('blob');
    expect(dlPdfRes.status).toBe(200);
    expect(dlPdfRes.headers['content-type']).toContain('application/pdf');
    const pdfBuf = Buffer.isBuffer(dlPdfRes.body) ? dlPdfRes.body : Buffer.from(dlPdfRes.body);
    expect(pdfBuf.subarray(0, 7).toString('utf8')).toMatch(/^%PDF-1\./);
  });

  it('7, 8 & 9. Sends quotation, hides draft beforehand, allows buyer PDF download, and handles clarification request', async () => {
    // Draft must NOT be accessible by Buyer before sending
    const draftProbe = await request(app)
      .get(`/api/v1/portal/quotations/${quotation1Id}`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(draftProbe.status).toBe(403);

    const outboxBefore = emailService.getMemoryOutbox().length;
    const sendRes = await request(app)
      .post(`/api/v1/admin/quotations/${quotation1Id}/send`)
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({ messageToBuyer: 'Please review our official offer for Jebel Ali.' });

    expect(sendRes.status).toBe(200);
    expect(sendRes.body.data.status).toBe('sent');
    expect(sendRes.body.data.revisions).toHaveLength(1);
    expect(emailService.getMemoryOutbox().length).toBeGreaterThan(outboxBefore);

    // Linked RFQ status became 'quoted'
    const rfqCheck = await RfqModel.findById(portalRfqId);
    expect(rfqCheck!.status).toBe('quoted');

    // Buyer A views sent quotation & downloads PDF
    const portalList = await request(app)
      .get('/api/v1/portal/quotations')
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(portalList.status).toBe(200);
    expect((portalList.body.data as Array<{ id: string }>).some((q) => q.id === quotation1Id)).toBe(
      true,
    );

    const portalPdf = await request(app)
      .get(`/api/v1/portal/quotations/${quotation1Id}/pdf`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .responseType('blob');
    expect(portalPdf.status).toBe(200);
    const pBuf = Buffer.isBuffer(portalPdf.body) ? portalPdf.body : Buffer.from(portalPdf.body);
    expect(pBuf.subarray(0, 7).toString('utf8')).toMatch(/^%PDF-1\./);

    // Buyer A requests clarification
    const clarRes = await request(app)
      .post(`/api/v1/portal/quotations/${quotation1Id}/respond`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        action: 'clarification_requested',
        note: 'Can freight charges be lowered for 50 MT full vessel container load?',
      });
    expect(clarRes.status).toBe(200);
    expect(clarRes.body.data.status).toBe('clarification_required');
  });

  it('12, 13 & 10. Creates Revision #2 while keeping Rev #1 snapshot immutable, sends revision, and records Buyer Acceptance timestamp & identity', async () => {
    // Editing sent quotation directly is blocked (409 QUOTATION_LOCKED)
    const directPatchBlocked = await request(app)
      .patch(`/api/v1/admin/quotations/${quotation1Id}`)
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({ freightCharges: 1500 });
    expect(directPatchBlocked.status).toBe(409);

    // Create Revision #2 cleanly
    const reviseRes = await request(app)
      .post(`/api/v1/admin/quotations/${quotation1Id}/revise`)
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({
        freightCharges: 1800,
        revisionNote: 'Reduced sea freight per shipping line contract for Jebel Ali',
      });
    expect(reviseRes.status).toBe(200);
    expect(reviseRes.body.data.revisionNumber).toBe(2);
    expect(reviseRes.body.data.totalAmount).toBe(72500);
    expect(reviseRes.body.data.status).toBe('draft');
    // Rev #1 snapshot MUST still have original totalAmount 72900 untouched!
    const rev1Snap = (reviseRes.body.data.revisions as Array<{ revisionNumber: number; totalAmount: number }>).find(
      (r) => r.revisionNumber === 1,
    );
    expect(rev1Snap?.totalAmount).toBe(72900);

    // Send Rev #2 -> status becomes 'revised', dispatches quotation_revision email
    const sendRev2 = await request(app)
      .post(`/api/v1/admin/quotations/${quotation1Id}/send`)
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({ messageToBuyer: 'Updated Rev #2 with discounted sea freight.' });
    expect(sendRev2.status).toBe(200);
    expect(sendRev2.body.data.status).toBe('revised');
    expect(sendRev2.body.data.revisions).toHaveLength(2);

    // Compare Rev #1 vs Rev #2
    const compRes = await request(app)
      .get(`/api/v1/portal/quotations/${quotation1Id}/compare?from=1&to=2`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(compRes.status).toBe(200);
    expect(
      (compRes.body.data.changes as Array<{ field: string }>).some(
        (c) => c.field === 'freightCharges',
      ),
    ).toBe(true);

    // Buyer A Accepts Quotation Rev #2 cleanly
    const acceptRes = await request(app)
      .post(`/api/v1/portal/quotations/${quotation1Id}/respond`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        action: 'accepted',
        note: 'Confirmed! Proceed with proforma invoice and vessel booking.',
      });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.status).toBe('accepted');
    expect(acceptRes.body.data.respondedByName).toBe('Rashid Al Maktoum');
    expect(acceptRes.body.data.respondedByEmail).toBe('buyer-a@emiratespearl.ae');
    expect(acceptRes.body.data.respondedAt).toBeTruthy();

    // Linked RFQ marked accepted
    const dbRfq = await RfqModel.findById(portalRfqId);
    expect(dbRfq!.status).toBe('accepted');
  });

  it('11 & 14. Handles standalone quotation rejection with reason, expiry reminder, and verifies all email notification events', async () => {
    const createStandalone = await request(app)
      .post('/api/v1/admin/quotations')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        buyerId: buyerBId,
        currency: 'USD',
        freightCharges: 950,
        incoterm: 'CFR',
        portOfLoading: 'Kandla Port, India',
        destinationPort: 'Hamad Port',
        paymentTerms: '100% L/C at sight',
        validUntil: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        items: [
          {
            productName: 'Non-Basmati Rice (IR64)',
            grade: '5% Broken',
            packaging: '50 kg PP Bags',
            quantity: 100,
            unit: 'MT',
            unitPrice: 440,
          },
        ],
      });
    expect(createStandalone.status).toBe(201);
    quotation2Id = createStandalone.body.data.id as string;

    await request(app)
      .post(`/api/v1/admin/quotations/${quotation2Id}/send`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({});

    // Trigger expiry reminder
    const remRes = await request(app)
      .post(`/api/v1/admin/quotations/${quotation2Id}/expiry-reminder`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({});
    expect(remRes.status).toBe(200);
    expect(remRes.body.data.expiryReminderSentAt).toBeTruthy();

    // Reject without reason fails 400
    const badReject = await request(app)
      .post(`/api/v1/portal/quotations/${quotation2Id}/respond`)
      .set('Authorization', `Bearer ${buyerBToken}`)
      .send({ action: 'rejected', note: 'no' });
    expect(badReject.status).toBe(400);

    // Reject with reason succeeds
    const rejectRes = await request(app)
      .post(`/api/v1/portal/quotations/${quotation2Id}/respond`)
      .set('Authorization', `Bearer ${buyerBToken}`)
      .send({ action: 'rejected', note: 'Target CFR Hamad price is USD 420/MT max.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('rejected');

    // Verify all Phase 7 notification event types logged in NotificationModel
    const events = (
      await NotificationModel.find({}).distinct('eventType')
    ) as string[];
    expect(events).toEqual(
      expect.arrayContaining([
        'new_rfq_admin',
        'rfq_acknowledgement',
        'quotation_sent',
        'quotation_clarification',
        'quotation_revision',
        'quotation_accepted',
        'quotation_expiry_reminder',
        'quotation_rejected',
      ]),
    );
  });

  it('15. Enforces strict cross-buyer isolation, RBAC permissions, and accurate Admin Quotation Dashboard KPIs', async () => {
    // Buyer A CANNOT view/download/respond to Buyer B's quotation or RFQs
    expect(
      (
        await request(app)
          .get(`/api/v1/portal/quotations/${quotation2Id}`)
          .set('Authorization', `Bearer ${buyerAToken}`)
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .get(`/api/v1/portal/quotations/${quotation2Id}/pdf`)
          .set('Authorization', `Bearer ${buyerAToken}`)
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .post(`/api/v1/portal/quotations/${quotation2Id}/respond`)
          .set('Authorization', `Bearer ${buyerAToken}`)
          .send({ action: 'accepted' })
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .get(`/api/v1/portal/rfqs/${portalRfqId}`)
          .set('Authorization', `Bearer ${buyerBToken}`)
      ).status,
    ).toBe(403);

    // RBAC checks: viewer cannot create/send quotation; salesExec cannot assign RFQs
    expect(
      (
        await request(app)
          .post(`/api/v1/admin/quotations/${quotation2Id}/send`)
          .set('Authorization', `Bearer ${viewerToken}`)
          .send({})
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .post(`/api/v1/admin/rfqs/${convertedRfqId}/assign`)
          .set('Authorization', `Bearer ${salesExecToken}`)
          .send({ assignedTo: null })
      ).status,
    ).toBe(403);

    // Admin Dashboard KPIs match live MongoDB state
    const dashRes = await request(app)
      .get('/api/v1/admin/quotations/dashboard')
      .set('Authorization', `Bearer ${superToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.totalRfqs).toBe(2);
    expect(dashRes.body.data.acceptedQuotations).toBe(1);
    expect(dashRes.body.data.rejectedQuotations).toBe(1);
    expect(dashRes.body.data.quotationConversionRatePercent).toBe(50);

    // Confirm linked QuotationModel & RfqModel existence cleanly
    expect(await QuotationModel.countDocuments()).toBe(2);
  });
});
