import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { emailSchema } from '../auth/auth.schemas.js';

export const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'FINANCE', 'SUPPORT'] as const;
export type AdminRoleName = (typeof ADMIN_ROLES)[number];
const roleSchema = z.enum(ADMIN_ROLES);

// ── Admin sign-in ───────────────────────────────────────────────────────────────────
export const adminLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  /** Required once two-factor is set up. */
  totp: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
});
export const totpConfirmSchema = z.object({ code: z.string().regex(/^\d{6}$/) });

export const adminSessionSchema = z.object({
  token: z.string(),
  expiresIn: z.number().int(),
  /** True until the admin has finished setting up two-factor; only the setup endpoints work until then. */
  requiresTwoFactorSetup: z.boolean(),
});
export const adminProfileSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string(),
  role: roleSchema,
  twoFactorEnabled: z.boolean(),
});
export const totpSetupSchema = z.object({ secret: z.string(), otpauthUrl: z.string() });

// ── Users ───────────────────────────────────────────────────────────────────────────
const userStatus = z.enum([
  'PENDING_APPROVAL',
  'ACTIVE',
  'SUSPENDED',
  'BANNED',
  'DEACTIVATED',
  'DELETED',
]);

export const adminUserListQuerySchema = z.object({
  status: userStatus.optional(),
  q: z.string().trim().min(2).max(80).optional().describe('Name or email'),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export const adminUserRowSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  email: z.string(),
  status: userStatus,
  city: z.string().nullable(),
  profileCompletion: z.number().int(),
  emailVerified: z.boolean(),
  /** Finished the sign-up steps and sent the profile for review. */
  onboardingCompleted: z.boolean(),
  photoCount: z.number().int(),
  openReports: z.number().int(),
  createdAt: z.iso.datetime(),
});
export const adminUserPageSchema = pageSchema(adminUserRowSchema);

export const reasonSchema = z.object({ reason: z.string().trim().min(3).max(500) });
export const optionalReasonSchema = z.object({ reason: z.string().trim().max(500).optional() });

export const adminUserActionResultSchema = z.object({ id: z.uuid(), status: userStatus });

// ── Change requests ─────────────────────────────────────────────────────────────────
export const adminRequestListQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('PENDING'),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export const adminRequestSchema = z.object({
  id: z.uuid(),
  field: z.enum(['NAME', 'GENDER']),
  currentValue: z.string().nullable(),
  newValue: z.string(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']),
  reason: z.string().nullable(),
  user: z.object({ id: z.uuid(), displayName: z.string(), email: z.string() }),
  createdAt: z.iso.datetime(),
});
export const adminRequestPageSchema = pageSchema(adminRequestSchema);
export const decisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(500).optional(),
});

// ── Reports ─────────────────────────────────────────────────────────────────────────
export const adminReportListQuerySchema = z.object({
  status: z.enum(['OPEN', 'REVIEWING', 'ACTIONED', 'DISMISSED']).default('OPEN'),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export const adminReportSchema = z.object({
  id: z.uuid(),
  targetType: z.string(),
  targetId: z.uuid(),
  targetName: z.string().nullable(),
  reason: z.string(),
  details: z.string().nullable(),
  status: z.enum(['OPEN', 'REVIEWING', 'ACTIONED', 'DISMISSED']),
  resolution: z.string().nullable(),
  reporter: z.object({ id: z.uuid(), displayName: z.string() }),
  /** The reported post, comment or plan. Null for reports about a person. */
  content: z
    .object({
      text: z.string(),
      author: z.object({ id: z.uuid(), displayName: z.string() }),
      anonymous: z.boolean(),
      removed: z.boolean(),
    })
    .nullable(),
  createdAt: z.iso.datetime(),
});
export const adminReportPageSchema = pageSchema(adminReportSchema);
export const takeDownSchema = z.object({
  resolution: z.string().trim().max(500).optional(),
});
export const resolveReportSchema = z.object({
  status: z.enum(['REVIEWING', 'ACTIONED', 'DISMISSED']),
  resolution: z.string().trim().max(500).optional(),
});

// ── Audit log ───────────────────────────────────────────────────────────────────────
export const auditQuerySchema = z.object({
  entityType: z.string().max(40).optional(),
  entityId: z.uuid().optional(),
  adminId: z.uuid().optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export const auditEntrySchema = z.object({
  id: z.uuid(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()).nullable(),
  admin: z.object({ id: z.uuid(), displayName: z.string() }),
  createdAt: z.iso.datetime(),
});
export const auditPageSchema = pageSchema(auditEntrySchema);

// ── Circles ─────────────────────────────────────────────────────────────────────────
export const adminCircleListQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'ARCHIVED']).default('PENDING'),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export const adminCircleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  category: z.string(),
  skill: z.string().nullable(),
  city: z.string(),
  coverUrl: z.string(),
  showCreator: z.boolean(),
  requiresApproval: z.boolean(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'ARCHIVED']),
  memberCount: z.number().int(),
  reviewNote: z.string().nullable(),
  createdBy: z.object({ id: z.uuid(), displayName: z.string(), email: z.string() }),
  createdAt: z.iso.datetime(),
});
export const adminCirclePageSchema = pageSchema(adminCircleSchema);
export const circleDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(500).optional(),
  /** On approval: people must ask to join instead of joining straight away. */
  requiresApproval: z.boolean().optional(),
});
export const adminCircleResultSchema = z.object({
  id: z.uuid(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'ARCHIVED']),
});
