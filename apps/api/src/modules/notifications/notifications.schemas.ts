import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';

export const notificationSchema = z.object({
  id: z.uuid(),
  /** profile_approved, profile_changes_requested, connection_request, connection_accepted, ... */
  type: z.string(),
  title: z.string().nullable(),
  body: z.string().nullable(),
  /** Where tapping it goes: { "route": "/profile" }. */
  data: z.record(z.string(), z.unknown()).nullable(),
  /** Whom or what it is about, if that has a picture. */
  imageUrl: z.string().nullable(),
  readAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export const notificationPageSchema = pageSchema(notificationSchema);
export const unreadCountSchema = z.object({ count: z.number().int() });

export const markReadSchema = z
  .object({
    ids: z.array(z.uuid()).min(1).max(100).optional(),
    all: z.literal(true).optional(),
  })
  .refine((v) => v.ids !== undefined || v.all === true, 'Send ids or all: true');

export const registerDeviceSchema = z.object({
  platform: z.enum(['ios', 'android']),
  pushToken: z.string().min(10).max(500),
  appVersion: z.string().max(32).optional(),
});
export const deviceSchema = z.object({
  id: z.uuid(),
  platform: z.string(),
  appVersion: z.string().nullable(),
});

export interface NotifyInput {
  type: string;
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
}
