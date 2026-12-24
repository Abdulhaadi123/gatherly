import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
} from '../../infrastructure/storage/object-storage.js';
import { userSummarySchema } from '../directory/user-summary.service.js';

export const MAX_POST_LENGTH = 5000;
export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 6;
export const MAX_POLL_OPTION_LENGTH = 80;

/** Where each kind of picture is kept, inside the uploader's own folder. */
export const IMAGE_FOLDERS = { post: 'post-images', comment: 'comment-images' } as const;
export const VIDEO_FOLDER = 'post-videos';

// ── Requests ────────────────────────────────────────────────────────────────────────
export const imageUploadRequestSchema = z.object({
  purpose: z.enum(['post', 'comment']),
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive(),
});

export const videoUploadRequestSchema = z.object({
  contentType: z.enum(ALLOWED_VIDEO_TYPES),
  sizeBytes: z.number().int().positive(),
});

export const imageKey = z.string().min(10).max(300);

export const createPostSchema = z
  .object({
    body: z.string().trim().max(MAX_POST_LENGTH).default(''),
    /** Leave out for the activity feed. */
    circleId: z.uuid().optional(),
    isAnonymous: z.boolean().default(false),
    /** Also show it to people in other cities who switch "Global posts" on. */
    isGlobal: z.boolean().default(false),
    /** With a video, this picture is its poster. */
    imageKey: imageKey.optional(),
    videoKey: imageKey.optional(),
    poll: z
      .object({
        allowMultiple: z.boolean().default(false),
        options: z
          .array(z.string().trim().min(1).max(MAX_POLL_OPTION_LENGTH))
          .min(MIN_POLL_OPTIONS)
          .max(MAX_POLL_OPTIONS)
          .refine(
            (options) => new Set(options.map((o) => o.toLocaleLowerCase())).size === options.length,
            'Poll options must be different from each other',
          ),
      })
      .optional(),
  })
  .refine((post) => post.body.length > 0 || post.imageKey || post.videoKey || post.poll, {
    message: 'Write something, add a picture, a video or a poll',
    path: ['body'],
  });
export type CreatePostInput = z.infer<typeof createPostSchema>;

/** Only the words can change: a picture or a poll people have answered stays what it was. */
export const updatePostSchema = z.object({ body: z.string().trim().max(MAX_POST_LENGTH) });

export const feedQuerySchema = z.object({
  /** A circle's posts. Leave out for the activity feed. */
  circleId: z.uuid().optional(),
  sort: z.enum(['recommended', 'latest']).default('latest'),
  /** Activity feed only: also show global posts from other cities. */
  global: z
    .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
    .default(false),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type FeedQuery = z.infer<typeof feedQuerySchema>;

export const myListQuerySchema = z.object({
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const minePostsQuerySchema = myListQuerySchema.extend({
  /** Only the activity feed's posts, or only the ones written in circles. Leave out for both. */
  in: z.enum(['feed', 'circle']).optional(),
});
export type MinePostsQuery = z.infer<typeof minePostsQuerySchema>;

export const voteSchema = z.object({
  /** The full set of options the person now votes for. An empty list takes the vote back. */
  optionIds: z.array(z.uuid()).max(MAX_POLL_OPTIONS),
});

// ── Responses ───────────────────────────────────────────────────────────────────────
export const authorSchema = userSummarySchema.extend({
  /** Approved in the last two weeks: the app shows a "New here" badge. */
  isNew: z.boolean(),
});

export const pollSchema = z.object({
  allowMultiple: z.boolean(),
  totalVotes: z.number().int(),
  options: z.array(
    z.object({
      id: z.uuid(),
      text: z.string(),
      voteCount: z.number().int(),
      votedByMe: z.boolean(),
    }),
  ),
});
export type PollResponse = z.infer<typeof pollSchema>;

/** What a linked page says about itself. */
export const linkPreviewSchema = z.object({
  url: z.string(),
  host: z.string(),
  title: z.string(),
  description: z.string().nullable(),
});
export type LinkPreview = z.infer<typeof linkPreviewSchema>;

export const postSchema = z.object({
  id: z.uuid(),
  body: z.string(),
  createdAt: z.iso.datetime(),
  /** Its author changed the words after posting. */
  isEdited: z.boolean(),
  isAnonymous: z.boolean(),
  isGlobal: z.boolean(),
  /** Kept on top of this list by the team. */
  isPinned: z.boolean(),
  isMine: z.boolean(),
  /** Its author deleted it. It stays, without pictures, for those who answered. */
  isLeft: z.boolean(),
  /** Null for an anonymous post by someone else. */
  author: authorSchema.nullable(),
  city: z.object({ id: z.uuid(), name: z.string(), nameAr: z.string().nullable() }).nullable(),
  circle: z.object({ id: z.uuid(), name: z.string(), coverUrl: z.string() }).nullable(),
  /** The event this picture or clip was shared from. */
  event: z.object({ id: z.uuid(), title: z.string() }).nullable(),
  /** The first link in the body, once its page has been read. */
  linkPreview: linkPreviewSchema.nullable(),
  imageUrls: z.array(z.string()),
  videoUrl: z.string().nullable(),
  likeCount: z.number().int(),
  commentCount: z.number().int(),
  likedByMe: z.boolean(),
  poll: pollSchema.nullable(),
});
export type PostResponse = z.infer<typeof postSchema>;

/** What a post said, oldest first. The last one is what it says now. */
export const postHistorySchema = z.object({
  items: z.array(z.object({ body: z.string(), writtenAt: z.iso.datetime() })),
});
export type PostHistory = z.infer<typeof postHistorySchema>;
export const postPageSchema = pageSchema(postSchema);

export const likeResultSchema = z.object({ likeCount: z.number().int(), likedByMe: z.boolean() });
export const likerPageSchema = pageSchema(userSummarySchema);
