import crypto from 'node:crypto';
import type {
  SupplierDocumentRefDto,
  SupplierDto,
  SupplierProductDto,
} from '@jd/shared';
import {
  DocumentModel,
  SupplierModel,
  SupplierProductModel,
  type SupplierDocument,
  type SupplierProductDocument,
  type TradeDocument,
} from '@jd/database';
import type {
  SupplierCreateInput,
  SupplierProductCreateInput,
  SupplierProductUpdateInput,
  SupplierQueryInput,
  SupplierUpdateInput,
  SupplierVerificationInput,
} from '@jd/validators';
import { AppError } from '../../middleware/errorHandler.js';
import type { StorageService } from '../../services/storage.service.js';
import type { CrmActor } from '../crm/crm.service.js';

function mapSupplierProductDto(doc: SupplierProductDocument): SupplierProductDto {
  return {
    id: String(doc._id),
    supplierId: String(doc.supplierId),
    productId: doc.productId ? String(doc.productId) : null,
    category: doc.category,
    productName: doc.productName,
    grade: doc.grade,
    specifications: doc.specifications,
    availableQuantity: doc.availableQuantity,
    unit: doc.unit,
    packaging: doc.packaging,
    origin: doc.origin,
    indicativePrice: doc.indicativePrice,
    currency: doc.currency,
    availableFrom: doc.availableFrom ? doc.availableFrom.toISOString() : null,
    availableUntil: doc.availableUntil ? doc.availableUntil.toISOString() : null,
    qualityDocumentIds: (doc.qualityDocumentIds ?? []).map((id) => String(id)),
    isActive: doc.isActive,
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    updatedAt: ((doc.get('updatedAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

function mapSupplierDocRefDto(doc: TradeDocument): SupplierDocumentRefDto {
  return {
    id: String(doc._id),
    title: doc.title,
    category: doc.category,
    originalFilename: doc.originalFilename,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

function mapSupplierDto(
  doc: SupplierDocument,
  products?: SupplierProductDocument[],
  documents?: TradeDocument[],
  catalogCount?: number,
): SupplierDto {
  return {
    id: String(doc._id),
    supplierCode: doc.supplierCode,
    companyName: doc.companyName,
    businessType: doc.businessType ?? 'mill',
    location: doc.location,
    state: doc.state,
    country: doc.country,
    region: doc.region,
    address: doc.address,
    email: doc.email,
    phone: doc.phone,
    website: doc.website,
    productCategories: (doc.productCategories ?? ['rice']) as Array<'rice' | 'soybean' | 'other'>,
    productsSupplied: doc.productsSupplied ?? [],
    contacts: (doc.contacts ?? []).map((c) => ({
      name: c.name,
      role: c.role,
      email: c.email,
      phone: c.phone,
      isPrimary: c.isPrimary,
    })),
    verifiedStatus: doc.verifiedStatus,
    verifiedByName: doc.verifiedByName ?? null,
    verifiedAt: doc.verifiedAt ? doc.verifiedAt.toISOString() : null,
    verificationNote: doc.verificationNote,
    isActive: doc.isActive ?? true,
    notes: doc.notes,
    internalNotes: (doc.internalNotes ?? []).map((n) => ({
      authorId: String(n.authorId),
      authorName: n.authorName,
      note: n.note,
      createdAt: n.createdAt ? n.createdAt.toISOString() : new Date().toISOString(),
    })),
    activities: (doc.activities ?? []).map((a, idx) => ({
      id: `sup-act-${String(doc._id)}-${idx}`,
      eventType: a.eventType,
      summary: a.summary,
      actorName: a.actorName ?? null,
      createdAt: a.createdAt ? a.createdAt.toISOString() : new Date().toISOString(),
    })),
    catalogCount,
    products: products ? products.map(mapSupplierProductDto) : undefined,
    documents: documents ? documents.map(mapSupplierDocRefDto) : undefined,
    createdAt: ((doc.get('createdAt') as Date | undefined) ?? new Date()).toISOString(),
    updatedAt: ((doc.get('updatedAt') as Date | undefined) ?? new Date()).toISOString(),
  };
}

export class SuppliersService {
  constructor(private readonly storage: StorageService) {}

  private async generateSupplierCode(): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `JDE-SUP-${year}-`;
    const latest = await SupplierModel.findOne({
      supplierCode: new RegExp(`^${prefix}\\d+$`),
    })
      .sort({ supplierCode: -1 })
      .select('supplierCode')
      .lean();

    let nextSeq = 1;
    if (latest?.supplierCode) {
      const tail = Number.parseInt(latest.supplierCode.replace(prefix, ''), 10);
      if (Number.isFinite(tail)) {
        nextSeq = tail + 1;
      }
    }
    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

  async createSupplier(input: SupplierCreateInput, actor: CrmActor): Promise<SupplierDto> {
    const supplierCode = await this.generateSupplierCode();
    const actorName = actor.fullName ?? actor.email ?? 'Admin';
    const now = new Date();

    const doc = await SupplierModel.create({
      supplierCode,
      companyName: input.companyName.trim(),
      businessType: input.businessType,
      location: input.location.trim(),
      state: input.state.trim(),
      country: input.country.trim(),
      region: input.region?.trim() || undefined,
      address: input.address?.trim() || undefined,
      email: input.email?.trim() || undefined,
      phone: input.phone?.trim() || undefined,
      website: input.website?.trim() || undefined,
      productCategories: input.productCategories,
      productsSupplied: input.productsSupplied,
      contacts: input.contacts,
      // Strict integrity rule: never auto-verify new suppliers on creation
      verifiedStatus: 'pending',
      isActive: input.isActive,
      notes: input.notes?.trim() || undefined,
      activities: [
        {
          eventType: 'supplier_created',
          summary: `Supplier profile ${supplierCode} (${input.companyName.trim()}) created in pending verification status`,
          actorUserId: (actor.userId as never) ?? null,
          actorName,
          actorEmail: actor.email ?? null,
          createdAt: now,
        },
      ],
      createdBy: (actor.userId as never) ?? null,
      updatedBy: (actor.userId as never) ?? null,
    });

    return mapSupplierDto(doc, [], [], 0);
  }

  async listSuppliers(query: SupplierQueryInput): Promise<{
    items: SupplierDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const filter: Record<string, unknown> = {};
    if (query.verifiedStatus !== 'all') {
      filter.verifiedStatus = query.verifiedStatus;
    }
    if (query.active === 'true') {
      filter.isActive = true;
    } else if (query.active === 'false') {
      filter.isActive = false;
    }

    const docs = await SupplierModel.find(filter).sort({ createdAt: -1 });
    const searchLower = query.search?.trim().toLowerCase() ?? '';

    const filtered = docs.filter((doc) => {
      if (query.category !== 'all') {
        const cats = doc.productCategories ?? [];
        if (!cats.includes(query.category)) return false;
      }
      if (searchLower) {
        const haystack = [
          doc.supplierCode,
          doc.companyName,
          doc.location,
          doc.state,
          doc.country,
          doc.email ?? '',
          ...(doc.productsSupplied ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchLower)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const start = (query.page - 1) * query.limit;
    const slice = filtered.slice(start, start + query.limit);

    const items = await Promise.all(
      slice.map(async (doc) => {
        const catalogCount = await SupplierProductModel.countDocuments({ supplierId: doc._id });
        return mapSupplierDto(doc, undefined, undefined, catalogCount);
      }),
    );

    return { items, total, page: query.page, limit: query.limit, totalPages };
  }

  async getSupplierById(id: string): Promise<SupplierDto> {
    const doc = await SupplierModel.findById(id);
    if (!doc) {
      throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier profile not found');
    }
    const [products, docs] = await Promise.all([
      SupplierProductModel.find({ supplierId: doc._id }).sort({ createdAt: -1 }),
      DocumentModel.find({ supplierId: doc._id }).sort({ createdAt: -1 }),
    ]);
    return mapSupplierDto(doc, products, docs, products.length);
  }

  async updateSupplier(
    id: string,
    input: SupplierUpdateInput,
    actor: CrmActor,
  ): Promise<SupplierDto> {
    const doc = await SupplierModel.findById(id);
    if (!doc) {
      throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier profile not found');
    }

    if (input.companyName !== undefined) doc.companyName = input.companyName.trim();
    if (input.businessType !== undefined) doc.businessType = input.businessType;
    if (input.location !== undefined) doc.location = input.location.trim();
    if (input.state !== undefined) doc.state = input.state.trim();
    if (input.country !== undefined) doc.country = input.country.trim();
    if (input.region !== undefined) doc.region = input.region.trim() || undefined;
    if (input.address !== undefined) doc.address = input.address.trim() || undefined;
    if (input.email !== undefined) doc.email = input.email.trim() || undefined;
    if (input.phone !== undefined) doc.phone = input.phone.trim() || undefined;
    if (input.website !== undefined) doc.website = input.website.trim() || undefined;
    if (input.productCategories !== undefined) doc.productCategories = input.productCategories;
    if (input.productsSupplied !== undefined) doc.productsSupplied = input.productsSupplied;
    if (input.contacts !== undefined) doc.contacts = input.contacts as never;
    if (input.isActive !== undefined) doc.isActive = input.isActive;
    if (input.notes !== undefined) doc.notes = input.notes.trim() || undefined;

    doc.updatedBy = (actor.userId as never) ?? null;
    doc.activities.push({
      eventType: 'supplier_updated',
      summary: `Supplier profile details updated by ${actor.fullName ?? actor.email ?? 'Admin'}`,
      actorUserId: (actor.userId as never) ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Admin',
      actorEmail: actor.email ?? null,
      createdAt: new Date(),
    });
    await doc.save();

    return this.getSupplierById(id);
  }

  async verifySupplier(
    id: string,
    input: SupplierVerificationInput,
    actor: CrmActor,
  ): Promise<SupplierDto> {
    const doc = await SupplierModel.findById(id);
    if (!doc) {
      throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier profile not found');
    }

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Admin';
    doc.verifiedStatus = input.verifiedStatus;
    doc.verifiedBy = (actor.userId as never) ?? null;
    doc.verifiedByName = actorName;
    doc.verifiedAt = now;
    doc.verificationNote = input.note?.trim() || undefined;
    doc.updatedBy = (actor.userId as never) ?? null;
    doc.activities.push({
      eventType: 'supplier_verification_updated',
      summary: `Verification status changed to "${input.verifiedStatus}"${input.note ? `: ${input.note.trim()}` : ''}`,
      actorUserId: (actor.userId as never) ?? null,
      actorName,
      actorEmail: actor.email ?? null,
      createdAt: now,
    });
    await doc.save();

    return this.getSupplierById(id);
  }

  async addSupplierNote(id: string, note: string, actor: CrmActor): Promise<SupplierDto> {
    if (!actor.userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user required');
    }
    const doc = await SupplierModel.findById(id);
    if (!doc) {
      throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier profile not found');
    }

    const now = new Date();
    const actorName = actor.fullName ?? actor.email ?? 'Admin';
    doc.internalNotes.push({
      authorId: actor.userId as never,
      authorName: actorName,
      note: note.trim(),
      createdAt: now,
    });
    doc.activities.push({
      eventType: 'supplier_note_added',
      summary: `Internal supplier note added by ${actorName}`,
      actorUserId: actor.userId as never,
      actorName,
      actorEmail: actor.email ?? null,
      createdAt: now,
    });
    await doc.save();

    return this.getSupplierById(id);
  }

  async addSupplierProduct(
    supplierId: string,
    input: SupplierProductCreateInput,
    actor: CrmActor,
  ): Promise<SupplierProductDto> {
    const sup = await SupplierModel.findById(supplierId);
    if (!sup) {
      throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier profile not found');
    }

    const created = await SupplierProductModel.create({
      supplierId: sup._id,
      productId: (input.productId as never) ?? null,
      category: input.category,
      productName: input.productName.trim(),
      grade: input.grade.trim(),
      specifications: input.specifications?.trim() || undefined,
      availableQuantity: input.availableQuantity,
      unit: input.unit.trim(),
      packaging: input.packaging.trim(),
      origin: input.origin.trim(),
      indicativePrice: input.indicativePrice,
      currency: input.currency,
      availableFrom: input.availableFrom ? new Date(input.availableFrom) : null,
      availableUntil: input.availableUntil ? new Date(input.availableUntil) : null,
      qualityDocumentIds: (input.qualityDocumentIds as never[]) ?? [],
      isActive: input.isActive,
      createdBy: (actor.userId as never) ?? null,
    });

    sup.activities.push({
      eventType: 'supplier_product_added',
      summary: `Added catalog product "${created.productName} (${created.grade})"`,
      actorUserId: (actor.userId as never) ?? null,
      actorName: actor.fullName ?? actor.email ?? 'Admin',
      actorEmail: actor.email ?? null,
      createdAt: new Date(),
    });
    await sup.save();

    return mapSupplierProductDto(created);
  }

  async updateSupplierProduct(
    supplierId: string,
    itemId: string,
    input: SupplierProductUpdateInput,
  ): Promise<SupplierProductDto> {
    const doc = await SupplierProductModel.findOne({ _id: itemId, supplierId });
    if (!doc) {
      throw new AppError(404, 'SUPPLIER_PRODUCT_NOT_FOUND', 'Supplier catalog item not found');
    }

    if (input.category !== undefined) doc.category = input.category;
    if (input.productName !== undefined) doc.productName = input.productName.trim();
    if (input.grade !== undefined) doc.grade = input.grade.trim();
    if (input.specifications !== undefined) doc.specifications = input.specifications.trim() || undefined;
    if (input.availableQuantity !== undefined) doc.availableQuantity = input.availableQuantity;
    if (input.unit !== undefined) doc.unit = input.unit.trim();
    if (input.packaging !== undefined) doc.packaging = input.packaging.trim();
    if (input.origin !== undefined) doc.origin = input.origin.trim();
    if (input.indicativePrice !== undefined) doc.indicativePrice = input.indicativePrice;
    if (input.currency !== undefined) doc.currency = input.currency;
    if (input.availableFrom !== undefined) {
      doc.availableFrom = input.availableFrom ? new Date(input.availableFrom) : null;
    }
    if (input.availableUntil !== undefined) {
      doc.availableUntil = input.availableUntil ? new Date(input.availableUntil) : null;
    }
    if (input.isActive !== undefined) doc.isActive = input.isActive;
    await doc.save();

    return mapSupplierProductDto(doc);
  }

  async listAllSupplierProducts(filters?: {
    category?: string;
    supplierId?: string;
  }): Promise<SupplierProductDto[]> {
    const q: Record<string, unknown> = { isActive: true };
    if (filters?.category && filters.category !== 'all') q.category = filters.category;
    if (filters?.supplierId) q.supplierId = filters.supplierId;
    const docs = await SupplierProductModel.find(q).sort({ productName: 1, grade: 1 });
    return docs.map(mapSupplierProductDto);
  }

  async deleteSupplierProduct(supplierId: string, itemId: string): Promise<void> {
    const deleted = await SupplierProductModel.findOneAndDelete({ _id: itemId, supplierId });
    if (!deleted) {
      throw new AppError(404, 'SUPPLIER_PRODUCT_NOT_FOUND', 'Supplier catalog item not found');
    }
  }

  async uploadSupplierDocument(params: {
    supplierId: string;
    title: string;
    category:
      | 'supplier_compliance'
      | 'quality_report'
      | 'supplier_quote'
      | 'purchase_order'
      | 'other'
      | 'compliance';
    file: Express.Multer.File;
    actor: CrmActor;
  }): Promise<SupplierDto> {
    const sup = await SupplierModel.findById(params.supplierId);
    if (!sup) {
      throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier profile not found');
    }

    const saved = await this.storage.uploadObject({
      scope: 'private',
      folder: `suppliers/${sup.supplierCode.toLowerCase()}`,
      originalFilename: params.file.originalname,
      buffer: params.file.buffer,
      contentType: params.file.mimetype,
    });
    const checksum = crypto.createHash('sha256').update(params.file.buffer).digest('hex');

    const tradeDoc = await DocumentModel.create({
      title: params.title.trim(),
      category: params.category,
      visibility: 'admin_only',
      supplierId: sup._id,
      storageDriver: saved.storageDriver,
      storageKey: saved.storageKey,
      originalFilename: params.file.originalname,
      mimeType: params.file.mimetype,
      sizeBytes: saved.sizeBytes,
      checksumSha256: checksum,
      checklistStatus: 'verified',
      uploadedBy: (params.actor.userId as never) ?? null,
    });

    sup.activities.push({
      eventType: 'supplier_document_uploaded',
      summary: `Uploaded supplier document "${params.title.trim()}"`,
      actorUserId: (params.actor.userId as never) ?? null,
      actorName: params.actor.fullName ?? params.actor.email ?? 'Admin',
      actorEmail: params.actor.email ?? null,
      metadata: { documentId: String(tradeDoc._id) },
      createdAt: new Date(),
    });
    await sup.save();

    return this.getSupplierById(params.supplierId);
  }

  async downloadSupplierDocument(
    supplierId: string,
    documentId: string,
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const doc = await DocumentModel.findOne({ _id: documentId, supplierId });
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found for this supplier');
    }
    const obj = await this.storage.readPrivateObject(doc.storageKey);
    return {
      buffer: obj.buffer,
      mimeType: doc.mimeType,
      filename: doc.originalFilename,
    };
  }
}
