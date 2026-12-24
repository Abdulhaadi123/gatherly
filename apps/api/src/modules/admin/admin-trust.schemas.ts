import { z } from 'zod';
import { cursorQuerySchema, pageSchema } from '../../common/pagination/pagination.js';
import { FaceCheckProblem } from '../../generated/prisma/enums.js';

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
    /** What the camera saw during the check. Gone once it is decided. */
    frameUrls: z.array(z.string()),
    /** Decided by our own server. */
    automatic: z.boolean(),
    /** How unlike the faces are, if our server compared them: above 0.6 is usually somebody else. */
    distance: z.number().nullable(),
    problem: z.enum(FaceCheckProblem).nullable(),
    /** The main photo is no longer the one the check was made for. */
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
