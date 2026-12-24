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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Publishes } from '../../common/auth/auth.types.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { reportResultSchema, reportSchema } from '../friends/friends.schemas.js';
import { likeResultSchema } from '../posts/posts.schemas.js';
import { CommentsService } from './comments.service.js';
import {
  commentListQuerySchema,
  commentPageSchema,
  commentSchema,
  createPlanCommentSchema,
} from './comments.schemas.js';

const id = z.uuid();
const HOUR = 3_600_000;

/** The conversation under a plan: questions before asking to join, and what is agreed after. Needs an approved profile. */
@ApiBearerAuth()
@ApiTags('plans')
@Controller('plans')
export class PlanCommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get(':planId/comments')
  @ApiOperation({ summary: 'What people say about a plan, oldest first' })
  @ZodQuery(commentListQuerySchema)
  @ZodResponse(200, commentPageSchema)
  list(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Query({ schema: commentListQuerySchema }) query: z.infer<typeof commentListQuerySchema>,
  ) {
    return this.comments.list(user.id, { planId }, query);
  }

  @Post(':planId/comments')
  @Publishes()
  @Throttle({ default: { limit: 120, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Say something about a plan' })
  @ZodBody(createPlanCommentSchema)
  @ZodResponse(201, commentSchema)
  add(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Body({ schema: createPlanCommentSchema }) body: z.infer<typeof createPlanCommentSchema>,
  ) {
    return this.comments.add(user.id, { planId }, body);
  }

  @Put(':planId/comments/:commentId/like')
  @Throttle({ default: { limit: 600, ttl: HOUR } })
  @ApiOperation({ summary: 'Like a comment (repeating it changes nothing)' })
  @ZodResponse(200, likeResultSchema)
  like(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Param('commentId', { schema: id }) commentId: string,
  ) {
    return this.comments.like(user.id, { planId }, commentId, true);
  }

  @Delete(':planId/comments/:commentId/like')
  @Throttle({ default: { limit: 600, ttl: HOUR } })
  @ApiOperation({ summary: 'Take my like on a comment back' })
  @ZodResponse(200, likeResultSchema)
  unlike(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Param('commentId', { schema: id }) commentId: string,
  ) {
    return this.comments.like(user.id, { planId }, commentId, false);
  }

  @Delete(':planId/comments/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete my comment' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Param('commentId', { schema: id }) commentId: string,
  ): Promise<void> {
    await this.comments.remove(user.id, { planId }, commentId);
  }

  @Post(':planId/comments/:commentId/report')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report a comment to the moderators' })
  @ZodBody(reportSchema)
  @ZodResponse(201, reportResultSchema)
  async report(
    @CurrentUser() user: AuthUser,
    @Param('planId', { schema: id }) planId: string,
    @Param('commentId', { schema: id }) commentId: string,
    @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>,
  ) {
    await this.comments.report(user.id, { planId }, commentId, body.reason, body.details);
    return { ok: true as const };
  }
}
