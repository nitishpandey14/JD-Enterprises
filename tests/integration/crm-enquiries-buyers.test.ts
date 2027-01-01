import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { PERMISSIONS } from '@jd/shared';
import {
  BuyerModel,
  connectDatabase,
  disconnectDatabase,
  EnquiryModel,
  NotificationModel,
  RoleModel,
  runSeeders,
  UserModel,
} from '@jd/database';
import { createApp } from '../../apps/backend/src/app.js';
import { loadEnv } from '../../apps/backend/src/config/env.js';
import { createEmailService } from '../../apps/backend/src/services/email.service.js';
import { generateTotpCode } from '../../apps/backend/src/utils/totp.js';
import { hashPassword } from '../../apps/backend/src/utils/crypto.js';

const SAMPLE_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n',
  'utf8',
);

async function createAndUnlockStaff(
  app: ReturnType<typeof createApp>,
  superToken: string,
  payload: { email: string; fullName: string; password: string; roleName: string },
  enrollMfaIfRequired = false,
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
  if (enrollMfaIfRequired || loginRes.body.data.mfaEnrollmentRequired) {
    const setupRes = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(setupRes.status).toBe(200);
    const code = generateTotpCode(setupRes.body.data.manualEntryKey as string);
    const verifyRes = await request(app)
      .post('/api/v1/auth/mfa/verify-setup')
      .set('Authorization', `Bearer ${token}`)
      .send({ code });
    expect(verifyRes.status).toBe(200);
    token = verifyRes.body.data.accessToken as string;
  }
  return { token, userId };
}

describe('Phase 6 Acceptance Tests: Enquiry Management & Buyer CRM', () => {
  const uploadDir = path.join(os.tmpdir(), `jd-phase6-crm-${Date.now()}`);
  let mongod: MongoMemoryServer | null = null;

  const env = {
    ...loadEnv(),
    NODE_ENV: 'test' as const,
    EMAIL_DRIVER: 'memory' as const,
    STORAGE_DRIVER: 'local' as const,
    LOCAL_STORAGE_PATH: uploadDir,
    ADMIN_NOTIFICATION_EMAIL: 'jdenterprisesatbpl@gmail.com',
    NEXT_PUBLIC_FRONTEND_URL: 'http://localhost:3000',
    CORS_ORIGINS: 'http://localhost:3000,http://localhost:3001',
    corsOriginList: ['http://localhost:3000', 'http://localhost:3001'],
  };

  const emailService = createEmailService(env);
  const app = createApp(env, { emailService });

  const superEmail = 'crm-super@jdenterprises.local';
  const superPassword = 'SuperAdmin!2026';

  let superToken = '';
  let crmExecToken = '';
  let salesExecToken = '';
  let salesExecId = '';
  let viewerToken = '';

  let publicEnquiryId = '';
  let publicEnquiryRef = '';
  let attachmentDocId = '';
  let convertedBuyerId = '';
  let secondBuyerId = '';
  let secondBuyerEnquiryId = '';
  let buyerAdminOnlyDocId = '';
  let buyerAuthorizedDocId = '';

  beforeAll(async () => {
    await fs.mkdir(uploadDir, { recursive: true });
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
    await connectDatabase(mongod.getUri(), 'jd_enterprises_phase6_test');

    await runSeeders({
      email: superEmail,
      password: superPassword,
    });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: superEmail, password: superPassword });
    expect(loginRes.status).toBe(200);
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

    const crmStaff = await createAndUnlockStaff(
      app,
      superToken,
      {
        email: 'crm.exec@jdenterprises.local',
        fullName: 'CRM Executive One',
        password: 'CrmExecPassword!2026',
        roleName: 'crm_executive',
      },
      false,
    );
    crmExecToken = crmStaff.token;

    const salesStaff = await createAndUnlockStaff(
      app,
      superToken,
      {
        email: 'sales.exec@jdenterprises.local',
        fullName: 'Sales Executive One',
        password: 'SalesExecPassword!2026',
        roleName: 'sales_executive',
      },
      false,
    );
    salesExecToken = salesStaff.token;
    salesExecId = salesStaff.userId;

    const viewerStaff = await createAndUnlockStaff(
      app,
      superToken,
      {
        email: 'viewer.crm@jdenterprises.local',
        fullName: 'CRM Read Viewer',
        password: 'ViewerPassword!2026',
        roleName: 'viewer',
      },
      false,
    );
    viewerToken = viewerStaff.token;
  }, 60_000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) {
      await mongod.stop();
    }
    await fs.rm(uploadDir, { recursive: true, force: true });
  });

  it('1, 2 & 3. Submits public enquiry + attachment, persists to MongoDB with JDE-ENQ-YYYY-XXXX ID, dispatches notifications & hides internal fields', async () => {
    // Upload PDF spec attachment first
    const uploadRes = await request(app)
      .post('/api/v1/public/enquiries/attachments')
      .attach('file', SAMPLE_PDF_BUFFER, {
        filename: 'buyer-spec-sheet.pdf',
        contentType: 'application/pdf',
      });
    expect(uploadRes.status).toBe(201);
    attachmentDocId = uploadRes.body.data.documentId as string;
    expect(attachmentDocId).toMatch(/^[0-9a-fA-F]{24}$/);

    const outboxBefore = emailService.getMemoryOutbox().length;

    const res = await request(app).post('/api/v1/public/enquiries').send({
      type: 'rfq',
      source: 'website_rfq',
      companyName: 'Al Noor Grain Imports LLC',
      contactName: 'Tariq Al Mansoor',
      email: 'tariq@alnoorgrains.ae',
      phone: '+971504448899',
      country: 'UAE',
      productInterest: '1121 Steam Basmati Rice',
      quantity: '50 MT',
      packagingRequirement: '25 kg PP Woven Bags',
      preferredIncoterm: 'CIF',
      destinationPort: 'Jebel Ali',
      attachmentIds: [attachmentDocId],
      message: 'Seeking 50 MT 1121 Steam Basmati Rice in private label 25kg bags CIF Jebel Ali with SGS inspection.',
    });

    expect(res.status).toBe(201);
    publicEnquiryId = res.body.data.id as string;
    publicEnquiryRef = res.body.data.referenceCode as string;

    // Auto-generated reference code check
    expect(publicEnquiryRef).toMatch(/^JDE-ENQ-\d{4}-\d{4,}$/);
    // Public response strips internal CRM scoring/notes/duplicates
    expect(res.body.data.leadScore).toBeUndefined();
    expect(res.body.data.internalNotes).toBeUndefined();
    expect(res.body.data.potentialDuplicateBuyers).toBeUndefined();

    // Persisted in MongoDB
    const dbDoc = await EnquiryModel.findById(publicEnquiryId);
    expect(dbDoc).not.toBeNull();
    expect(dbDoc!.referenceCode).toBe(publicEnquiryRef);
    expect(dbDoc!.attachments).toHaveLength(1);
    expect(dbDoc!.leadScore).toBeGreaterThanOrEqual(60);

    // Email notifications dispatched (admin alert + buyer ack)
    const outboxAfter = emailService.getMemoryOutbox();
    expect(outboxAfter.length).toBeGreaterThanOrEqual(outboxBefore + 2);
    const notifCount = await NotificationModel.countDocuments({
      'payload.enquiryId': publicEnquiryId,
    });
    expect(notifCount).toBeGreaterThanOrEqual(2);
  });

  it('4. Authorized admin & CRM executive view paginated enquiries and full enquiry details', async () => {
    const listRes = await request(app)
      .get('/api/v1/admin/crm/enquiries?search=JDE-ENQ-')
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(listRes.status).toBe(200);
    expect(
      (listRes.body.data as Array<{ id: string }>).some((e) => e.id === publicEnquiryId),
    ).toBe(true);

    const detailRes = await request(app)
      .get(`/api/v1/admin/crm/enquiries/${publicEnquiryId}`)
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.referenceCode).toBe(publicEnquiryRef);
    expect(detailRes.body.data.leadScore).toBeGreaterThanOrEqual(60);
    expect(detailRes.body.data.attachments).toHaveLength(1);

    // Download private enquiry attachment as CRM admin
    const dlRes = await request(app)
      .get(`/api/v1/admin/crm/documents/${attachmentDocId}/download`)
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-type']).toContain('application/pdf');
  });

  it('5. Admin assigns staff to enquiry, persists assignment, and sends assignment email', async () => {
    const outboxBefore = emailService.getMemoryOutbox().length;
    const assignRes = await request(app)
      .post(`/api/v1/admin/crm/enquiries/${publicEnquiryId}/assign`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({
        assignedTo: salesExecId,
        note: 'Handle CIF Jebel Ali rice quote',
      });

    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.assignedTo.id).toBe(salesExecId);

    const outboxAfter = emailService.getMemoryOutbox();
    expect(outboxAfter.length).toBe(outboxBefore + 1);
    expect(outboxAfter[outboxAfter.length - 1]!.to).toBe('sales.exec@jdenterprises.local');
  });

  it('6. Status updates persist and configurable disabled status validation works', async () => {
    const updateRes = await request(app)
      .patch(`/api/v1/admin/crm/enquiries/${publicEnquiryId}`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({
        status: 'quotation_pending',
        priority: 'high',
        leadStage: 'qualified',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.status).toBe('quotation_pending');
    expect(updateRes.body.data.priority).toBe('high');

    // Temporarily disable 'negotiation' status and confirm rejection
    const cfgGet = await request(app)
      .get('/api/v1/admin/crm/config')
      .set('Authorization', `Bearer ${superToken}`);
    const statuses = (cfgGet.body.data.enquiryStatuses as Array<Record<string, unknown>>).map((s) =>
      s.key === 'negotiation' ? { ...s, enabled: false } : s,
    );
    const cfgPatch = await request(app)
      .patch('/api/v1/admin/crm/config')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ enquiryStatuses: statuses });
    expect(cfgPatch.status).toBe(200);

    const rejectedRes = await request(app)
      .patch(`/api/v1/admin/crm/enquiries/${publicEnquiryId}`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({ status: 'negotiation' });
    expect(rejectedRes.status).toBe(400);

    // Re-enable 'negotiation' cleanly
    const restoredStatuses = statuses.map((s) =>
      s.key === 'negotiation' ? { ...s, enabled: true } : s,
    );
    await request(app)
      .patch('/api/v1/admin/crm/config')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ enquiryStatuses: restoredStatuses });
  });

  it('7. Internal notes work and remain persistent on enquiry', async () => {
    const noteRes = await request(app)
      .post(`/api/v1/admin/crm/enquiries/${publicEnquiryId}/notes`)
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({ note: 'Called buyer; confirmed 25kg non-woven private label bags.' });
    expect(noteRes.status).toBe(200);
    expect(noteRes.body.data.internalNotes).toHaveLength(1);
    expect(noteRes.body.data.internalNotes[0].authorName).toBe('Sales Executive One');
  });

  it('8. Follow-up scheduling, reminder notifications, and completion persist and filter cleanly', async () => {
    const futureIso = new Date(Date.now() + 3600_000).toISOString();
    const schedRes = await request(app)
      .post(`/api/v1/admin/crm/enquiries/${publicEnquiryId}/follow-up`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({
        followUpAt: futureIso,
        followUpNote: 'Confirm moisture lab certificate with buyer',
        sendReminderEmail: true,
      });
    expect(schedRes.status).toBe(200);
    expect(schedRes.body.data.followUpNote).toBe('Confirm moisture lab certificate with buyer');
    expect(schedRes.body.data.followUpReminderSentAt).toBeTruthy();

    const pendingList = await request(app)
      .get('/api/v1/admin/crm/enquiries?followUpFilter=pending')
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(
      (pendingList.body.data as Array<{ id: string }>).some((e) => e.id === publicEnquiryId),
    ).toBe(true);

    const completeRes = await request(app)
      .post(`/api/v1/admin/crm/enquiries/${publicEnquiryId}/follow-up`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({ markCompleted: true });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.followUpCompletedAt).toBeTruthy();
  });

  it('9. Buyer profile creation, notes, communication logs, documents, and duplicate review warnings work without silent merging', async () => {
    const createBuyerRes = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({
        companyName: 'Riyadh Golden Harvest Trading',
        country: 'Saudi Arabia',
        region: 'GCC',
        city: 'Riyadh',
        primaryEmail: 'sourcing@riyadhharvest.sa',
        phone: '+966501112233',
        classification: 'distributor',
        productInterests: ['1121 Golden Sella Basmati Rice'],
        preferredPackaging: ['40 kg Jute Bags'],
        destinationPorts: ['Dammam'],
        communicationPreference: 'whatsapp',
        onboardingStatus: 'active',
      });
    expect(createBuyerRes.status).toBe(201);
    secondBuyerId = createBuyerRes.body.data.id as string;

    // Duplicate email rejected cleanly (409)
    const dupEmailRes = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({
        companyName: 'Riyadh Copy Company',
        country: 'Saudi Arabia',
        primaryEmail: 'sourcing@riyadhharvest.sa',
      });
    expect(dupEmailRes.status).toBe(409);

    // Similar company + country with different email triggers review warning (409 POTENTIAL_DUPLICATE_BUYER)
    const fuzzyDupRes = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({
        companyName: 'Riyadh Golden Harvest Co',
        country: 'Saudi Arabia',
        primaryEmail: 'desk2@riyadhharvest.sa',
      });
    expect(fuzzyDupRes.status).toBe(409);
    expect(fuzzyDupRes.body.error.code).toBe('POTENTIAL_DUPLICATE_BUYER');

    // Add buyer note & communication log
    const bNote = await request(app)
      .post(`/api/v1/admin/crm/buyers/${secondBuyerId}/notes`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({ note: 'Key Gulf distributor requiring halal & phytosanitary certs.' });
    expect(bNote.status).toBe(200);

    const bComm = await request(app)
      .post(`/api/v1/admin/crm/buyers/${secondBuyerId}/communications`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({ channel: 'whatsapp', summary: 'Shared crop season price indication via WhatsApp.' });
    expect(bComm.status).toBe(200);

    // Upload one admin_only document and one buyer_authorized document for secondBuyerId
    const adminDocRes = await request(app)
      .post(`/api/v1/admin/crm/buyers/${secondBuyerId}/documents`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .field('title', 'Internal Credit Screening')
      .field('category', 'compliance')
      .field('visibility', 'admin_only')
      .attach('file', SAMPLE_PDF_BUFFER, {
        filename: 'internal-kyc.pdf',
        contentType: 'application/pdf',
      });
    expect(adminDocRes.status).toBe(201);

    const authDocRes = await request(app)
      .post(`/api/v1/admin/crm/buyers/${secondBuyerId}/documents`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .field('title', 'Approved Packing Spec')
      .field('category', 'packing_list')
      .field('visibility', 'buyer_authorized')
      .attach('file', SAMPLE_PDF_BUFFER, {
        filename: 'authorized-spec.pdf',
        contentType: 'application/pdf',
      });
    expect(authDocRes.status).toBe(201);

    const buyerDetail = await request(app)
      .get(`/api/v1/admin/crm/buyers/${secondBuyerId}`)
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(buyerDetail.status).toBe(200);
    const docs = buyerDetail.body.data.documents as Array<{ id: string; visibility: string }>;
    buyerAdminOnlyDocId = docs.find((d) => d.visibility === 'admin_only')!.id;
    buyerAuthorizedDocId = docs.find((d) => d.visibility === 'buyer_authorized')!.id;
  });

  it('10. Lead conversion into buyer works and catches duplicate buyer matches instead of silently overwriting', async () => {
    const convertRes = await request(app)
      .post(`/api/v1/admin/crm/enquiries/${publicEnquiryId}/convert-to-buyer`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({
        mode: 'create_new',
        classification: 'importer',
      });
    expect(convertRes.status).toBe(200);
    convertedBuyerId = convertRes.body.data.buyer.id as string;
    expect(convertRes.body.data.enquiry.status).toBe('converted');
    expect(convertRes.body.data.enquiry.leadStage).toBe('converted');

    // Submit a second public enquiry with Riyadh Golden Harvest email -> triggers duplicate review
    const secondEnqRes = await request(app).post('/api/v1/public/enquiries').send({
      type: 'rfq',
      source: 'website_product',
      companyName: 'Riyadh Golden Harvest Trading',
      contactName: 'Faisal Al Saud',
      email: 'sourcing@riyadhharvest.sa',
      phone: '+966501112233',
      country: 'Saudi Arabia',
      productInterest: 'Non-GMO Yellow Soybean',
      quantity: '100 MT',
      message: 'Need CIF Dammam Non-GMO food grade yellow soybeans.',
    });
    expect(secondEnqRes.status).toBe(201);
    secondBuyerEnquiryId = secondEnqRes.body.data.id as string;

    // Attempting create_new returns 409 POTENTIAL_DUPLICATE_BUYER
    const blockedConvert = await request(app)
      .post(`/api/v1/admin/crm/enquiries/${secondBuyerEnquiryId}/convert-to-buyer`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({ mode: 'create_new' });
    expect(blockedConvert.status).toBe(409);
    expect(blockedConvert.body.error.code).toBe('POTENTIAL_DUPLICATE_BUYER');

    // Explicitly linking existing buyer succeeds without duplicate creation
    const linkConvert = await request(app)
      .post(`/api/v1/admin/crm/enquiries/${secondBuyerEnquiryId}/convert-to-buyer`)
      .set('Authorization', `Bearer ${crmExecToken}`)
      .send({ mode: 'link_existing', existingBuyerId: secondBuyerId });
    expect(linkConvert.status).toBe(200);
    expect(linkConvert.body.data.buyer.id).toBe(secondBuyerId);

    // Lead reports endpoint summarizes source & staff conversion metrics
    const reportRes = await request(app)
      .get('/api/v1/admin/crm/leads/reports')
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.sourcePerformance.length).toBeGreaterThanOrEqual(2);
  });

  it('11. Unified CRM Activity Timeline tracks enquiry and buyer events chronologically', async () => {
    const enqTimelineRes = await request(app)
      .get(`/api/v1/admin/crm/enquiries/${publicEnquiryId}/timeline`)
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(enqTimelineRes.status).toBe(200);
    const enqTypes = (enqTimelineRes.body.data as Array<{ eventType: string }>).map(
      (e) => e.eventType,
    );
    expect(enqTypes).toEqual(
      expect.arrayContaining([
        'enquiry_received',
        'staff_assigned',
        'status_changed',
        'note_added',
        'follow_up_scheduled',
        'reminder_sent',
        'follow_up_completed',
        'lead_converted',
      ]),
    );

    const buyerTimelineRes = await request(app)
      .get(`/api/v1/admin/crm/buyers/${secondBuyerId}/timeline`)
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(buyerTimelineRes.status).toBe(200);
    const buyerTypes = (buyerTimelineRes.body.data as Array<{ eventType: string }>).map(
      (e) => e.eventType,
    );
    expect(buyerTypes).toEqual(
      expect.arrayContaining([
        'buyer_created',
        'note_added',
        'communication_logged',
        'document_uploaded',
        'enquiry_received',
      ]),
    );
  });

  it('12. Role-based permissions strictly enforce access boundaries on backend CRM endpoints', async () => {
    // Unauthenticated blocked
    const unauth = await request(app).get('/api/v1/admin/crm/enquiries');
    expect(unauth.status).toBe(401);

    // Viewer can read enquiries & dashboard, cannot edit/create/export/delete
    const viewerRead = await request(app)
      .get('/api/v1/admin/crm/dashboard')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(viewerRead.status).toBe(200);

    const viewerWrite = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        companyName: 'Blocked Viewer Buyer',
        country: 'UAE',
        primaryEmail: 'blocked@viewer.test',
      });
    expect(viewerWrite.status).toBe(403);

    // Sales executive has enquiries:write & buyers:read, but NOT enquiries:assign, crm:export, enquiries:delete, or buyers:write
    const salesNote = await request(app)
      .post(`/api/v1/admin/crm/enquiries/${publicEnquiryId}/notes`)
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({ note: 'Sales follow up logged.' });
    expect(salesNote.status).toBe(200);

    const salesAssignBlocked = await request(app)
      .post(`/api/v1/admin/crm/enquiries/${publicEnquiryId}/assign`)
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({ assignedTo: salesExecId });
    expect(salesAssignBlocked.status).toBe(403);

    const salesExportBlocked = await request(app)
      .get('/api/v1/admin/crm/enquiries/export?format=csv')
      .set('Authorization', `Bearer ${salesExecToken}`);
    expect(salesExportBlocked.status).toBe(403);

    const salesDeleteBlocked = await request(app)
      .delete(`/api/v1/admin/crm/enquiries/${publicEnquiryId}`)
      .set('Authorization', `Bearer ${salesExecToken}`);
    expect(salesDeleteBlocked.status).toBe(403);

    const salesBuyerCreateBlocked = await request(app)
      .post('/api/v1/admin/crm/buyers')
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({
        companyName: 'Blocked Sales Buyer',
        country: 'UAE',
        primaryEmail: 'blocked@sales.test',
      });
    expect(salesBuyerCreateBlocked.status).toBe(403);
  });

  it('13. CSV and Excel (.xlsx) exports return formatted binary files with formula injection neutralized', async () => {
    // Seed an enquiry containing formula text
    await request(app)
      .post('/api/v1/public/enquiries')
      .send({
        type: 'rfq',
        companyName: '=HYPERLINK("http://evil.local","Click")',
        contactName: '+Formula User',
        email: 'formula@testbuyer.ae',
        phone: '+971509998877',
        country: 'UAE',
        productInterest: '1121 Steam Basmati Rice',
        message: 'Checking safe CSV and Excel export handling.',
      });

    const csvRes = await request(app)
      .get('/api/v1/admin/crm/enquiries/export?format=csv')
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain(publicEnquiryRef);
    expect(csvRes.text).toContain("'=HYPERLINK");

    const xlsxRes = await request(app)
      .get('/api/v1/admin/crm/enquiries/export?format=xlsx')
      .set('Authorization', `Bearer ${crmExecToken}`)
      .responseType('blob');
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml.sheet');
    const xlsxBuf = Buffer.isBuffer(xlsxRes.body) ? xlsxRes.body : Buffer.from(xlsxRes.body);
    expect(xlsxBuf.subarray(0, 4).toString('hex')).toBe('504b0304');

    const buyerCsvRes = await request(app)
      .get('/api/v1/admin/crm/buyers/export?format=csv')
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(buyerCsvRes.status).toBe(200);
    expect(buyerCsvRes.text).toContain('Riyadh Golden Harvest Trading');

    // Dashboard KPIs sanity check
    const dashRes = await request(app)
      .get('/api/v1/admin/crm/dashboard')
      .set('Authorization', `Bearer ${crmExecToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.totalEnquiries).toBeGreaterThanOrEqual(3);
    expect(dashRes.body.data.convertedEnquiries).toBeGreaterThanOrEqual(2);
    expect(dashRes.body.data.activeBuyers).toBeGreaterThanOrEqual(2);
  });

  it('14. Enforces strict Buyer Portal isolation and prevents cross-buyer or internal document leakage', async () => {
    const buyerRole = await RoleModel.findOne({ name: 'buyer' });
    expect(buyerRole).not.toBeNull();

    const buyerUserA = await UserModel.create({
      email: 'portal-a@alnoorgrains.ae',
      fullName: 'Tariq Portal User',
      passwordHash: await hashPassword('BuyerPortal!2026'),
      roleId: buyerRole!._id,
      buyerId: convertedBuyerId,
      status: 'active',
      mfaEnabled: false,
    });

    const buyerUserB = await UserModel.create({
      email: 'portal-b@riyadhharvest.sa',
      fullName: 'Faisal Portal User',
      passwordHash: await hashPassword('BuyerPortal!2026'),
      roleId: buyerRole!._id,
      buyerId: secondBuyerId,
      status: 'active',
      mfaEnabled: false,
    });
    expect(buyerUserA._id).toBeTruthy();
    expect(buyerUserB._id).toBeTruthy();

    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'portal-a@alnoorgrains.ae', password: 'BuyerPortal!2026' });
    expect(loginA.status).toBe(200);
    const tokenA = loginA.body.data.accessToken as string;

    const loginB = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'portal-b@riyadhharvest.sa', password: 'BuyerPortal!2026' });
    expect(loginB.status).toBe(200);
    const tokenB = loginB.body.data.accessToken as string;

    // Buyer A blocked from Admin CRM endpoints
    const adminProbe = await request(app)
      .get('/api/v1/admin/crm/enquiries')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(adminProbe.status).toBe(403);

    // Buyer A sees own profile & only own enquiry, with internal CRM fields stripped
    const profileA = await request(app)
      .get('/api/v1/portal/profile')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(profileA.status).toBe(200);
    expect(profileA.body.data.id).toBe(convertedBuyerId);
    expect(profileA.body.data.notes).toBeUndefined();

    const enqListA = await request(app)
      .get('/api/v1/portal/enquiries')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(enqListA.status).toBe(200);
    const idsA = (enqListA.body.data as Array<{ id: string }>).map((e) => e.id);
    expect(idsA).toContain(publicEnquiryId);
    expect(idsA).not.toContain(secondBuyerEnquiryId);
    expect(enqListA.body.data[0].internalNotes).toBeUndefined();
    expect(enqListA.body.data[0].leadScore).toBeUndefined();

    // Buyer A cannot read Buyer B's enquiry directly
    const crossEnq = await request(app)
      .get(`/api/v1/portal/enquiries/${secondBuyerEnquiryId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(crossEnq.status).toBe(403);

    // Buyer B can download Buyer B's buyer_authorized doc, blocked from admin_only doc
    const authDocDl = await request(app)
      .get(`/api/v1/portal/documents/${buyerAuthorizedDocId}/download`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(authDocDl.status).toBe(200);

    const adminOnlyDl = await request(app)
      .get(`/api/v1/portal/documents/${buyerAdminOnlyDocId}/download`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(adminOnlyDl.status).toBe(403);

    // Buyer A blocked from Buyer B's authorized doc
    const crossDocDl = await request(app)
      .get(`/api/v1/portal/documents/${buyerAuthorizedDocId}/download`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(crossDocDl.status).toBe(403);
  });
});
