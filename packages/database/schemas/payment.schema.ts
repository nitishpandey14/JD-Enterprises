import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  CURRENCIES,
  PAYMENT_STATUSES,
  PAYMENT_TYPES,
  type CurrencyCode,
  type PaymentStatus,
  type PaymentType,
} from '@jd/shared';

export interface PaymentAttrs {
  invoiceNumber?: string | null;
  direction: 'inbound' | 'outbound';
  orderId?: Types.ObjectId | null;
  buyerId?: Types.ObjectId | null;
  purchaseOrderId?: Types.ObjectId | null;
  supplierId?: Types.ObjectId | null;
  type: PaymentType;
  currency: CurrencyCode;
  amount: number;
  paidAmount: number;
  dueDate?: Date | null;
  paidAt?: Date | null;
  method?: string;
  reference?: string;
  status: PaymentStatus;
  verified: boolean;
  verifiedBy?: Types.ObjectId | null;
  verifiedByName?: string | null;
  verifiedAt?: Date | null;
  notes?: string;
  recordedBy: Types.ObjectId;
}

export type PaymentDocument = HydratedDocument<PaymentAttrs>;

const paymentSchema = new Schema<PaymentAttrs>(
  {
    invoiceNumber: { type: String, trim: true, uppercase: true, maxlength: 60 },
    direction: {
      type: String,
      enum: ['inbound', 'outbound'],
      required: true,
      default: 'inbound',
    },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', default: null },
    purchaseOrderId: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
    type: { type: String, enum: PAYMENT_TYPES, required: true },
    currency: { type: String, enum: CURRENCIES, required: true, default: 'USD' },
    amount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, required: true, default: 0, min: 0 },
    dueDate: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    method: { type: String, trim: true, maxlength: 80 },
    reference: { type: String, trim: true, maxlength: 120 },
    status: { type: String, enum: PAYMENT_STATUSES, required: true, default: 'pending' },
    verified: { type: Boolean, required: true, default: false },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedByName: { type: String, trim: true, default: null },
    verifiedAt: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 1000 },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    collection: 'payments',
    timestamps: true,
  },
);

paymentSchema.pre('validate', function (next) {
  if (this.direction === 'outbound') {
    if (!this.purchaseOrderId || !this.supplierId) {
      next(new Error('Outbound supplier payment requires purchaseOrderId and supplierId.'));
      return;
    }
  } else if (!this.orderId || !this.buyerId) {
    next(new Error('Inbound buyer order payment requires orderId and buyerId.'));
    return;
  }
  next();
});

paymentSchema.index({ invoiceNumber: 1 }, { unique: true, sparse: true });
paymentSchema.index({ orderId: 1, createdAt: -1 });
paymentSchema.index({ buyerId: 1, status: 1 });
paymentSchema.index({ purchaseOrderId: 1, createdAt: -1 });
paymentSchema.index({ supplierId: 1, status: 1 });

export const PaymentModel: Model<PaymentAttrs> =
  (mongoose.models.Payment as Model<PaymentAttrs>) ||
  mongoose.model<PaymentAttrs>('Payment', paymentSchema);
