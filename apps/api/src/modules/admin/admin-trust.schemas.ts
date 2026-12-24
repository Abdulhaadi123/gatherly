import { z } from 'zod';
import { cursorQuerySchema, pageSchema } from '../../common/pagination/pagination.js';

const reviewStatus = z.enum(['PENDING', 'APPROVED', 'REJECTED']);
export const adminReviewQuerySchema = cursorQuerySchema.extend({
  status: reviewStatus.default('PENDING'),
});

const person = z.object({ id: z.uuid(), displayName: z.string(), email: z.string() });

export const adminFaceCheckPageSchema = pageSchema(
  z.object({
    id: z.uuid(),
    status: reviewStatus,
    reason: z.string().nullable(),
    createdAt: z.iso.datetime(),
    user: person,
    /** Their main photo now. */
    photoUrl: z.string().nullable(),
    /** Gone once the check is decided. */
    selfieUrl: z.string().nullable(),
    /** The main photo is no longer the one the selfie was taken for. */
    photoChanged: z.boolean(),
  }),
);

export const adminAppealPageSchema = pageSchema(
  z.object({
    id: z.uuid(),
    status: reviewStatus,
    message: z.string(),
    reply: z.string().nullable(),
    createdAt: z.iso.datetime(),
    user: person.extend({
      status: z.string(),
      /** Why they were suspended or removed. */
      statusReason: z.string().nullable(),
    }),
  }),
);

export const adminReviewResultSchema = z.object({
  id: z.uuid(),
  status: z.enum(['APPROVED', 'REJECTED']),
});
