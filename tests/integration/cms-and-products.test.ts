import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import {
  BRAND_COLORS,
  PERMISSIONS,
} from '@jd/shared';
import {
  AuditLogModel,
  connectDatabase,
  disconnectDatabase,
  runSeeders,
} from '@jd/database';
import { createApp } from '../../apps/backend/src/app.js';
import { loadEnv } from '../../apps/backend/src/config/env.js';
import { createEmailService } from '../../apps/backend/src/services/email.service.js';
import { generateTotpCode } from '../../apps/backend/src/utils/totp.js';

// Minimal valid 1x1 PNG binary (signature + IHDR + IDAT + IEND)
const SAMPLE_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

// Minimal valid JPEG binary (SOI + APP0 + EOI)
const SAMPLE_JPEG_BUFFER = Buffer.from(
  'ffd8ffe000104a46494600010101004800480000ffd9',
  'hex',
);

let mongod: MongoMemoryServer | null = null;
let uploadTempDir = '';

async function createAndUnlockStaff(
  app: ReturnType<typeof createApp>,
  superToken: string,
  payload: { email: string; fullName: string; password: string; roleName: string },
  enrollMfaIfRequired = false,
): Promise<string> {
  const createRes = await request(app)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${superToken}`)
    .send(payload);
  expect(createRes.status).toBe(201);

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
  return token;
}

describe('Phase 5: Product Management + 17-Module CMS + Media Library + Public Live Integration', () => {
  const uploadDir = path.join(os.tmpdir(), `jd-phase5-media-${Date.now()}`);
  uploadTempDir = uploadDir;

  const env = {
    ...loadEnv(),
    NODE_ENV: 'test' as const,
    EMAIL_DRIVER: 'memory' as const,
    STORAGE_DRIVER: 'local' as const,
    LOCAL_STORAGE_PATH: uploadDir,
    NEXT_PUBLIC_FRONTEND_URL: 'http://localhost:3000',
    CORS_ORIGINS: 'http://localhost:3000,http://localhost:3001',
    corsOriginList: ['http://localhost:3000', 'http://localhost:3001'],
  };

  const app = createApp(env, { emailService: createEmailService(env) });
  const superEmail = 'cms-superadmin@jdenterprises.local';
  const superPassword = 'SuperAdmin!2026';

  let superToken = '';
  let contentEditorToken = '';
  let seoManagerToken = '';
  let websiteAdminToken = '';

  let createdProductId = '';
  let homePageId = '';
  let homeVersion1Id = '';
  let uploadedAssetId = '';
  let uploadedAssetUrl = '';
  let customPageId = '';

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
    await connectDatabase(mongod.getUri(), 'jd_enterprises_phase5_test');
    await runSeeders({ email: superEmail, password: superPassword });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: superEmail, password: superPassword });
    expect(loginRes.status).toBe(200);
    const setupRes = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`)
      .send({});
    const verifyRes = await request(app)
      .post('/api/v1/auth/mfa/verify-setup')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`)
      .send({ code: generateTotpCode(setupRes.body.data.manualEntryKey as string) });
    superToken = verifyRes.body.data.accessToken as string;

    websiteAdminToken = await createAndUnlockStaff(
      app,
      superToken,
      {
        email: 'webadmin@jdenterprises.local',
        fullName: 'Website Administrator',
        password: 'WebAdmin!2026',
        roleName: 'website_admin',
      },
      true,
    );

    contentEditorToken = await createAndUnlockStaff(app, superToken, {
      email: 'editor@jdenterprises.local',
      fullName: 'Content Editor',
      password: 'EditorPass!2026',
      roleName: 'content_editor',
    });

    seoManagerToken = await createAndUnlockStaff(app, superToken, {
      email: 'seo@jdenterprises.local',
      fullName: 'SEO Specialist',
      password: 'SeoPass!2026',
      roleName: 'seo_manager',
    });
  }, 120000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) await mongod.stop();
    if (uploadTempDir) {
      await fs.rm(uploadTempDir, { recursive: true, force: true });
    }
  });

  it('Acceptance 1-4: creates product as draft (hidden), edits, publishes, exposes on public API, archives & restores', async () => {
    // Seeded categories & Rice/Soybean exist publicly right after seeding
    const seededPublicProducts = await request(app).get('/api/v1/public/products');
    expect(seededPublicProducts.status).toBe(200);
    expect(seededPublicProducts.body.data.length).toBeGreaterThanOrEqual(2);

    // 1. Create product as draft
    const createRes = await request(app)
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${contentEditorToken}`)
      .send({
        name: '1509 Sella Basmati Rice',
        slug: '1509-sella-basmati',
        sku: 'JDE-RICE-1509',
        categorySlug: 'rice',
        tagline: 'Quick-cooking aromatic long-grain basmati rice for Gulf retail.',
        shortDescription:
          'Export grade 1509 Creamy Sella Basmati milled with precision Sortex optical sorting.',
        description:
          'Sourced directly from Indian paddy belts with uniform elongation and strict moisture compliance for international wholesale buyers.',
        origin: 'Madhya Pradesh & Haryana, India',
        grades: ['1509 Creamy Sella', '1509 Golden Sella'],
        packagingOptions: ['25 kg PP Bags', '50 kg Jute Bags'],
        moq: { quantity: 24, unit: 'MT', containerNote: '1 x 20ft FCL' },
        images: [
          {
            url: '/assets/images/rice-export.jpg',
            alt: '1509 Basmati sample',
            isPrimary: true,
          },
        ],
        status: 'draft',
        visibility: 'public',
        featured: true,
      });

    expect(createRes.status).toBe(201);
    createdProductId = createRes.body.data.id as string;
    expect(createRes.body.data.status).toBe('draft');

    // Draft product MUST NOT leak publicly
    const publicBefore = await request(app).get('/api/v1/public/products/1509-sella-basmati');
    expect(publicBefore.status).toBe(404);

    // Content editor CANNOT publish a product (403)
    const forbiddenPub = await request(app)
      .post(`/api/v1/admin/products/${createdProductId}/publish`)
      .set('Authorization', `Bearer ${contentEditorToken}`)
      .send({});
    expect(forbiddenPub.status).toBe(403);

    // 2. Edit product
    const editRes = await request(app)
      .patch(`/api/v1/admin/products/${createdProductId}`)
      .set('Authorization', `Bearer ${contentEditorToken}`)
      .send({
        moq: { quantity: 25, unit: 'MT', containerNote: 'Configurable per 20ft container' },
        seo: { title: '1509 Sella Basmati Export | JD Enterprises' },
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.moq.quantity).toBe(25);

    // 3. Publish product via Website Admin
    const publishRes = await request(app)
      .post(`/api/v1/admin/products/${createdProductId}/publish`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({});
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.data.status).toBe('published');

    // 4. Product now appears on public website APIs
    const publicSingle = await request(app).get('/api/v1/public/products/1509-sella-basmati');
    expect(publicSingle.status).toBe(200);
    expect(publicSingle.body.data.name).toBe('1509 Sella Basmati Rice');
    expect(publicSingle.body.data.moq.quantity).toBe(25);

    // Archive hides product; restore brings back as draft
    const archRes = await request(app)
      .post(`/api/v1/admin/products/${createdProductId}/archive`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({});
    expect(archRes.status).toBe(200);
    const afterArchPublic = await request(app).get('/api/v1/public/products/1509-sella-basmati');
    expect(afterArchPublic.status).toBe(404);

    const restRes = await request(app)
      .post(`/api/v1/admin/products/${createdProductId}/restore`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({});
    expect(restRes.status).toBe(200);
    expect(restRes.body.data.status).toBe('draft');
  });

  it('Acceptance 5, 11, 12 & 13: updates homepage, enforces private draft isolation + tokenized preview, publishes, and rolls back to earlier version', async () => {
    const pagesRes = await request(app)
      .get('/api/v1/admin/cms/pages')
      .set('Authorization', `Bearer ${websiteAdminToken}`);
    expect(pagesRes.status).toBe(200);
    expect(pagesRes.body.data.length).toBeGreaterThanOrEqual(12);

    const homePage = (pagesRes.body.data as Array<{ id: string; slug: string }>).find(
      (p) => p.slug === 'home',
    )!;
    homePageId = homePage.id;

    // Publish initial v1 baseline so v1 exists cleanly in CmsVersionModel
    const pubV1 = await request(app)
      .post(`/api/v1/admin/cms/pages/${homePageId}/publish`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({ changeSummary: 'Baseline live homepage v1' });
    expect(pubV1.status).toBe(200);
    homeVersion1Id = pubV1.body.data.version.id as string;

    const liveBaseline = await request(app).get('/api/v1/public/cms/pages/home');
    expect(liveBaseline.status).toBe(200);
    const baselineHeading = liveBaseline.body.data.pageHeading as string;

    // 11. Content editor saves draft heading WITHOUT altering live website
    const draftHeading = 'Draft Only Export Heading — Not Yet Live';
    const saveDraftRes = await request(app)
      .patch(`/api/v1/admin/cms/pages/${homePageId}/draft`)
      .set('Authorization', `Bearer ${contentEditorToken}`)
      .send({ pageHeading: draftHeading });
    expect(saveDraftRes.status).toBe(200);
    expect(saveDraftRes.body.data.hasUnpublishedChanges).toBe(true);

    // Live API STILL serves baselineHeading!
    const liveStillOld = await request(app).get('/api/v1/public/cms/pages/home');
    expect(liveStillOld.status).toBe(200);
    expect(liveStillOld.body.data.pageHeading).toBe(baselineHeading);

    // Public preview without valid token is rejected (401)
    const noTokenPreview = await request(app).get('/api/v1/public/cms/preview?slug=home');
    expect(noTokenPreview.status).toBe(401);

    // Editor creates preview token & previews draft securely
    const previewTokRes = await request(app)
      .post('/api/v1/admin/cms/preview-token')
      .set('Authorization', `Bearer ${contentEditorToken}`)
      .send({ pageSlug: 'home' });
    expect(previewTokRes.status).toBe(200);

    const previewRes = await request(app).get(
      `/api/v1/public/cms/preview?slug=home&token=${encodeURIComponent(previewTokRes.body.data.token)}`,
    );
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.previewMode).toBe(true);
    expect(previewRes.body.data.page.pageHeading).toBe(draftHeading);

    // 5 & 12. Publish draft via Website Admin & verify live website updates
    const pubV2 = await request(app)
      .post(`/api/v1/admin/cms/pages/${homePageId}/publish`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({ changeSummary: 'Published updated homepage heading v2' });
    expect(pubV2.status).toBe(200);

    const liveUpdated = await request(app).get('/api/v1/public/cms/pages/home');
    expect(liveUpdated.status).toBe(200);
    expect(liveUpdated.body.data.pageHeading).toBe(draftHeading);

    // 13. Roll back to earlier v1 snapshot & verify live website reverts
    const versionsList = await request(app)
      .get(`/api/v1/admin/cms/versions?entityType=page&entityId=${homePageId}`)
      .set('Authorization', `Bearer ${websiteAdminToken}`);
    expect(versionsList.status).toBe(200);
    expect(versionsList.body.data.length).toBeGreaterThanOrEqual(2);

    const rollbackRes = await request(app)
      .post(`/api/v1/admin/cms/versions/${homeVersion1Id}/rollback`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({});
    expect(rollbackRes.status).toBe(200);
    expect(rollbackRes.body.data.restoredVersionNumber).toBe(1);

    const liveReverted = await request(app).get('/api/v1/public/cms/pages/home');
    expect(liveReverted.status).toBe(200);
    expect(liveReverted.body.data.pageHeading).toBe(baselineHeading);
  });

  it('Acceptance 6 & Safe Media Management: uploads hero image with magic-byte validation, rejects non-images, updates hero slider, prevents deleting in-use image, and replaces asset', async () => {
    // Reject spoofed SVG / HTML payload labeled image/png
    const spoofedRes = await request(app)
      .post('/api/v1/admin/media/upload')
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .attach('file', Buffer.from('<svg><script>alert(1)</script></svg>'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    expect(spoofedRes.status).toBe(400);
    expect(spoofedRes.body.error.code).toBe('INVALID_IMAGE_SIGNATURE');

    // Valid PNG upload succeeds
    const uploadRes = await request(app)
      .post('/api/v1/admin/media/upload')
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .field('title', 'Custom Grain Hero Visual')
      .field('altText', 'Bulk grain port hero image')
      .field('folder', 'hero')
      .attach('file', SAMPLE_PNG_BUFFER, {
        filename: 'hero-custom.png',
        contentType: 'image/png',
      });
    expect(uploadRes.status).toBe(201);
    uploadedAssetId = uploadRes.body.data.id as string;
    uploadedAssetUrl = uploadRes.body.data.publicUrl as string;
    expect(uploadedAssetUrl).toMatch(/^\/api\/v1\/public\/media\/public\/hero\//);

    // Public media route serves uploaded bytes cleanly
    const fetchedMedia = await request(app).get(uploadedAssetUrl);
    expect(fetchedMedia.status).toBe(200);
    expect(fetchedMedia.headers['content-type']).toContain('image/png');

    // Update hero slider desktop image to uploaded asset & publish
    const settingsRes = await request(app)
      .get('/api/v1/admin/cms/site-settings')
      .set('Authorization', `Bearer ${websiteAdminToken}`);
    const slides = settingsRes.body.data.draftData.heroSlider as Array<Record<string, unknown>>;
    const updatedSlides = slides.map((s, i) =>
      i === 0 ? { ...s, desktopImageUrl: uploadedAssetUrl } : s,
    );

    const draftHero = await request(app)
      .patch('/api/v1/admin/cms/site-settings/draft')
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({ heroSlider: updatedSlides });
    expect(draftHero.status).toBe(200);

    const pubHero = await request(app)
      .post('/api/v1/admin/cms/site-settings/publish')
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({ changeSummary: 'Updated hero slider image from Media Library' });
    expect(pubHero.status).toBe(200);

    const publicBoot = await request(app).get('/api/v1/public/cms/bootstrap');
    expect(publicBoot.status).toBe(200);
    expect(publicBoot.body.data.heroSlider[0].desktopImageUrl).toBe(uploadedAssetUrl);

    // Safe deletion MUST block deleting an asset referenced by Hero Slider!
    const blockedDelete = await request(app)
      .delete(`/api/v1/admin/media/${uploadedAssetId}`)
      .set('Authorization', `Bearer ${websiteAdminToken}`);
    expect(blockedDelete.status).toBe(409);
    expect(blockedDelete.body.error.code).toBe('MEDIA_IN_USE');

    // Replace image in-place with JPEG bytes -> public media URL immediately serves updated image
    const replaceRes = await request(app)
      .post(`/api/v1/admin/media/${uploadedAssetId}/replace`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .attach('file', SAMPLE_JPEG_BUFFER, {
        filename: 'hero-replaced.jpg',
        contentType: 'image/jpeg',
      });
    expect(replaceRes.status).toBe(200);
    expect(replaceRes.body.data.mimeType).toBe('image/jpeg');

    const replacedPublicFetch = await request(app).get(uploadedAssetUrl);
    expect(replacedPublicFetch.status).toBe(200);
    expect(replacedPublicFetch.headers['content-type']).toContain('image/jpeg');

    // Upload a second temporary UNUSED asset and verify safe deletion succeeds
    const unusedUpload = await request(app)
      .post('/api/v1/admin/media/upload')
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .field('title', 'Unused Asset')
      .attach('file', SAMPLE_PNG_BUFFER, { filename: 'unused.png', contentType: 'image/png' });
    expect(unusedUpload.status).toBe(201);

    const delUnused = await request(app)
      .delete(`/api/v1/admin/media/${unusedUpload.body.data.id}`)
      .set('Authorization', `Bearer ${websiteAdminToken}`);
    expect(delUnused.status).toBe(200);
    expect(delUnused.body.data.deleted).toBe(true);
  });

  it('Acceptance 7 & 8: reorders and hides/restores homepage sections, creates, edits, duplicates, and publishes custom public pages', async () => {
    const pageDetail = await request(app)
      .get(`/api/v1/admin/cms/pages/${homePageId}`)
      .set('Authorization', `Bearer ${websiteAdminToken}`);
    const originalSections = pageDetail.body.data.draftSections as Array<{
      sectionId: string;
      order: number;
      enabled: boolean;
      template: string;
      variant: string;
      backgroundStyle: string;
      content: Record<string, unknown>;
    }>;

    expect(originalSections.length).toBeGreaterThanOrEqual(4);
    const reordered = [...originalSections];
    // Move section 2 before section 1 and disable section 3
    const first = reordered[0]!;
    const second = reordered[1]!;
    reordered[0] = { ...second, order: 1 };
    reordered[1] = { ...first, order: 2 };
    reordered[2] = { ...reordered[2]!, enabled: false };

    const patchOrderRes = await request(app)
      .patch(`/api/v1/admin/cms/pages/${homePageId}/draft`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({ sections: reordered });
    expect(patchOrderRes.status).toBe(200);
    const pubOrderRes = await request(app)
      .post(`/api/v1/admin/cms/pages/${homePageId}/publish`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({ changeSummary: 'Reordered sections & toggled section visibility' });
    expect(pubOrderRes.status).toBe(200);

    const liveAfterOrder = await request(app).get('/api/v1/public/cms/pages/home');
    expect(liveAfterOrder.status).toBe(200);
    expect(liveAfterOrder.body.data.sections[0].sectionId).toBe(second.sectionId);
    expect(
      (liveAfterOrder.body.data.sections as Array<{ sectionId: string }>).some(
        (s) => s.sectionId === reordered[2]!.sectionId,
      ),
    ).toBe(false);

    // Acceptance 8: Create a new public page + verify draft privacy + publish + duplicate
    const newPageRes = await request(app)
      .post('/api/v1/admin/cms/pages')
      .set('Authorization', `Bearer ${contentEditorToken}`)
      .send({
        slug: 'gcc-cold-chain-protocol',
        title: 'GCC Quality Protocol',
        pageHeading: 'Gulf & UAE Pre-Shipment Quality Protocol',
        subheading: 'Lot sampling and fumigant compliance notes.',
        visibility: 'public',
        sections: [
          {
            sectionId: 'proto-body',
            template: 'rich_text_section',
            variant: 'default',
            enabled: true,
            order: 1,
            backgroundStyle: 'white',
            content: {
              heading: 'Structured Verification Checkpoints',
              paragraphs: ['Lot moisture checked before bagging.'],
            },
          },
        ],
        seo: {
          title: 'GCC Quality Protocol | JD Enterprises',
          description: 'Quality verification standards for UAE and Gulf cargo.',
        },
      });
    expect(newPageRes.status).toBe(201);
    customPageId = newPageRes.body.data.id as string;

    // Draft page stays invisible publicly (404)
    const draftPublicRes = await request(app).get('/api/v1/public/cms/pages/gcc-cold-chain-protocol');
    expect(draftPublicRes.status).toBe(404);

    // Duplicate creates draft copy
    const dupRes = await request(app)
      .post(`/api/v1/admin/cms/pages/${customPageId}/duplicate`)
      .set('Authorization', `Bearer ${contentEditorToken}`)
      .send({});
    expect(dupRes.status).toBe(201);
    expect(dupRes.body.data.slug).toBe('gcc-cold-chain-protocol-copy');

    // Publish original custom page -> becomes accessible on public API
    const pubCustom = await request(app)
      .post(`/api/v1/admin/cms/pages/${customPageId}/publish`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({ changeSummary: 'Published GCC quality protocol page' });
    expect(pubCustom.status).toBe(200);

    const liveCustom = await request(app).get('/api/v1/public/cms/pages/gcc-cold-chain-protocol');
    expect(liveCustom.status).toBe(200);
    expect(liveCustom.body.data.pageHeading).toBe('Gulf & UAE Pre-Shipment Quality Protocol');
  });

  it('Acceptance 9 & 10: updates navigation, footer, theme palette + reset-to-default, contact info, FAQs & credentials gate', async () => {
    const bootAdmin = await request(app)
      .get('/api/v1/admin/cms/site-settings')
      .set('Authorization', `Bearer ${websiteAdminToken}`);
    const currentDraft = bootAdmin.body.data.draftData;

    const updatedNav = [
      ...currentDraft.navigation,
      {
        id: 'nav-custom-gcc',
        label: 'GCC Protocol',
        href: '/gcc-cold-chain-protocol',
        order: currentDraft.navigation.length + 1,
        enabled: true,
      },
    ];
    const updatedFooter = {
      ...currentDraft.footer,
      copyrightText: 'JD Enterprises International Trade Division. All rights reserved.',
    };
    const updatedContact = {
      ...currentDraft.contactAndSocial,
      phone: '+91 97135 61503',
      businessHours: 'Mon–Sat, 09:00 – 19:00 IST',
    };

    const patchRes = await request(app)
      .patch('/api/v1/admin/cms/site-settings/draft')
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({
        navigation: updatedNav,
        footer: updatedFooter,
        contactAndSocial: updatedContact,
        themeAndBranding: {
          ...currentDraft.themeAndBranding,
          primaryBlue: '#0F4C81',
        },
      });
    expect(patchRes.status).toBe(200);

    const pubRes = await request(app)
      .post('/api/v1/admin/cms/site-settings/publish')
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({ changeSummary: 'Updated navigation, footer, contact, and primary brand tone' });
    expect(pubRes.status).toBe(200);

    const publicBoot = await request(app).get('/api/v1/public/cms/bootstrap');
    expect(publicBoot.status).toBe(200);
    expect(
      (publicBoot.body.data.navigation as Array<{ label: string }>).some(
        (n) => n.label === 'GCC Protocol',
      ),
    ).toBe(true);
    expect(publicBoot.body.data.footer.copyrightText).toBe(
      'JD Enterprises International Trade Division. All rights reserved.',
    );
    expect(publicBoot.body.data.themeAndBranding.primaryBlue).toBe('#0F4C81');
    // Unverified statutory credentials remain empty publicly
    expect(publicBoot.body.data.companyCredentials).toEqual([]);

    // Reset theme branding to JD official defaults
    const resetRes = await request(app)
      .post('/api/v1/admin/cms/site-settings/reset-branding')
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({});
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.draftData.themeAndBranding.primaryBlue).toBe(
      BRAND_COLORS.primaryBlue,
    );

    // FAQ CRUD & Publish
    const faqDraft = await request(app)
      .post('/api/v1/admin/cms/faqs')
      .set('Authorization', `Bearer ${contentEditorToken}`)
      .send({
        question: 'Do you support private-label BOPP rice pouches?',
        answer: 'Yes, 5kg and 10kg buyer-branded BOPP bags are supported for full containers.',
        category: 'Packaging',
        sortOrder: 4,
        isPublished: false,
      });
    expect(faqDraft.status).toBe(201);

    const faqPub = await request(app)
      .patch(`/api/v1/admin/cms/faqs/${faqDraft.body.data.id}`)
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({ isPublished: true });
    expect(faqPub.status).toBe(200);

    const publicFaqs = await request(app).get('/api/v1/public/cms/faqs');
    expect(publicFaqs.status).toBe(200);
    expect(
      (publicFaqs.body.data as Array<{ question: string }>).some((f) =>
        f.question.includes('private-label BOPP'),
      ),
    ).toBe(true);
  });

  it('Enforces strict RBAC boundaries across content_editor, seo_manager, website_admin, and super_admin', async () => {
    // 1. content_editor CANNOT publish pages, update branding, verify credentials, or delete custom pages
    const editorPublishPage = await request(app)
      .post(`/api/v1/admin/cms/pages/${homePageId}/publish`)
      .set('Authorization', `Bearer ${contentEditorToken}`)
      .send({ changeSummary: 'Unauthorized publish' });
    expect(editorPublishPage.status).toBe(403);

    const editorBranding = await request(app)
      .patch('/api/v1/admin/cms/site-settings/draft')
      .set('Authorization', `Bearer ${contentEditorToken}`)
      .send({
        themeAndBranding: {
          officialLogoUrl: '/assets/brand/logo.png',
          faviconUrl: null,
          primaryBlue: '#000000',
          deepNavy: '#123B5A',
          premiumGold: '#C18A3B',
          lightGold: '#E6C58E',
          background: '#F5F7FA',
          typography: '#253746',
          typographyPreset: 'corporate-sans',
          buttonVariant: 'solid-rounded',
        },
      });
    expect(editorBranding.status).toBe(403);

    const editorDeletePage = await request(app)
      .delete(`/api/v1/admin/cms/pages/${customPageId}`)
      .set('Authorization', `Bearer ${contentEditorToken}`);
    expect(editorDeletePage.status).toBe(403);

    // 2. seo_manager CAN update SEO metadata cleanly, CANNOT edit page body sections or publish
    const seoAllowed = await request(app)
      .patch(`/api/v1/admin/cms/pages/${customPageId}/draft`)
      .set('Authorization', `Bearer ${seoManagerToken}`)
      .send({
        seo: {
          title: 'GCC Agro Export Quality Standard | JD Enterprises',
          description: 'SEO updated by SEO Manager role.',
        },
      });
    expect(seoAllowed.status).toBe(200);

    const seoSectionDenied = await request(app)
      .patch(`/api/v1/admin/cms/pages/${customPageId}/draft`)
      .set('Authorization', `Bearer ${seoManagerToken}`)
      .send({ pageHeading: 'Hijacked Heading' });
    expect(seoSectionDenied.status).toBe(403);

    // 3. website_admin CANNOT alter statutory credentials verification (only super_admin has credentials:verify)
    const webCredDenied = await request(app)
      .patch('/api/v1/admin/cms/site-settings/draft')
      .set('Authorization', `Bearer ${websiteAdminToken}`)
      .send({
        companyCredentials: [{ key: 'gst', label: 'GST', value: '23FAKE0000', verified: true }],
      });
    expect(webCredDenied.status).toBe(403);

    // Audit log recorded CMS actions cleanly
    const cmsAuditCount = await AuditLogModel.countDocuments({ action: 'cms.page.publish' });
    expect(cmsAuditCount).toBeGreaterThanOrEqual(2);
    expect(PERMISSIONS.CMS_PUBLISH).toBe('cms:publish');
  });
});
