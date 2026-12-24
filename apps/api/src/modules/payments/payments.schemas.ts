import { z } from 'zod';
import { ALLOWED_IMAGE_TYPES } from '../../infrastructure/storage/object-storage.js';

export const PROOF_FOLDER = 'payment-proofs';

export const proofUploadSchema = z.object({
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive(),
});

export const submitPaymentSchema = z.object({
  /** The transaction number printed on the bank or wallet receipt. */
  reference: z.string().trim().min(4).max(60),
  proofKey: z.string().min(10).max(300),
});
export type SubmitPaymentInput = z.infer<typeof submitPaymentSchema>;

export const refundRequestSchema = z.object({
  reason: z.string().trim().min(5).max(500),
  /** Where to send the money back. Stored encrypted. */
  accountDetails: z.string().trim().min(5).max(200),
});

export const payoutAccountInputSchema = z.object({
  /** Which bank or wallet it is. */
  provider: z.string().trim().min(2).max(60),
  accountTitle: z.string().trim().min(2).max(80),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{6,34}$/, 'Letters and numbers only, no spaces'),
});
export type PayoutAccountInput = z.infer<typeof payoutAccountInputSchema>;

export const payoutAccountSchema = z.object({
  account: z
    .object({
      provider: z.string(),
      accountTitle: z.string(),
      last4: z.string(),
    })
    .nullable(),
});

export const paymentInstructionsSchema = z.object({
  /** Where to send money, as written by the team. Empty until it is set up. */
  instructions: z.string(),
});

export const paymentResultSchema = z.object({
  id: z.uuid(),
  status: z.enum(['SUBMITTED', 'VERIFIED']),
});

export const refundableSchema = z.object({
  items: z.array(
    z.object({
      eventId: z.uuid(),
      title: z.string(),
      startsAt: z.iso.datetime(),
      amountMinor: z.number().int(),
    }),
  ),
});

export const refundResultSchema = z.object({ id: z.uuid(), status: z.enum(['OPEN']) });

export const earningsSchema = z.object({
  /** Owed to me now, in paisa. */
  balanceMinor: z.number().int(),
  /** The part that can be paid out: from events that have ended. */
  availableMinor: z.number().int(),
  paidOutMinor: z.number().int(),
});
