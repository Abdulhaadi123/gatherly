import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Publishes } from '../../common/auth/auth.types.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { messageSchema } from '../chat/chat.schemas.js';
import {
  challengeSchema,
  currentGameSchema,
  gameSchema,
  leaderboardQuerySchema,
  leaderboardSchema,
  playSchema,
} from './games.schemas.js';
import { GamesService } from './games.service.js';
import { LeaderboardsService } from './leaderboards.service.js';

const id = z.uuid();
const MINUTE = 60_000;

/** Games inside chats. A signal on the WebSocket (`game`) says when to read a game again. */
@ApiBearerAuth()
@ApiTags('games')
@Controller()
export class GamesController {
  constructor(
    private readonly games: GamesService,
    private readonly leaderboards: LeaderboardsService,
  ) {}

  @Post('chats/:chatId/games')
  @Publishes()
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Challenge this chat to a game; the first to accept plays' })
  @ZodBody(challengeSchema)
  @ZodResponse(201, messageSchema)
  challenge(
    @CurrentUser() user: AuthUser,
    @Param('chatId', { schema: id }) chatId: string,
    @Body({ schema: challengeSchema }) body: z.infer<typeof challengeSchema>,
  ) {
    return this.games.challenge(user.id, chatId, body);
  }

  @Get('chats/:chatId/games/current')
  @ApiOperation({ summary: 'The newest game in this chat that I play or can still join' })
  @ZodResponse(200, currentGameSchema)
  current(@CurrentUser() user: AuthUser, @Param('chatId', { schema: id }) chatId: string) {
    return this.games.current(user.id, chatId);
  }

  @Get('games/leaderboard')
  @ApiOperation({ summary: 'The best players of a game in my country' })
  @ZodQuery(leaderboardQuerySchema)
  @ZodResponse(200, leaderboardSchema)
  leaderboard(
    @CurrentUser() user: AuthUser,
    @Query({ schema: leaderboardQuerySchema }) query: z.infer<typeof leaderboardQuerySchema>,
  ) {
    return this.leaderboards.top(user.id, query.type);
  }

  @Get('games/:gameId')
  @ApiOperation({ summary: 'A game as I may see it now' })
  @ZodResponse(200, gameSchema)
  view(@CurrentUser() user: AuthUser, @Param('gameId', { schema: id }) gameId: string) {
    return this.games.view(user.id, gameId);
  }

  @Post('games/:gameId/join')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept a challenge, or sit down for a group game' })
  @ZodResponse(200, gameSchema)
  join(@CurrentUser() user: AuthUser, @Param('gameId', { schema: id }) gameId: string) {
    return this.games.join(user.id, gameId);
  }

  @Post('games/:gameId/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Start a group game with everybody who joined' })
  @ZodResponse(200, gameSchema)
  start(@CurrentUser() user: AuthUser, @Param('gameId', { schema: id }) gameId: string) {
    return this.games.start(user.id, gameId);
  }

  @Delete('games/:gameId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Take back or decline a challenge, or leave a lobby' })
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('gameId', { schema: id }) gameId: string,
  ): Promise<void> {
    await this.games.cancel(user.id, gameId);
  }

  @Post('games/:gameId/moves')
  // Every line of a drawing is a move.
  @Throttle({ default: { limit: 240, ttl: MINUTE } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Play. The answer is the game after the move' })
  @ZodBody(playSchema)
  @ZodResponse(200, gameSchema)
  play(
    @CurrentUser() user: AuthUser,
    @Param('gameId', { schema: id }) gameId: string,
    @Body({ schema: playSchema }) body: z.infer<typeof playSchema>,
  ) {
    return this.games.play(user.id, gameId, body.move);
  }

  @Post('games/:gameId/resign')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Give up a duel; the other player wins' })
  @ZodResponse(200, gameSchema)
  resign(@CurrentUser() user: AuthUser, @Param('gameId', { schema: id }) gameId: string) {
    return this.games.resign(user.id, gameId);
  }
}
