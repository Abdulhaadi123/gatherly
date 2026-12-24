import { z } from 'zod';
import { cursorQuerySchema, pageSchema } from '../../common/pagination/pagination.js';

export const adminPostListQuerySchema = cursorQuerySchema.extend({
  q: z.string().trim().min(2).max(60).optional(),
});
export type AdminPostListQuery = z.infer<typeof adminPostListQuerySchema>;

export const pinnedSchema = z.object({ pinned: z.boolean() });

export const adminPostSchema = z.object({
  id: z.uuid(),
  body: z.string(),
  author: z.object({ id: z.uuid(), displayName: z.string() }),
  isAnonymous: z.boolean(),
  city: z.string().nullable(),
  createdAt: z.iso.datetime(),
  likeCount: z.number().int(),
  commentCount: z.number().int(),
});
export const adminPostPageSchema = pageSchema(adminPostSchema).extend({
  /** The one on top of everybody's "Global posts" now. */
  pinned: adminPostSchema.nullable(),
});
