import { z } from 'zod';

// ── Reusable fields ─────────────────────────────────────────────────────────────────
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const passwordSchema = z.string().min(8, 'Use at least 8 characters').max(128);
export const codeSchema = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');
export const displayNameSchema = z
  .string()
  .trim()
  // No control characters, no excess whitespace.
  .transform((value) => value.replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(2)
      .max(60)
      .regex(/^[^\p{C}]+$/u, 'Invalid characters'),
  );
export const languageSchema = z.enum(['en', 'ar']);

// ── Requests ────────────────────────────────────────────────────────────────────────
export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
  language: languageSchema.default('en'),
  /** The "I agree to the Terms, Community Guidelines and Privacy Policy" checkbox. */
  acceptTerms: z.literal(
    true,
    'You must accept the Terms, Community Guidelines and Privacy Policy',
  ),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  // Not length-checked beyond a cap: the error for a wrong password must look the same as any other.
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200) });
export const verifyEmailSchema = z.object({ code: codeSchema });
export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({
  email: emailSchema,
  code: codeSchema,
  newPassword: passwordSchema,
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});

// ── Responses ───────────────────────────────────────────────────────────────────────
export const tokenPairSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  /** Seconds until the access token expires. */
  expiresIn: z.number().int(),
  tokenType: z.literal('Bearer'),
});

export const authUserSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  email: z.string(),
  status: z.enum(['PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'BANNED', 'DEACTIVATED', 'DELETED']),
  emailVerified: z.boolean(),
  /** False until the sign-up steps are done and the profile was sent for review. */
  onboardingCompleted: z.boolean(),
  language: languageSchema,
});

export const authSessionSchema = z.object({ user: authUserSchema, tokens: tokenPairSchema });
export const okSchema = z.object({ ok: z.literal(true) });
export const emailVerifiedSchema = z.object({ emailVerified: z.literal(true) });
export const loginMethodsSchema = z.object({
  methods: z.array(
    z.object({
      provider: z.enum(['EMAIL', 'GOOGLE', 'APPLE']),
      createdAt: z.iso.datetime(),
    }),
  ),
});

export type TokenPair = z.infer<typeof tokenPairSchema>;
export type AuthUserDto = z.infer<typeof authUserSchema>;
