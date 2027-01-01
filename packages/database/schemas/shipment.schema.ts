import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_CHECKLIST_STATUSES,
  INCOTERMS,
  SHIPMENT_STATUSES,
  type DocumentCategory,
  type DocumentChecklistStatus,
  type IncotermCode,
  type ShipmentStatus,
} from '@jd/shared';

export interface ShipmentMilestone {
  code: string;
  title: string;
  location?: string;
  timestamp: Date;
  notes?: string;
  updatedBy?: Types.ObjectId | null;
  updatedByName?: string | null;
}

export interface ShipmentChecklistItem {
  code: string;
  label: string;
  category: DocumentCategory;
  required: boolean;
  status: DocumentChecklistStatus;
  documentId?: Types.ObjectId | null;
  notes?: string;
  updatedBy?: Types.ObjectId | null;
  updatedByName?: string | null;
  updatedAt?: Date | null;
}

export interface ShipmentInternalNote {
  authorId: Types.ObjectId;
  authorName: string;
  note: string;
  createdAt: Date;
}

export interface ShipmentActivityEntry {
  eventType: string;
  summary: string;
  actorUserId?: Types.ObjectId | null;
  actorEmail?: string | null;
  actorName?: string | null;
  createdAt: Date;
}

export interface ShipmentAttrs {
  shipmentNumber: string;
  orderId: Types.ObjectId;
  buyerId: Types.ObjectId;
  portOfLoading: string;
  destinationPort: string;
  destinationCountry?: string;
  incoterm?: IncotermCode;
  shippingLine?: string;
  vesselName?: string;
  voyageNumber?: string;
  bookingReference?: string;
  containerType?: string;
  containerNumbers: string[];
  sealNumbers: string[];
  billOfLadingNumber?: string;
  trackingReference?: string;
  packagesCount?: number | null;
  netWeightKg?: number | null;
  grossWeightKg?: number | null;
  commercialInvoiceNumber?: string;
  packingListNumber?: string;
  shippingInstructionsNotes?: string;
  estimatedDeparture?: Date | null;
  actualDeparture?: Date | null;
  estimatedArrival?: Date | null;
  actualArrival?: Date | null;
  deliveredAt?: Date | null;
  milestones: ShipmentMilestone[];
  checklist: ShipmentChecklistItem[];
  internalNotes: ShipmentInternalNote[];
  activities: ShipmentActivityEntry[];
  status: ShipmentStatus;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
}

export type ShipmentDocument = HydratedDocument<ShipmentAttrs>;

const shipmentSchema = new Schema<ShipmentAttrs>(
  {
    shipmentNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', required: true },
    portOfLoading: { type: String, required: true, trim: true, maxlength: 120 },
    destinationPort: { type: String, required: true, trim: true, maxlength: 120 },
    destinationCountry: { type: String, trim: true, maxlength: 100 },
    incoterm: { type: String, enum: INCOTERMS },
    shippingLine: { type: String, trim: true, maxlength: 120 },
    vesselName: { type: String, trim: true, maxlength: 120 },
    voyageNumber: { type: String, trim: true, maxlength: 60 },
    bookingReference: { type: String, trim: true, maxlength: 80 },
    containerType: { type: String, trim: true, maxlength: 80 },
    containerNumbers: { type: [String], default: [] },
    sealNumbers: { type: [String], default: [] },
    billOfLadingNumber: { type: String, trim: true, maxlength: 80 },
    trackingReference: { type: String, trim: true, maxlength: 120 },
    packagesCount: { type: Number, default: null, min: 0 },
    netWeightKg: { type: Number, default: null, min: 0 },
    grossWeightKg: { type: Number, default: null, min: 0 },
    commercialInvoiceNumber: { type: String, trim: true, maxlength: 60 },
    packingListNumber: { type: String, trim: true, maxlength: 60 },
    shippingInstructionsNotes: { type: String, trim: true, maxlength: 2000 },
    estimatedDeparture: { type: Date, default: null },
    actualDeparture: { type: Date, default: null },
    estimatedArrival: { type: Date, default: null },
    actualArrival: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    milestones: {
      type: [
        {
          code: { type: String, required: true, trim: true },
          title: { type: String, required: true, trim: true },
          location: { type: String, trim: true },
          timestamp: { type: Date, required: true, default: Date.now },
          notes: { type: String, trim: true, maxlength: 1000 },
          updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
          updatedByName: { type: String, trim: true, default: null },
        },
      ],
      default: [],
    },
    checklist: {
      type: [
        {
          code: { type: String, required: true, trim: true },
          label: { type: String, required: true, trim: true, maxlength: 160 },
          category: { type: String, enum: DOCUMENT_CATEGORIES, required: true },
          required: { type: Boolean, required: true, default: true },
          status: {
            type: String,
            enum: DOCUMENT_CHECKLIST_STATUSES,
            required: true,
            default: 'pending',
          },
          documentId: { type: Schema.Types.ObjectId, ref: 'Document', default: null },
          notes: { type: String, trim: true, maxlength: 500 },
          updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
          updatedByName: { type: String, trim: true, default: null },
          updatedAt: { type: Date, default: null },
        },
      ],
      default: [],
    },
    internalNotes: {
      type: [
        {
          authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          authorName: { type: String, required: true, trim: true },
          note: { type: String, required: true, trim: true, maxlength: 2000 },
          createdAt: { type: Date, required: true, default: Date.now },
        },
      ],
      default: [],
    },
    activities: {
      type: [
        {
          eventType: { type: String, required: true, trim: true },
          summary: { type: String, required: true, trim: true, maxlength: 500 },
          actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
          actorEmail: { type: String, trim: true, default: null },
          actorName: { type: String, trim: true, default: null },
          createdAt: { type: Date, required: true, default: Date.now },
        },
      ],
      default: [],
    },
    status: { type: String, enum: SHIPMENT_STATUSES, required: true, default: 'scheduled' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    collection: 'shipments',
    timestamps: true,
  },
);

shipmentSchema.index({ orderId: 1, status: 1 });
shipmentSchema.index({ buyerId: 1, status: 1 });
shipmentSchema.index({ trackingReference: 1 }, { sparse: true });
shipmentSchema.index({ billOfLadingNumber: 1 }, { sparse: true });
shipmentSchema.index({ destinationPort: 1, createdAt: -1 });

export const ShipmentModel: Model<ShipmentAttrs> =
  (mongoose.models.Shipment as Model<ShipmentAttrs>) ||
  mongoose.model<ShipmentAttrs>('Shipment', shipmentSchema);
