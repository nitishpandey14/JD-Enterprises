import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  PROCUREMENT_REQUEST_STATUSES,
  type ProcurementRequestStatus,
} from '@jd/shared';

export interface ProcurementRequestItem {
  productId?: Types.ObjectId | null;
  productName: string;
  grade: string;
  specifications?: string;
  quantity: number;
  unit: string;
  packagingRequirement?: string;
}

export interface ProcurementRequestAttrs {
  requestNumber: string;
  orderId?: Types.ObjectId | null;
  preferredSupplierIds: Types.ObjectId[];
  selectedSupplierId?: Types.ObjectId | null;
  items: ProcurementRequestItem[];
  requiredDate?: Date | null;
  notes?: string;
  status: ProcurementRequestStatus;
  approvedBy?: Types.ObjectId | null;
  approvedByName?: string | null;
  approvedAt?: Date | null;
  approvalNote?: string;
  activities: Array<{
    eventType: string;
    summary: string;
    actorUserId?: Types.ObjectId | null;
    actorName?: string | null;
    createdAt: Date;
  }>;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
}

export type ProcurementRequestDocument = HydratedDocument<ProcurementRequestAttrs>;

const prItemSchema = new Schema<ProcurementRequestItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
    productName: { type: String, required: true, trim: true, maxlength: 160 },
    grade: { type: String, required: true, trim: true, maxlength: 120 },
    specifications: { type: String, trim: true, maxlength: 500 },
    quantity: { type: Number, required: true, min: 0.001 },
    unit: { type: String, required: true, trim: true, maxlength: 40, default: 'MT' },
    packagingRequirement: { type: String, trim: true, maxlength: 160 },
  },
  { _id: false },
);

const procurementRequestSchema = new Schema<ProcurementRequestAttrs>(
  {
    requestNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
    preferredSupplierIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Supplier' }],
      default: [],
    },
    selectedSupplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
    items: { type: [prItemSchema], required: true },
    requiredDate: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: PROCUREMENT_REQUEST_STATUSES,
      required: true,
      default: 'submitted',
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, trim: true, default: null },
    approvedAt: { type: Date, default: null },
    approvalNote: { type: String, trim: true, maxlength: 600 },
    activities: {
      type: [
        {
          eventType: { type: String, required: true, trim: true, maxlength: 80 },
          summary: { type: String, required: true, trim: true, maxlength: 500 },
          actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
          actorName: { type: String, trim: true, default: null },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'procurement_requests',
    timestamps: true,
  },
);

procurementRequestSchema.index({ status: 1, createdAt: -1 });
procurementRequestSchema.index({ orderId: 1 });
procurementRequestSchema.index({ selectedSupplierId: 1 });

export const ProcurementRequestModel: Model<ProcurementRequestAttrs> =
  (mongoose.models.ProcurementRequest as Model<ProcurementRequestAttrs>) ||
  mongoose.model<ProcurementRequestAttrs>('ProcurementRequest', procurementRequestSchema);
