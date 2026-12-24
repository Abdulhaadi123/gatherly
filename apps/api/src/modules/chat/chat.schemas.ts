import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { GameResult, GameStatus, GameType } from '../../generated/prisma/enums.js';
import { ALLOWED_VIDEO_TYPES } from '../../infrastructure/storage/object-storage.js';
import { userSummarySchema } from '../directory/user-summary.service.js';
import { gifUrlSchema } from '../gifs/gifs.schemas.js';
import { pollSchema } from '../posts/posts.schemas.js';

export const MAX_GROUP_MEMBERS = 50;
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_VOICE_MS = 5 * 60_000;
export const MAX_VIDEO_MS = 60_000;
export const CHAT_IMAGE_FOLDER = 'chat-images';
export const CHAT_VIDEO_FOLDER = 'chat-videos';
export const CHAT_VOICE_FOLDER = 'chat-voice';
export const VOICE_TYPES = [
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
  'audio/mpeg',
  'audio/webm',
] as const;
export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'] as const;

export const chatKindSchema = z.enum(['direct', 'group', 'event', 'plan', 'circle']);
export type ChatKind = z.infer<typeof chatKindSchema>;

// ── Requests ────────────────────────────────────────────────────────────────────────
export const chatListQuerySchema = z.object({
  /** `circles` holds the Lounge of my city, the only circle with a chat. */
  tab: z.enum(['people', 'circles', 'events']).default('people'),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});
export type ChatListQuery = z.infer<typeof chatListQuerySchema>;

export const openChatSchema = z.object({
  kind: z.enum(['direct', 'event', 'plan', 'circle']),
  /** The other person, the event, the plan or the Lounge. */
  refId: z.uuid(),
});

const title = z.string().trim().min(1).max(60);
const people = z
  .array(z.uuid())
  .min(1)
  .max(MAX_GROUP_MEMBERS - 1);
export const createGroupSchema = z.object({ title, memberIds: people });
export const renameGroupSchema = z.object({ title });
export const addMembersSchema = z.object({ userIds: people });

export const muteSchema = z.object({
  /**
   * How long to stay quiet. Null turns notifications back on. A Lounge starts out telling a person
   * only about answers to them: there, null means "tell me when people are talking".
   */
  hours: z.number().int().min(1).max(8760).nullable(),
});

export const chatMediaUploadSchema = z.object({
  contentType: z.enum([
    'image/jpeg',
    'image/png',
    'image/webp',
    ...ALLOWED_VIDEO_TYPES,
    ...VOICE_TYPES,
  ]),
  sizeBytes: z.number().int().positive(),
});

export const sendMessageSchema = z
  .object({
    kind: z.enum(['TEXT', 'IMAGE', 'GIF', 'VOICE', 'VIDEO', 'POLL']).default('TEXT'),
    /** The words; for a poll, its question; for a picture, an optional caption. */
    body: z.string().trim().max(MAX_MESSAGE_LENGTH).default(''),
    mediaKey: z.string().min(10).max(300).optional(),
    /** For a video: the picture to show before it plays. */
    posterKey: z.string().min(10).max(300).optional(),
    gifUrl: gifUrlSchema.optional(),
    durationMs: z.number().int().min(500).max(MAX_VOICE_MS).optional(),
    poll: z
      .object({
        options: z.array(z.string().trim().min(1).max(80)).min(2).max(6),
        allowMultiple: z.boolean().default(false),
      })
      .optional(),
    replyToId: z.uuid().optional(),
    /** Set by the phone so a retry does not send twice. */
    clientId: z.uuid().optional(),
  })
  .superRefine((m, ctx) => {
    const wrong = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (m.kind === 'TEXT' && !m.body) wrong('body', 'Write something');
    if (['IMAGE', 'VOICE', 'VIDEO'].includes(m.kind) && !m.mediaKey)
      wrong('mediaKey', 'Add the file');
    if (m.kind === 'GIF' && !m.gifUrl) wrong('gifUrl', 'Pick a GIF');
    if (m.kind === 'VIDEO' && (m.durationMs ?? 0) > MAX_VIDEO_MS)
      wrong('durationMs', 'Videos can be up to a minute long');
    if (m.kind === 'VOICE' && !m.durationMs) wrong('durationMs', 'Say how long it is');
    if (m.kind === 'POLL') {
      if (!m.body) wrong('body', 'Ask a question');
      const options = m.poll?.options ?? [];
      if (options.length < 2) wrong('poll', 'Give at least two options');
      else if (new Set(options.map((o) => o.toLowerCase())).size !== options.length)
        wrong('poll', 'Each option must be different');
    }
  });
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const messagesQuerySchema = z.object({
  /** Older than this message (scrolling up). */
  before: z.uuid().optional(),
  /** This message and older: the chat as it was then (going to something that was found). */
  until: z.uuid().optional(),
  /** Newer than this message (catching up after a signal). */
  after: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type MessagesQuery = z.infer<typeof messagesQuerySchema>;

export const searchMessagesQuerySchema = z.object({
  q: z.string().trim().min(2).max(60),
  /** Only what was said before this message: the next page of what was found. */
  before: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});
export type SearchMessagesQuery = z.infer<typeof searchMessagesQuerySchema>;

export const reactSchema = z.object({ emoji: z.enum(REACTIONS), on: z.boolean() });
export const chatVoteSchema = z.object({ optionIds: z.array(z.uuid()).max(6) });
export const readSchema = z.object({ messageId: z.uuid() });

// ── Responses ───────────────────────────────────────────────────────────────────────
export const chatSummarySchema = z.object({
  kind: chatKindSchema,
  /** Null until someone has opened this chat. */
  conversationId: z.uuid().nullable(),
  refId: z.uuid(),
  title: z.string(),
  imageUrl: z.string().nullable(),
  lastMessage: z
    .object({
      kind: z.string(),
      /** Empty for pictures, voice notes and removed messages. */
      text: z.string(),
      senderName: z.string().nullable(),
      isMine: z.boolean(),
      /** What happened, for a line the app writes itself. */
      event: z.string().nullable(),
      at: z.iso.datetime(),
    })
    .nullable(),
  unread: z.number().int(),
  muted: z.boolean(),
  activeNow: z.boolean(),
});
export type ChatSummary = z.infer<typeof chatSummarySchema>;
export const chatPageSchema = pageSchema(chatSummarySchema);
export const chatUnreadSchema = z.object({ count: z.number().int() });

export const chatDetailSchema = z.object({
  conversationId: z.uuid(),
  kind: chatKindSchema,
  refId: z.uuid(),
  title: z.string(),
  imageUrl: z.string().nullable(),
  memberCount: z.number().int(),
  /** I may remove messages, and (in a group) manage people. */
  isAdmin: z.boolean(),
  canSend: z.boolean(),
  closedReason: z.enum(['blocked', 'not_connected', 'closed']).nullable(),
  muted: z.boolean(),
  /** New messages here reach the phone. In a Lounge only after asking for it. */
  alerts: z.boolean(),
  activeNow: z.boolean(),
  /** In a direct chat with read receipts on: the last message the other person has seen. */
  seenMessageId: z.uuid().nullable(),
});
export type ChatDetail = z.infer<typeof chatDetailSchema>;

export const chatMemberSchema = z.object({ user: userSummarySchema, isAdmin: z.boolean() });
export const chatMembersSchema = z.object({ items: z.array(chatMemberSchema) });

/** The card of a game in a chat: enough to say what is being played, by whom and how it went. */
export const gameCardSchema = z.object({
  id: z.uuid(),
  type: z.enum(GameType),
  status: z.enum(GameStatus),
  /** Chess: which clock. */
  clock: z.string().nullable(),
  createdById: z.uuid(),
  turnUserId: z.uuid().nullable(),
  /** The first few, in the order they sat down. */
  players: z.array(
    z.object({ user: userSummarySchema, result: z.enum(GameResult).nullable(), score: z.number() }),
  ),
  playerCount: z.number().int(),
  joined: z.boolean(),
});
export type GameCard = z.infer<typeof gameCardSchema>;

export const messageSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  kind: z.enum(['TEXT', 'IMAGE', 'GIF', 'VOICE', 'VIDEO', 'POLL', 'GAME', 'SYSTEM']),
  body: z.string(),
  mediaUrl: z.string().nullable(),
  posterUrl: z.string().nullable(),
  durationMs: z.number().int().nullable(),
  sender: userSummarySchema.nullable(),
  /** Set when the sender runs the event this chat belongs to. */
  senderRole: z.enum(['host']).nullable(),
  isMine: z.boolean(),
  deleted: z.boolean(),
  mentionsAll: z.boolean(),
  createdAt: z.iso.datetime(),
  replyTo: z
    .object({ id: z.uuid(), text: z.string(), senderName: z.string().nullable() })
    .nullable(),
  reactions: z.array(z.object({ emoji: z.string(), count: z.number().int(), mine: z.boolean() })),
  poll: pollSchema.nullable(),
  game: gameCardSchema.nullable(),
  /** For system lines: what happened and to whom. */
  system: z
    .object({
      event: z.string(),
      actorName: z.string().nullable(),
      targetName: z.string().nullable(),
    })
    .nullable(),
});
export type MessageResponse = z.infer<typeof messageSchema>;
export const messagePageSchema = z.object({
  /** Newest first. */
  items: z.array(messageSchema),
  /** More older messages exist (with `before`), or more newer ones (with `after`). */
  hasMore: z.boolean(),
});

export const chatIdSchema = z.object({ conversationId: z.uuid() });
