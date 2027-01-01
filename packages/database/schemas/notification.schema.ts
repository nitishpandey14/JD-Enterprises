import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface NotificationAttrs {
  recipientUserId?: Types.ObjectId | null;
  recipientEmail?: string | null;
  eventType: string;
  channel: 'in_app' | 'email';
  subject: string;
  payload: Record<string, unknown>;
  deliveryStatus: 'queued' | 'sent' | 'failed';
  providerMessageId?: string | null;
  errorMessage?: string | null;
  readAt?: Date | null;
}

export type NotificationDocument = HydratedDocument<NotificationAttrs>;

const notificationSchema = new Schema<NotificationAttrs>(
  {
    recipientUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    recipientEmail: { type: String, lowercase: true, trim: true, default: null },
    eventType: { type: String, required: true, trim: true, maxlength: 80 },
    channel: { type: String, enum: ['in_app', 'email'], required: true },
    subject: { type: String, required: true, trim: true, maxlength: 240 },
    payload: { type: Schema.Types.Mixed, default: {} },
    deliveryStatus: {
      type: String,
      enum: ['queued', 'sent', 'failed'],
      required: true,
      default: 'queued',
    },
    providerMessageId: { type: String, default: null },
    errorMessage: { type: String, default: null },
    readAt: { type: Date, default: null },
  },
  {
    collection: 'notifications',
    timestamps: true,
  },
);

notificationSchema.index({ recipientUserId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ eventType: 1, deliveryStatus: 1 });

export const NotificationModel: Model<NotificationAttrs> =
  (mongoose.models.Notification as Model<NotificationAttrs>) ||
  mongoose.model<NotificationAttrs>('Notification', notificationSchema);
