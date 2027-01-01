import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface RefreshTokenRecord {
  sessionId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  lastUsedAt?: Date | null;
  revokedAt?: Date | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface UserAttrs {
  email: string;
  fullName: string;
  passwordHash: string;
  roleId: Types.ObjectId;
  buyerId?: Types.ObjectId | null;
  status: 'active' | 'invited' | 'suspended';
  mfaEnabled: boolean;
  mfaSecretEncrypted?: string | null;
  mfaPendingSecretEncrypted?: string | null;
  mfaRecoveryCodeHashes: string[];
  failedLoginAttempts: number;
  lastFailedLoginAt?: Date | null;
  lockedUntil?: Date | null;
  passwordResetTokenHash?: string | null;
  passwordResetExpiresAt?: Date | null;
  passwordChangedAt?: Date | null;
  refreshTokens: RefreshTokenRecord[];
  lastLoginAt?: Date | null;
}

export type UserDocument = HydratedDocument<UserAttrs>;

const refreshTokenSchema = new Schema<RefreshTokenRecord>(
  {
    sessionId: { type: String, required: true },
    familyId: { type: String, required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
    lastUsedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    ipAddress: { type: String, maxlength: 100, default: null },
    userAgent: { type: String, maxlength: 300, default: null },
  },
  { _id: false },
);

const userSchema = new Schema<UserAttrs>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    passwordHash: { type: String, required: true, select: false },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', default: null },
    status: {
      type: String,
      enum: ['active', 'invited', 'suspended'],
      required: true,
      default: 'active',
    },
    mfaEnabled: { type: Boolean, required: true, default: false },
    mfaSecretEncrypted: { type: String, default: null, select: false },
    mfaPendingSecretEncrypted: { type: String, default: null, select: false },
    mfaRecoveryCodeHashes: { type: [String], default: [], select: false },
    failedLoginAttempts: { type: Number, required: true, default: 0, min: 0 },
    lastFailedLoginAt: { type: Date, default: null },
    lockedUntil: { type: Date, default: null },
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpiresAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
    refreshTokens: { type: [refreshTokenSchema], default: [], select: false },
    lastLoginAt: { type: Date, default: null },
  },
  {
    collection: 'users',
    timestamps: true,
  },
);

userSchema.index({ roleId: 1, status: 1 });
userSchema.index({ buyerId: 1 }, { sparse: true });
userSchema.index({ passwordResetTokenHash: 1 }, { sparse: true });

export const UserModel: Model<UserAttrs> =
  (mongoose.models.User as Model<UserAttrs>) || mongoose.model<UserAttrs>('User', userSchema);
