import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import {
  AuditLogModel,
  BuyerModel,
  CategoryModel,
  CmsFaqModel,
  CmsPageModel,
  CmsSiteSettingsModel,
  CmsVersionModel,
  DocumentModel,
  EnquiryModel,
  MediaAssetModel,
  NotificationModel,
  OrderModel,
  PaymentModel,
  ProcurementModel,
  ProductModel,
  QuotationModel,
  RoleModel,
  SCHEMA_COLLECTION_NAMES,
  ShipmentModel,
  SupplierModel,
  UserModel,
  connectDatabase,
  disconnectDatabase,
  pingDatabase,
  runSeeders,
  syncAllIndexes,
  verifyPassword,
} from '@jd/database';
import { filterVerifiedCredentials } from '@jd/shared';

let mongod: MongoMemoryServer | null = null;

describe('MongoDB 20 Schemas, Indexes & Controlled Seeders Integration', () => {
  beforeAll(async () => {
    const externalUri = process.env.TEST_MONGODB_URI;
    if (externalUri) {
      await connectDatabase(externalUri, 'jd_enterprises_test');
    } else {
      mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
      await connectDatabase(mongod.getUri(), 'jd_enterprises_test');
    }
  }, 120000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) {
      await mongod.stop();
    }
  });

  it('registers all 27 collections and syncs indexes cleanly', async () => {
    expect(SCHEMA_COLLECTION_NAMES.length).toBe(27);
    const synced = await syncAllIndexes();
    expect(synced.length).toBe(27);

    const collectionNames = synced.map((s) => s.collectionName);
    for (const expected of SCHEMA_COLLECTION_NAMES) {
      expect(collectionNames).toContain(expected);
    }

    const ping = await pingDatabase();
    expect(ping.ok).toBe(true);
  });

  it('runs idempotent seeders with zero fake transactions or unverified credentials', async () => {
    const first = await runSeeders({
      email: 'superadmin@jdenterprises.local',
      password: 'SeedPassword!2026',
    });

    expect(first.rolesCount).toBe(15);
    expect(first.adminCreated).toBe(true);
    expect(first.categoriesCount).toBe(2);
    expect(first.cmsPagesCount).toBe(12);

    // Second run must be idempotent
    const second = await runSeeders({
      email: 'superadmin@jdenterprises.local',
      password: 'SeedPassword!2026',
    });
    expect(second.adminCreated).toBe(false);
    expect(await RoleModel.countDocuments()).toBe(15);
    expect(await CategoryModel.countDocuments()).toBe(2);
    expect(await CmsPageModel.countDocuments()).toBe(12);

    // Verify seeded admin password hash works
    const admin = await UserModel.findOne({ email: 'superadmin@jdenterprises.local' }).select(
      '+passwordHash',
    );
    expect(admin).not.toBeNull();
    expect(await verifyPassword('SeedPassword!2026', admin!.passwordHash)).toBe(true);

    // Verify zero fake business transactions
    expect(await EnquiryModel.countDocuments()).toBe(0);
    expect(await BuyerModel.countDocuments()).toBe(0);
    expect(await SupplierModel.countDocuments()).toBe(0);
    expect(await QuotationModel.countDocuments()).toBe(0);
    expect(await OrderModel.countDocuments()).toBe(0);
    expect(await ShipmentModel.countDocuments()).toBe(0);
    expect(await PaymentModel.countDocuments()).toBe(0);

    // Verify seeded statutory credentials are unverified/empty publicly
    const settings = await CmsSiteSettingsModel.findOne({ key: 'global' });
    expect(settings).not.toBeNull();
    expect(filterVerifiedCredentials(settings!.publishedData.companyCredentials)).toEqual([]);
  });

  it('enforces schema validations, unique constraints, and relational integrity across all models', async () => {
    const admin = await UserModel.findOne({ email: 'superadmin@jdenterprises.local' });
    const riceCat = await CategoryModel.findOne({ slug: 'rice' });
    expect(admin).not.toBeNull();
    expect(riceCat).not.toBeNull();

    // Reject duplicate category slug
    await expect(
      CategoryModel.create({ name: 'Duplicate Rice', slug: 'rice', isActive: true, sortOrder: 9 }),
    ).rejects.toThrow();

    // Reject product missing grades
    await expect(
      ProductModel.create({
        name: 'Invalid Product',
        slug: 'invalid-prod',
        categoryId: riceCat!._id,
        shortDescription: 'Short description test',
        description: 'Detailed description test long enough',
        origin: 'India',
        grades: [],
        moq: { quantity: 25, unit: 'MT' },
      }),
    ).rejects.toThrow();

    // Exercise valid relational chain across Product, Enquiry, Buyer, Supplier, Quotation, Order, Procurement, Shipment, Document, Payment, Notification, CMS & AuditLog
    const product = await ProductModel.create({
      name: '1121 Steam Basmati Rice',
      slug: '1121-steam-basmati-rice-test',
      sku: 'JDE-RICE-1121',
      categoryId: riceCat!._id,
      shortDescription: 'Extra-long Basmati test commodity',
      description: 'Export-grade Basmati test description for schema relationship validation.',
      origin: 'Madhya Pradesh, India',
      grades: ['Grade A'],
      moq: { quantity: 25, unit: 'MT' },
      createdBy: admin!._id,
    });

    const buyer = await BuyerModel.create({
      companyName: 'Al Noor Trading LLC',
      country: 'UAE',
      primaryEmail: 'procurement@alnoor-test.ae',
      preferredCurrency: 'USD',
      onboardingStatus: 'active',
    });

    const enquiry = await EnquiryModel.create({
      referenceCode: 'ENQ-2026-0001',
      type: 'rfq',
      companyName: buyer.companyName,
      contactName: 'Tariq',
      email: buyer.primaryEmail,
      phone: '+971500000001',
      country: 'UAE',
      productInterest: product.name,
      productId: product._id,
      buyerId: buyer._id,
      message: 'Please send CIF Jebel Ali offer for 25 MT.',
    });

    const supplier = await SupplierModel.create({
      companyName: 'MP Agro Mills Pvt Ltd',
      location: 'Raisen',
      state: 'Madhya Pradesh',
      productsSupplied: ['Rice'],
      contacts: [{ name: 'R. Verma', phone: '+919999999999' }],
    });

    const quotation = await QuotationModel.create({
      quoteNumber: 'JDE-QT-2026-0001',
      buyerId: buyer._id,
      enquiryId: enquiry._id,
      items: [
        {
          productId: product._id,
          productName: product.name,
          grade: 'Grade A',
          packaging: '25kg PP',
          quantity: 25,
          unit: 'MT',
          unitPrice: 1200,
          lineTotal: 30000,
        },
      ],
      currency: 'USD',
      subtotal: 30000,
      incoterm: 'CIF',
      portOfLoading: 'Mundra',
      destinationPort: 'Jebel Ali',
      paymentTerms: '30% Advance, 70% against BL',
      validUntil: new Date(Date.now() + 7 * 86400 * 1000),
      createdBy: admin!._id,
    });

    const order = await OrderModel.create({
      orderNumber: 'JDE-ORD-2026-0001',
      quotationId: quotation._id,
      buyerId: buyer._id,
      items: quotation.items,
      currency: 'USD',
      totalAmount: 30000,
      incoterm: 'CIF',
      portOfLoading: 'Mundra',
      destinationPort: 'Jebel Ali',
      paymentTerms: quotation.paymentTerms,
      createdBy: admin!._id,
    });

    const procurement = await ProcurementModel.create({
      procurementCode: 'PROC-2026-0001',
      orderId: order._id,
      supplierId: supplier._id,
      productId: product._id,
      grade: 'Grade A',
      quantity: 25,
      unit: 'MT',
      unitCost: 85000,
      currency: 'INR',
      createdBy: admin!._id,
    });

    const shipment = await ShipmentModel.create({
      shipmentNumber: 'SHP-2026-0001',
      orderId: order._id,
      buyerId: buyer._id,
      portOfLoading: 'Mundra',
      destinationPort: 'Jebel Ali',
      containerNumbers: ['MSCU1234567'],
      status: 'scheduled',
    });

    const doc = await DocumentModel.create({
      title: 'Commercial Invoice #1',
      category: 'commercial_invoice',
      visibility: 'buyer_authorized',
      buyerId: buyer._id,
      orderId: order._id,
      shipmentId: shipment._id,
      storageDriver: 'local',
      storageKey: 'private/orders/test-ci-1.pdf',
      originalFilename: 'ci-1.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      checksumSha256: 'abc123',
      uploadedBy: admin!._id,
    });

    const payment = await PaymentModel.create({
      invoiceNumber: 'INV-2026-0001',
      orderId: order._id,
      buyerId: buyer._id,
      type: 'advance',
      currency: 'USD',
      amount: 9000,
      paidAmount: 9000,
      status: 'paid',
      recordedBy: admin!._id,
    });

    const notif = await NotificationModel.create({
      recipientUserId: admin!._id,
      recipientEmail: admin!.email,
      eventType: 'new_enquiry',
      channel: 'in_app',
      subject: 'New RFQ received',
      payload: { enquiryId: String(enquiry._id) },
    });

    const faq = await CmsFaqModel.create({
      question: 'What is the MOQ for 1121 Basmati Rice?',
      answer: 'Typically 25 MT (1 x 20ft FCL), configurable per contract.',
      category: 'Shipping',
      isPublished: true,
    });

    const asset = await MediaAssetModel.create({
      title: 'Basmati Sack',
      folder: 'products',
      altText: 'Indian Basmati rice export bag',
      storageDriver: 'local',
      storageKey: 'public/media/basmati-sack.jpg',
      publicUrl: '/assets/images/rice-export.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 751448,
      uploadedBy: admin!._id,
    });

    const version = await CmsVersionModel.create({
      entityType: 'page',
      entityId: 'home',
      versionNumber: 1,
      snapshot: { title: 'Home' },
      changeSummary: 'Initial version',
      publishedBy: admin!._id,
    });

    const audit = await AuditLogModel.create({
      actorUserId: admin!._id,
      actorEmail: admin!.email,
      actorRole: 'super_admin',
      action: 'schema.smoke_check',
      resourceType: 'system',
      status: 'success',
    });

    expect(mongoose.isValidObjectId(procurement._id)).toBe(true);
    expect(mongoose.isValidObjectId(doc._id)).toBe(true);
    expect(mongoose.isValidObjectId(payment._id)).toBe(true);
    expect(mongoose.isValidObjectId(notif._id)).toBe(true);
    expect(mongoose.isValidObjectId(faq._id)).toBe(true);
    expect(mongoose.isValidObjectId(asset._id)).toBe(true);
    expect(mongoose.isValidObjectId(version._id)).toBe(true);
    expect(audit.createdAt).toBeInstanceOf(Date);
  });
});
