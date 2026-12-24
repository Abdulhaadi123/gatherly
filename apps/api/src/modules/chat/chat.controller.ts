import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import {
  ChecksWords,
  type AuthUser,
  CurrentUser,
  Publishes,
} from '../../common/auth/auth.types.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { reportResultSchema, reportSchema } from '../friends/friends.schemas.js';
import { uploadTicketSchema } from '../profile/profile.schemas.js';
import {
  addMembersSchema,
  chatDetailSchema,
  chatIdSchema,
  chatListQuerySchema,
  chatMediaUploadSchema,
  chatMembersSchema,
  chatPageSchema,
  chatUnreadSchema,
  chatVoteSchema,
  createGroupSchema,
  messagePageSchema,
  messageSchema,
  messagesQuerySchema,
  muteSchema,
  openChatSchema,
  reactSchema,
  readSchema,
  renameGroupSchema,
  searchMessagesQuerySchema,
  sendMessageSchema,
} from './chat.schemas.js';
import { ConversationsService } from './conversations.service.js';
import { MessagesService } from './messages.service.js';

const id = z.uuid();
const MINUTE = 60_000;
const HOUR = 3_600_000;

/** Chats: the list, messages, groups. Live updates come over the WebSocket at /ws. */
@ApiBearerAuth()
@ApiTags('chats')
@Controller('chats')
export class ChatController {
  constructor(
    private readonly conversations: ConversationsService,
    private readonly messages: MessagesService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My chats of one tab, most recently active first' })
  @ZodQuery(chatListQuerySchema)
  @ZodResponse(200, chatPageSchema)
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: chatListQuerySchema }) query: z.infer<typeof chatListQuerySchema>,
  ) {
    return this.conversations.list(user.id, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'How many chats have something new' })
  @ZodResponse(200, chatUnreadSchema)
  unread(@CurrentUser() user: AuthUser) {
    return this.conversations.unreadChats(user.id);
  }

  @Post('open')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'The chat with a person, or of an event, a plan or the Lounge' })
  @ZodBody(openChatSchema)
  @ZodResponse(200, chatIdSchema)
  open(
    @CurrentUser() user: AuthUser,
    @Body({ schema: openChatSchema }) body: z.infer<typeof openChatSchema>,
  ) {
    return this.conversations.open(user.id, body.kind, body.refId);
  }

  @Post('groups')
  @Publishes()
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Start a group of connections' })
  @ZodBody(createGroupSchema)
  @ZodResponse(201, chatIdSchema)
  createGroup(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createGroupSchema }) body: z.infer<typeof createGroupSchema>,
  ) {
    return this.conversations.createGroup(user.id, body.title, body.memberIds);
  }

  @Post('media-upload-url')
  @Throttle({ default: { limit: 60, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'A signed slot to upload a picture or voice note' })
  @ZodBody(chatMediaUploadSchema)
  @ZodResponse(201, uploadTicketSchema)
  mediaTicket(
    @CurrentUser() user: AuthUser,
    @Body({ schema: chatMediaUploadSchema }) body: z.infer<typeof chatMediaUploadSchema>,
  ) {
    return this.messages.mediaTicket(user.id, body.contentType, body.sizeBytes);
  }

  @Get(':chatId')
  @ApiOperation({ summary: 'One chat: its name, what I may do, and who has seen it' })
  @ZodResponse(200, chatDetailSchema)
  detail(@CurrentUser() user: AuthUser, @Param('chatId', { schema: id }) chatId: string) {
    return this.conversations.detail(user.id, chatId);
  }

  @Patch(':chatId')
  @ChecksWords()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Rename a group (admins)' })
  @ZodBody(renameGroupSchema)
  async rename(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Body({ schema: renameGroupSchema }) body: z.infer<typeof renameGroupSchema>,
  ): Promise<void> {
    await this.conversations.rename(user.id, chatId, body.title);
  }

  @Get(':chatId/members')
  @ApiOperation({ summary: 'Who is in the chat' })
  @ZodResponse(200, chatMembersSchema)
  members(@CurrentUser() user: AuthUser, @Param('chatId', { schema: id }) chatId: string) {
    return this.conversations.members(user.id, chatId);
  }

  @Post(':chatId/members')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Add connections to a group (admins)' })
  @ZodBody(addMembersSchema)
  async addMembers(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Body({ schema: addMembersSchema }) body: z.infer<typeof addMembersSchema>,
  ): Promise<void> {
    await this.conversations.addMembers(user.id, chatId, body.userIds);
  }

  @Delete(':chatId/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove someone (admins), or leave the group' })
  async removeMember(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Param('userId', { schema: id }) userId: string,
  ): Promise<void> {
    await this.conversations.removeMember(user.id, chatId, userId);
  }

  @Put(':chatId/mute')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Silence this chat for a while, or turn it back on' })
  @ZodBody(muteSchema)
  async mute(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Body({ schema: muteSchema }) body: z.infer<typeof muteSchema>,
  ): Promise<void> {
    await this.conversations.mute(user.id, chatId, body.hours);
  }

  @Delete(':chatId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete the chat for me: emptied, and off my list until a new message' })
  async clear(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
  ): Promise<void> {
    await this.conversations.clear(user.id, chatId);
  }

  @Put(':chatId/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'I have seen everything up to this message' })
  @ZodBody(readSchema)
  async read(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Body({ schema: readSchema }) body: z.infer<typeof readSchema>,
  ): Promise<void> {
    await this.conversations.read(user.id, chatId, body.messageId);
  }

  @Get(':chatId/messages')
  @ApiOperation({
    summary:
      'Messages, newest first; older with `before`, up to one with `until`, newer with `after`',
  })
  @ZodQuery(messagesQuerySchema)
  @ZodResponse(200, messagePageSchema)
  history(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Query({ schema: messagesQuerySchema }) query: z.infer<typeof messagesQuerySchema>,
  ) {
    return this.messages.list(user.id, chatId, query);
  }

  @Get(':chatId/search')
  @Throttle({ default: { limit: 60, ttl: MINUTE } })
  @ApiOperation({ summary: 'Messages of this chat with these words, newest first' })
  @ZodQuery(searchMessagesQuerySchema)
  @ZodResponse(200, messagePageSchema)
  search(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Query({ schema: searchMessagesQuerySchema }) query: z.infer<typeof searchMessagesQuerySchema>,
  ) {
    return this.messages.search(user.id, chatId, query);
  }

  @Post(':chatId/messages')
  @Publishes()
  @Throttle({ default: { limit: 90, ttl: MINUTE } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Send a message' })
  @ZodBody(sendMessageSchema)
  @ZodResponse(201, messageSchema)
  send(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Body({ schema: sendMessageSchema }) body: z.infer<typeof sendMessageSchema>,
  ) {
    return this.messages.send(user.id, chatId, body);
  }

  @Get(':chatId/messages/:messageId')
  @ApiOperation({ summary: 'One message, as it is now' })
  @ZodResponse(200, messageSchema)
  one(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Param('messageId', { schema: id }) messageId: string,
  ) {
    return this.messages.one(user.id, chatId, messageId);
  }

  @Delete(':chatId/messages/:messageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove my message (or any, as an admin of the chat)' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Param('messageId', { schema: id }) messageId: string,
  ): Promise<void> {
    await this.messages.remove(user.id, chatId, messageId);
  }

  @Put(':chatId/messages/:messageId/reactions')
  @Throttle({ default: { limit: 120, ttl: MINUTE } })
  @ApiOperation({ summary: 'Add or take back a reaction' })
  @ZodBody(reactSchema)
  @ZodResponse(200, messageSchema)
  react(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Param('messageId', { schema: id }) messageId: string,
    @Body({ schema: reactSchema }) body: z.infer<typeof reactSchema>,
  ) {
    return this.messages.react(user.id, chatId, messageId, body.emoji, body.on);
  }

  @Put(':chatId/messages/:messageId/vote')
  @ApiOperation({ summary: 'Set my vote in a poll' })
  @ZodBody(chatVoteSchema)
  @ZodResponse(200, messageSchema)
  vote(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Param('messageId', { schema: id }) messageId: string,
    @Body({ schema: chatVoteSchema }) body: z.infer<typeof chatVoteSchema>,
  ) {
    return this.messages.vote(user.id, chatId, messageId, body.optionIds);
  }

  @Post(':chatId/messages/:messageId/report')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report a message to the moderators' })
  @ZodBody(reportSchema)
  @ZodResponse(201, reportResultSchema)
  async report(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Param('messageId', { schema: id }) messageId: string,
    @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>,
  ) {
    await this.messages.report(user.id, chatId, messageId, body.reason, body.details);
    return { ok: true as const };
  }
}
