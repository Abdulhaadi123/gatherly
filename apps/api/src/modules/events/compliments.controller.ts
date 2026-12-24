import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Publishes } from '../../common/auth/auth.types.js';
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { ComplimentsService } from './compliments.service.js';
import {
  complimentPageSchema,
  complimentPeopleSchema,
  giveComplimentSchema,
} from './events.schemas.js';

const id = z.uuid();
type Paging = z.infer<typeof cursorQuerySchema>;

@ApiBearerAuth()
@ApiTags('events')
@Controller()
export class ComplimentsController {
  constructor(private readonly compliments: ComplimentsService) {}

  @Get('events/:eventId/compliments')
  @ApiOperation({ summary: 'Who was at this event with me, to say something nice to' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, complimentPeopleSchema)
  people(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Query({ schema: cursorQuerySchema }) query: Paging,
  ) {
    return this.compliments.people(user.id, eventId, query);
  }

  @Post('events/:eventId/compliments')
  @Publishes()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Give a compliment to somebody who was there' })
  @ZodBody(giveComplimentSchema)
  async give(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: giveComplimentSchema }) body: z.infer<typeof giveComplimentSchema>,
  ): Promise<void> {
    await this.compliments.give(user.id, eventId, body.userId, body.kind);
  }

  @Get('me/compliments')
  @ApiOperation({ summary: 'The compliments I got; from whom, with Premium' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, complimentPageSchema)
  received(@CurrentUser() user: AuthUser, @Query({ schema: cursorQuerySchema }) query: Paging) {
    return this.compliments.received(user.id, query);
  }
}
