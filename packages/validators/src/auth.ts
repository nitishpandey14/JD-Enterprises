import { z } from 'zod';
import { ROLE_NAMES } from '@jd/shared';
import { emailSchema, objectIdSchema, paginationQuerySchema } from './common.js';

export const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/\d/, 'Password must contain at least one digit')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  totpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'MFA code must be a 6-digit number')
    .optional(),
});

export const mfaChallengeVerifySchema = z.object({
  challengeToken: z.string().min(20),
  code: z
    .string()
    .trim()
    .min(6, 'Enter a 6-digit authenticator code or recovery code')
    .max(32),
});

export const mfaSetupVerifySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Verification code must be a 6-digit number'),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(24).max(256),
  newPassword: strongPasswordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: strongPasswordSchema,
});

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(20).max(256),
  fullName: z.string().trim().min(2).max(120),
  password: strongPasswordSchema,
});

export const createStaffUserSchema = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2).max(120),
  roleName: z.enum(ROLE_NAMES).refine((r) => r !== 'buyer', 'Use buyer invitation workflow for buyer accounts'),
  password: strongPasswordSchema,
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'suspended']),
});

export const updateUserRoleSchema = z.object({
  roleName: z.enum(ROLE_NAMES).refine((r) => r !== 'buyer', 'Cannot assign buyer role to staff account'),
});

export const updateRolePermissionsSchema = z.object({
  permissions: z.array(z.string().trim().min(2).max(80)).min(1),
});

export const auditLogQuerySchema = paginationQuerySchema.extend({
  action: z.string().trim().max(120).optional(),
  status: z.enum(['success', 'failure']).optional(),
  actorEmail: z.string().trim().max(254).optional(),
  resourceType: z.string().trim().max(80).optional(),
});

export const userIdParamSchema = z.object({
  id: objectIdSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;
export type MfaChallengeVerifyInput = z.infer<typeof mfaChallengeVerifySchema>;
export type MfaSetupVerifyInput = z.infer<typeof mfaSetupVerifySchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
export type CreateStaffUserInput = z.infer<typeof createStaffUserSchema>;
