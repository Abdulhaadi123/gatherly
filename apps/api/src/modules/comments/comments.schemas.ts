import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { userSummarySchema } from '../directory/user-summary.service.js';
import { gifUrlSchema } from '../gifs/gifs.schemas.js';
import { imageKey } from '../posts/posts.schemas.js';

export const MAX_COMMENT_LENGTH = 2000;

// ── Requests ────────────────────────────────────────────────────────────────────────
export const commentListQuerySchema = z.object({
  /** The replies to this comment. Without it, the comments on the post or plan itself. */
  parentId: z.uuid().optional(),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});
export type CommentListQuery = z.infer<typeof commentListQuerySchema>;

const commentFields = {
  body: z.string().trim().max(MAX_COMMENT_LENGTH).default(''),
  imageKey: imageKey.optional(),
  gifUrl: gifUrlSchema.optional(),
  /** The comment being answered. Answering a reply joins the same thread. */
  parentId: z.uuid().optional(),
};
const saysSomething = (comment: {
  body: string;
  imageKey?: string | undefined;
  gifUrl?: string | undefined;
}) => comment.body.length > 0 || comment.imageKey !== undefined || comment.gifUrl !== undefined;
const emptyComment = { message: 'Write something or add a picture', path: ['body'] };

export const createCommentSchema = z
  .object({ ...commentFields, isAnonymous: z.boolean().default(false) })
  .refine(saysSomething, emptyComment);

/** Under a plan people always write as themselves: the author is deciding who to meet. */
export const createPlanCommentSchema = z.object(commentFields).refine(saysSomething, emptyComment);

export type CreateCommentInput = z.infer<typeof createPlanCommentSchema> & {
  isAnonymous?: boolean;
};

// ── Responses ───────────────────────────────────────────────────────────────────────
export const commentSchema = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  likeCount: z.number().int(),
  likedByMe: z.boolean(),
  replyCount: z.number().int(),
  body: z.string(),
  createdAt: z.iso.datetime(),
  isAnonymous: z.boolean(),
  isMine: z.boolean(),
  author: userSummarySchema.nullable(),
  imageUrl: z.string().nullable(),
});
export type CommentResponse = z.infer<typeof commentSchema>;
export const commentPageSchema = pageSchema(commentSchema);

/** One of my own comments, with enough of what it is about to recognise it. */
export const myCommentSchema = z.object({
  id: z.uuid(),
  /** Exactly one of these two is set. */
  postId: z.uuid().nullable(),
  planId: z.uuid().nullable(),
  body: z.string(),
  hasImage: z.boolean(),
  createdAt: z.iso.datetime(),
  /** The start of the post, or the plan's title. */
  snippet: z.string(),
  circleName: z.string().nullable(),
});
export type MyComment = z.infer<typeof myCommentSchema>;
export const myCommentPageSchema = pageSchema(myCommentSchema);
