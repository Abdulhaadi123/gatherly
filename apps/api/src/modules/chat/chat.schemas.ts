import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { userSummarySchema } from '../directory/user-summary.service.js';
import { pollSchema } from '../posts/posts.schemas.js';

export const MAX_GROUP_MEMBERS = 50;
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_VOICE_MS = 5 * 60_000;
export const CHAT_IMAGE_FOLDER = 'chat-images';
export const CHAT_VOICE_FOLDER = 'chat-voice';
export const VOICE_TYPES = [
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
  'audio/mpeg',
  'audio/webm',
] as const;
export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'] as const;

export const chatKindSchema = z.enum(['direct', 'group', 'circle', 'event', 'plan']);
export type ChatKind = z.infer<typeof chatKindSchema>;

// ── Requests ────────────────────────────────────────────────────────────────────────
export const chatListQuerySchema = z.object({
  tab: z.enum(['people', 'circles', 'events']).default('people'),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});
export type ChatListQuery = z.infer<typeof chatListQuerySchema>;

export const openChatSchema = z.object({
  kind: z.enum(['direct', 'circle', 'event', 'plan']),
  /** The other person, the circle, the event or the plan. */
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
  /** How long to stay quiet. Null turns notifications back on. */
  hours: z.number().int().min(1).max(8760).nullable(),
});

export const chatMediaUploadSchema = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp', ...VOICE_TYPES]),
  sizeBytes: z.number().int().positive(),
});

export const sendMessageSchema = z
  .object({
    kind: z.enum(['TEXT', 'IMAGE', 'VOICE', 'POLL']).default('TEXT'),
    /** The words; for a poll, its question; for a picture, an optional caption. */
    body: z.string().trim().max(MAX_MESSAGE_LENGTH).default(''),
    mediaKey: z.string().min(10).max(300).optional(),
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
    if ((m.kind === 'IMAGE' || m.kind === 'VOICE') && !m.mediaKey)
      wrong('mediaKey', 'Add the file');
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
  /** Newer than this message (catching up after a signal). */
  after: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type MessagesQuery = z.infer<typeof messagesQuerySchema>;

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
  activeNow: z.boolean(),
  /** In a direct chat with read receipts on: the last message the other person has seen. */
  seenMessageId: z.uuid().nullable(),
});
export type ChatDetail = z.infer<typeof chatDetailSchema>;

export const chatMemberSchema = z.object({ user: userSummarySchema, isAdmin: z.boolean() });
export const chatMembersSchema = z.object({ items: z.array(chatMemberSchema) });

export const messageSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  kind: z.enum(['TEXT', 'IMAGE', 'GIF', 'VOICE', 'POLL', 'GAME', 'SYSTEM']),
  body: z.string(),
  mediaUrl: z.string().nullable(),
  durationMs: z.number().int().nullable(),
  sender: userSummarySchema.nullable(),
  /** Set when the sender runs the circle or the event this chat belongs to. */
  senderRole: z.enum(['admin', 'host']).nullable(),
  isMine: z.boolean(),
  deleted: z.boolean(),
  mentionsAll: z.boolean(),
  createdAt: z.iso.datetime(),
  replyTo: z
    .object({ id: z.uuid(), text: z.string(), senderName: z.string().nullable() })
    .nullable(),
  reactions: z.array(z.object({ emoji: z.string(), count: z.number().int(), mine: z.boolean() })),
  poll: pollSchema.nullable(),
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
