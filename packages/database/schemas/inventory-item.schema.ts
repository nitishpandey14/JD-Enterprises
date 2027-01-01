import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import { QC_RESULTS, type QcResult } from '@jd/shared';

export interface InventoryItemAttrs {
  lotCode: string;
  productId?: Types.ObjectId | null;
  productName: string;
  grade: string;
  category: 'rice' | 'soybean' | 'other';
  quantityAvailable: number;
  unit: string;
  storageLocation: string;
  batchLotRef: string;
  receivedDate: Date;
  supplierId: Types.ObjectId;
  purchaseOrderId: Types.ObjectId;
  goodsReceiptId: Types.ObjectId;
  qcStatus: QcResult;
  notes?: string;
  createdBy?: Types.ObjectId | null;
}

export type InventoryItemDocument = HydratedDocument<InventoryItemAttrs>;

const inventoryItemSchema = new Schema<InventoryItemAttrs>(
  {
    lotCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
    productName: { type: String, required: true, trim: true, maxlength: 160 },
    grade: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: ['rice', 'soybean', 'other'], required: true, default: 'rice' },
    quantityAvailable: { type: Number, required: true, min: 0.001 },
    unit: { type: String, required: true, trim: true, maxlength: 40 },
    storageLocation: { type: String, required: true, trim: true, maxlength: 160 },
    batchLotRef: { type: String, required: true, trim: true, maxlength: 120 },
    receivedDate: { type: Date, required: true, default: Date.now },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    purchaseOrderId: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true },
    goodsReceiptId: { type: Schema.Types.ObjectId, ref: 'GoodsReceipt', required: true },
    qcStatus: { type: String, enum: QC_RESULTS, required: true },
    notes: { type: String, trim: true, maxlength: 1000 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'inventory_items',
    timestamps: true,
  },
);

inventoryItemSchema.index({ category: 1, productName: 1, grade: 1 });
inventoryItemSchema.index({ purchaseOrderId: 1 });
inventoryItemSchema.index({ goodsReceiptId: 1 });
inventoryItemSchema.index({ supplierId: 1 });

export const InventoryItemModel: Model<InventoryItemAttrs> =
  (mongoose.models.InventoryItem as Model<InventoryItemAttrs>) ||
  mongoose.model<InventoryItemAttrs>('InventoryItem', inventoryItemSchema);
