import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { ALLOWED_IMAGE_TYPES } from '../../infrastructure/storage/object-storage.js';
import { userSummarySchema } from '../directory/user-summary.service.js';
import { postSchema } from './posts.schemas.js';

export const PHOTO_FOLDER = 'event-photos';
export const MAX_PHOTOS_PER_PERSON = 20;
export const MAX_CLIPS_PER_PERSON = 10;

// ── Requests ────────────────────────────────────────────────────────────────────────
const key = z.string().min(10).max(300);

export const eventPhotoUploadSchema = z.object({
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive(),
});

export const addEventPhotoSchema = z.object({ key });

/** Both are uploaded with the slots of an ordinary post. The picture is the clip's poster. */
export const addEventClipSchema = z.object({ videoKey: key, imageKey: key.optional() });
export type AddEventClipInput = z.infer<typeof addEventClipSchema>;

// ── Responses ───────────────────────────────────────────────────────────────────────
export const eventPhotoSchema = z.object({
  /** Also the id of the post that shows it in the feed. */
  id: z.uuid(),
  eventId: z.uuid(),
  url: z.string(),
  author: userSummarySchema.nullable(),
  /** I added it, or I run the event: I may remove it. */
  canRemove: z.boolean(),
  createdAt: z.iso.datetime(),
});
export const eventPhotoPageSchema = pageSchema(eventPhotoSchema);

export const eventClipSchema = postSchema.extend({ canRemove: z.boolean() });
export const eventClipPageSchema = pageSchema(eventClipSchema);
