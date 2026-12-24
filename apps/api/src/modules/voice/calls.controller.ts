import { Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Publishes } from '../../common/auth/auth.types.js';
import { ZodResponse } from '../../common/zod/zod-http.js';
import { callJoinedSchema, callSchema } from './calls.schemas.js';
import { CallsService } from './calls.service.js';

const id = z.uuid();

@ApiBearerAuth()
@ApiTags('calls')
@Controller()
export class CallsController {
  constructor(private readonly calls: CallsService) {}

  @Post('chats/:chatId/call')
  @Publishes()
  @Throttle({ default: { limit: 10, ttl: 5 * 60_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Call the other person of this chat' })
  @ZodResponse(200, callJoinedSchema)
  start(@CurrentUser() user: AuthUser, @Param('chatId', { schema: id }) chatId: string) {
    return this.calls.start(user.id, chatId);
  }

  @Get('calls/:callId')
  @ApiOperation({ summary: 'One of my calls as it is now' })
  @ZodResponse(200, callSchema)
  one(@CurrentUser() user: AuthUser, @Param('callId', { schema: id }) callId: string) {
    return this.calls.one(user.id, callId);
  }

  @Post('calls/:callId/answer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pick up, or come back into a call that is going on' })
  @ZodResponse(200, callJoinedSchema)
  answer(@CurrentUser() user: AuthUser, @Param('callId', { schema: id }) callId: string) {
    return this.calls.answer(user.id, callId);
  }

  @Post('calls/:callId/end')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Hang up, say no, or stop ringing' })
  async end(
    @CurrentUser() user: AuthUser,
    @Param('callId', { schema: id }) callId: string,
  ): Promise<void> {
    await this.calls.end(user.id, callId);
  }
}
