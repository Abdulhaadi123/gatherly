import { z } from 'zod';
import { userSummarySchema } from '../directory/user-summary.service.js';
import { audioPassSchema } from './voice.schemas.js';

export const callSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  status: z.enum(['RINGING', 'ACTIVE', 'ENDED', 'MISSED', 'DECLINED']),
  /** I am the one who is calling. */
  isMine: z.boolean(),
  /** The person at the other end. */
  other: userSummarySchema,
  createdAt: z.iso.datetime(),
  answeredAt: z.iso.datetime().nullable(),
});
export type CallResponse = z.infer<typeof callSchema>;

export const callJoinedSchema = z.object({
  call: callSchema,
  /** How to reach the sound. Null: this server has none (development). */
  audio: audioPassSchema.nullable(),
});
