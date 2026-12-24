import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Publishes } from '../../common/auth/auth.types.js';
import { ZodBody, ZodResponse } from '../../common/zod/zod-http.js';
import { voiceHereSchema, voiceJoinedSchema, voiceRoomSchema } from './voice.schemas.js';
import { VoiceService } from './voice.service.js';

const id = z.uuid();
const MINUTE = 60_000;

/** The voice room of a circle. The sound itself runs over the voice service, not through this API. */
@ApiBearerAuth()
@ApiTags('voice')
@Controller('circles/:circleId/voice')
export class VoiceController {
  constructor(private readonly voice: VoiceService) {}

  @Get()
  @ApiOperation({ summary: 'Who is in the voice room (members)' })
  @ZodResponse(200, voiceRoomSchema)
  room(@CurrentUser() user: AuthUser, @Param('circleId', { schema: id }) circleId: string) {
    return this.voice.room(user.id, circleId);
  }

  @Post('join')
  // Speaking to a room is publishing: someone muted by the moderators cannot do it.
  @Publishes()
  @Throttle({ default: { limit: 20, ttl: MINUTE } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Take one of the ten places, microphone off' })
  @ZodResponse(200, voiceJoinedSchema)
  join(@CurrentUser() user: AuthUser, @Param('circleId', { schema: id }) circleId: string) {
    return this.voice.join(user.id, circleId);
  }

  @Put('me')
  @ApiOperation({ summary: 'I am still here, and my microphone is on or off. Every 15 seconds' })
  @ZodBody(voiceHereSchema)
  @ZodResponse(200, voiceRoomSchema)
  here(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Body({ schema: voiceHereSchema }) body: z.infer<typeof voiceHereSchema>,
  ) {
    return this.voice.here(user.id, circleId, body.muted);
  }

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Leave the voice room' })
  async leave(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
  ): Promise<void> {
    await this.voice.leave(user.id, circleId);
  }

  @Post('participants/:userId/mute')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Turn somebody's microphone off (admins)" })
  async mute(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Param('userId', { schema: id }) userId: string,
  ): Promise<void> {
    await this.voice.mute(user.id, circleId, userId);
  }

  @Delete('participants/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Take somebody out of the room for a while (admins)' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Param('userId', { schema: id }) userId: string,
  ): Promise<void> {
    await this.voice.remove(user.id, circleId, userId);
  }
}
