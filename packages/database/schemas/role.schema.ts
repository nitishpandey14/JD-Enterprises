import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';
import { ROLE_NAMES, type RoleName } from '@jd/shared';

export interface RoleAttrs {
  name: RoleName;
  displayName: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
}

export type RoleDocument = HydratedDocument<RoleAttrs>;

const roleSchema = new Schema<RoleAttrs>(
  {
    name: {
      type: String,
      enum: ROLE_NAMES,
      required: true,
      unique: true,
      trim: true,
    },
    displayName: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', trim: true, maxlength: 300 },
    permissions: { type: [String], required: true, default: [] },
    isSystem: { type: Boolean, required: true, default: true },
  },
  {
    collection: 'roles',
    timestamps: true,
  },
);

export const RoleModel: Model<RoleAttrs> =
  (mongoose.models.Role as Model<RoleAttrs>) || mongoose.model<RoleAttrs>('Role', roleSchema);
