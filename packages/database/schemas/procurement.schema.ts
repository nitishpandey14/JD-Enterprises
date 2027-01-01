import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import { CURRENCIES, type CurrencyCode } from '@jd/shared';

export interface ProcurementAttrs {
  procurementCode: string;
  orderId: Types.ObjectId;
  supplierId: Types.ObjectId;
  productId: Types.ObjectId;
  grade: string;
  quantity: number;
  unit: string;
  unitCost: number;
  currency: CurrencyCode;
  expectedReadyDate?: Date | null;
  qualityInspection: {
    status: 'pending' | 'passed' | 'failed';
    moisturePercent?: number;
    notes?: string;
    inspectedAt?: Date | null;
    inspectedBy?: Types.ObjectId | null;
  };
  status: 'planned' | 'sourced' | 'inspected' | 'packed' | 'dispatched' | 'cancelled';
  createdBy?: Types.ObjectId | null;
}

export type ProcurementDocument = HydratedDocument<ProcurementAttrs>;

const procurementSchema = new Schema<ProcurementAttrs>(
  {
    procurementCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    grade: { type: String, required: true, trim: true, maxlength: 120 },
    quantity: { type: Number, required: true, min: 0.01 },
    unit: { type: String, required: true, trim: true, default: 'MT' },
    unitCost: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: CURRENCIES, required: true, default: 'INR' },
    expectedReadyDate: { type: Date, default: null },
    qualityInspection: {
      status: { type: String, enum: ['pending', 'passed', 'failed'], default: 'pending' },
      moisturePercent: { type: Number, min: 0, max: 100 },
      notes: { type: String, trim: true, maxlength: 1000 },
      inspectedAt: { type: Date, default: null },
      inspectedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    },
    status: {
      type: String,
      enum: ['planned', 'sourced', 'inspected', 'packed', 'dispatched', 'cancelled'],
      required: true,
      default: 'planned',
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'procurements',
    timestamps: true,
  },
);

procurementSchema.index({ orderId: 1, status: 1 });
procurementSchema.index({ supplierId: 1 });
procurementSchema.index({ productId: 1 });

export const ProcurementModel: Model<ProcurementAttrs> =
  (mongoose.models.Procurement as Model<ProcurementAttrs>) ||
  mongoose.model<ProcurementAttrs>('Procurement', procurementSchema);
