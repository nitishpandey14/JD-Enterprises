import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import { QC_RESULTS, type QcResult } from '@jd/shared';

export interface GoodsReceiptItem {
  poItemIndex: number;
  productId?: Types.ObjectId | null;
  productName: string;
  grade: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  shortageQuantity: number;
  excessQuantity: number;
  storageLocation?: string;
  batchLotRef?: string;
}

export interface GoodsReceiptAttrs {
  grnNumber: string;
  purchaseOrderId: Types.ObjectId;
  supplierId: Types.ObjectId;
  receivedDate: Date;
  items: GoodsReceiptItem[];
  qualityInspection: {
    overallResult: QcResult;
    productGradeChecked?: string;
    moisturePercent?: number | null;
    brokenGrainPercent?: number | null;
    foreignMatterPercent?: number | null;
    packagingCondition?: string;
    customSpecs: Array<{ label: string; observed: string; passed: boolean }>;
    inspectorId?: Types.ObjectId | null;
    inspectorName?: string | null;
    inspectedAt?: Date | null;
    notes?: string;
  };
  inspectionCompleted: boolean;
  inventoryPosted: boolean;
  attachmentDocumentIds: Types.ObjectId[];
  notes?: string;
  receivedBy?: Types.ObjectId | null;
}

export type GoodsReceiptDocument = HydratedDocument<GoodsReceiptAttrs>;

const grnItemSchema = new Schema<GoodsReceiptItem>(
  {
    poItemIndex: { type: Number, required: true, min: 0 },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
    productName: { type: String, required: true, trim: true, maxlength: 160 },
    grade: { type: String, required: true, trim: true, maxlength: 120 },
    unit: { type: String, required: true, trim: true, maxlength: 40 },
    orderedQuantity: { type: Number, required: true, min: 0 },
    receivedQuantity: { type: Number, required: true, min: 0 },
    acceptedQuantity: { type: Number, required: true, default: 0, min: 0 },
    rejectedQuantity: { type: Number, required: true, default: 0, min: 0 },
    shortageQuantity: { type: Number, required: true, default: 0, min: 0 },
    excessQuantity: { type: Number, required: true, default: 0, min: 0 },
    storageLocation: { type: String, trim: true, maxlength: 160 },
    batchLotRef: { type: String, trim: true, maxlength: 120 },
  },
  { _id: false },
);

const goodsReceiptSchema = new Schema<GoodsReceiptAttrs>(
  {
    grnNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    purchaseOrderId: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    receivedDate: { type: Date, required: true, default: Date.now },
    items: { type: [grnItemSchema], required: true },
    qualityInspection: {
      overallResult: { type: String, enum: QC_RESULTS, required: true, default: 'pending' },
      productGradeChecked: { type: String, trim: true, maxlength: 120 },
      moisturePercent: { type: Number, min: 0, max: 100, default: null },
      brokenGrainPercent: { type: Number, min: 0, max: 100, default: null },
      foreignMatterPercent: { type: Number, min: 0, max: 100, default: null },
      packagingCondition: { type: String, trim: true, maxlength: 200 },
      customSpecs: {
        type: [
          {
            label: { type: String, required: true, trim: true },
            observed: { type: String, required: true, trim: true },
            passed: { type: Boolean, required: true },
          },
        ],
        default: [],
      },
      inspectorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
      inspectorName: { type: String, trim: true, default: null },
      inspectedAt: { type: Date, default: null },
      notes: { type: String, trim: true, maxlength: 2000 },
    },
    inspectionCompleted: { type: Boolean, required: true, default: false },
    inventoryPosted: { type: Boolean, required: true, default: false },
    attachmentDocumentIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Document' }],
      default: [],
    },
    notes: { type: String, trim: true, maxlength: 2000 },
    receivedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'goods_receipts',
    timestamps: true,
  },
);

goodsReceiptSchema.index({ purchaseOrderId: 1, createdAt: -1 });
goodsReceiptSchema.index({ supplierId: 1 });
goodsReceiptSchema.index({ inspectionCompleted: 1 });

export const GoodsReceiptModel: Model<GoodsReceiptAttrs> =
  (mongoose.models.GoodsReceipt as Model<GoodsReceiptAttrs>) ||
  mongoose.model<GoodsReceiptAttrs>('GoodsReceipt', goodsReceiptSchema);
