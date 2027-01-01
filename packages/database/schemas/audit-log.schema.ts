import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface AuditLogAttrs {
  actorUserId?: Types.ObjectId | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  changes?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
  status: 'success' | 'failure';
}

export type AuditLogDocument = HydratedDocument<AuditLogAttrs>;

const auditLogSchema = new Schema<AuditLogAttrs>(
  {
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorEmail: { type: String, lowercase: true, trim: true, default: null },
    actorRole: { type: String, trim: true, default: null },
    action: { type: String, required: true, trim: true, maxlength: 120 },
    resourceType: { type: String, required: true, trim: true, maxlength: 80 },
    resourceId: { type: String, trim: true, default: null },
    changes: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, trim: true, default: null },
    userAgent: { type: String, trim: true, maxlength: 300, default: null },
    status: { type: String, enum: ['success', 'failure'], required: true, default: 'success' },
  },
  {
    collection: 'audit_logs',
    timestamps: { createdAt: true, updatedAt: false },
  },
);

auditLogSchema.index({ actorUserId: 1, createdAt: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });

export const AuditLogModel: Model<AuditLogAttrs> =
  (mongoose.models.AuditLog as Model<AuditLogAttrs>) ||
  mongoose.model<AuditLogAttrs>('AuditLog', auditLogSchema);
