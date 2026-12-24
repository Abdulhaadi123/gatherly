import { z } from 'zod';
import { userSummarySchema } from '../directory/user-summary.service.js';

export const voiceRoomSchema = z.object({
  circleId: z.uuid(),
  /** False until the voice service is set up; the room cannot be joined then. */
  available: z.boolean(),
  max: z.number().int(),
  participants: z.array(
    z.object({
      user: userSummarySchema,
      isMuted: z.boolean(),
      isMe: z.boolean(),
      /** The one who has been in the room the longest. */
      isHost: z.boolean(),
    }),
  ),
  joined: z.boolean(),
  /** How long this talk may still go on. Null in an empty room. */
  secondsLeft: z.number().int().min(0).nullable(),
  /** I may mute people and take them out. */
  isAdmin: z.boolean(),
});
export type VoiceRoomResponse = z.infer<typeof voiceRoomSchema>;

/** How to connect to the sound. */
export const audioPassSchema = z.object({
  provider: z.literal('livekit'),
  url: z.string(),
  token: z.string(),
});

export const voiceJoinedSchema = z.object({
  room: voiceRoomSchema,
  /** Null when this server runs without a voice service. */
  audio: audioPassSchema.nullable(),
});

export const voiceHereSchema = z.object({ muted: z.boolean() });
