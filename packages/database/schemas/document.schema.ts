import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_CHECKLIST_STATUSES,
  DOCUMENT_VISIBILITIES,
  type DocumentCategory,
  type DocumentChecklistStatus,
  type DocumentVisibility,
} from '@jd/shared';

export interface DocumentAttrs {
  title: string;
  category: DocumentCategory;
  visibility: DocumentVisibility;
  buyerId?: Types.ObjectId | null;
  enquiryId?: Types.ObjectId | null;
  rfqId?: Types.ObjectId | null;
  orderId?: Types.ObjectId | null;
  shipmentId?: Types.ObjectId | null;
  quotationId?: Types.ObjectId | null;
  supplierId?: Types.ObjectId | null;
  procurementRequestId?: Types.ObjectId | null;
  supplierQuotationId?: Types.ObjectId | null;
  purchaseOrderId?: Types.ObjectId | null;
  goodsReceiptId?: Types.ObjectId | null;
  storageDriver: 'r2' | 'local';
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  checklistStatus: DocumentChecklistStatus;
  uploadedBy?: Types.ObjectId | null;
}

export type TradeDocument = HydratedDocument<DocumentAttrs>;

const documentSchema = new Schema<DocumentAttrs>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, enum: DOCUMENT_CATEGORIES, required: true },
    visibility: {
      type: String,
      enum: DOCUMENT_VISIBILITIES,
      required: true,
      default: 'admin_only',
    },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', default: null },
    enquiryId: { type: Schema.Types.ObjectId, ref: 'Enquiry', default: null },
    rfqId: { type: Schema.Types.ObjectId, ref: 'Rfq', default: null },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
    shipmentId: { type: Schema.Types.ObjectId, ref: 'Shipment', default: null },
    quotationId: { type: Schema.Types.ObjectId, ref: 'Quotation', default: null },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
    procurementRequestId: {
      type: Schema.Types.ObjectId,
      ref: 'ProcurementRequest',
      default: null,
    },
    supplierQuotationId: {
      type: Schema.Types.ObjectId,
      ref: 'SupplierQuotation',
      default: null,
    },
    purchaseOrderId: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
    goodsReceiptId: { type: Schema.Types.ObjectId, ref: 'GoodsReceipt', default: null },
    storageDriver: { type: String, enum: ['r2', 'local'], required: true, default: 'local' },
    storageKey: { type: String, required: true, unique: true, trim: true },
    originalFilename: { type: String, required: true, trim: true, maxlength: 255 },
    mimeType: { type: String, required: true, trim: true, maxlength: 120 },
    sizeBytes: { type: Number, required: true, min: 1 },
    checksumSha256: { type: String, required: true, trim: true },
    checklistStatus: {
      type: String,
      enum: DOCUMENT_CHECKLIST_STATUSES,
      required: true,
      default: 'pending',
    },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'documents',
    timestamps: true,
  },
);

documentSchema.index({ buyerId: 1, visibility: 1 });
documentSchema.index({ enquiryId: 1 });
documentSchema.index({ rfqId: 1 });
documentSchema.index({ quotationId: 1 });
documentSchema.index({ orderId: 1, category: 1 });
documentSchema.index({ shipmentId: 1 });
documentSchema.index({ supplierId: 1, category: 1 });
documentSchema.index({ purchaseOrderId: 1 });
documentSchema.index({ goodsReceiptId: 1 });

export const DocumentModel: Model<DocumentAttrs> =
  (mongoose.models.Document as Model<DocumentAttrs>) ||
  mongoose.model<DocumentAttrs>('Document', documentSchema);
