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
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { reportResultSchema, reportSchema } from '../friends/friends.schemas.js';
import { likeResultSchema } from '../posts/posts.schemas.js';
import { CommentsService } from './comments.service.js';
import {
  commentListQuerySchema,
  commentPageSchema,
  commentSchema,
  createCommentSchema,
  myCommentPageSchema,
} from './comments.schemas.js';

const id = z.uuid();
const HOUR = 3_600_000;

/** The conversation under a post. Needs an approved profile. */
@ApiBearerAuth()
@ApiTags('posts')
@Controller('posts')
export class PostCommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get('comments/mine')
  @ApiOperation({ summary: 'Comments and replies I wrote' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, myCommentPageSchema)
  myComments(
    @CurrentUser() user: AuthUser,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.comments.mine(user.id, query);
  }

  @Get(':postId/comments')
  @ApiOperation({ summary: 'Comments on a post, oldest first' })
  @ZodQuery(commentListQuerySchema)
  @ZodResponse(200, commentPageSchema)
  listComments(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
    @Query({ schema: commentListQuerySchema }) query: z.infer<typeof commentListQuerySchema>,
  ) {
    return this.comments.list(user.id, { postId }, query);
  }

  @Post(':postId/comments')
  @Publishes()
  @Throttle({ default: { limit: 120, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Comment on a post' })
  @ZodBody(createCommentSchema)
  @ZodResponse(201, commentSchema)
  addComment(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
    @Body({ schema: createCommentSchema }) body: z.infer<typeof createCommentSchema>,
  ) {
    return this.comments.add(user.id, { postId }, body);
  }

  @Put(':postId/comments/:commentId/like')
  @Throttle({ default: { limit: 600, ttl: HOUR } })
  @ApiOperation({ summary: 'Like a comment (repeating it changes nothing)' })
  @ZodResponse(200, likeResultSchema)
  likeComment(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
    @Param('commentId', { schema: id }) commentId: string,
  ) {
    return this.comments.like(user.id, { postId }, commentId, true);
  }

  @Delete(':postId/comments/:commentId/like')
  @Throttle({ default: { limit: 600, ttl: HOUR } })
  @ApiOperation({ summary: 'Take my like on a comment back' })
  @ZodResponse(200, likeResultSchema)
  unlikeComment(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
    @Param('commentId', { schema: id }) commentId: string,
  ) {
    return this.comments.like(user.id, { postId }, commentId, false);
  }

  @Delete(':postId/comments/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete my comment' })
  async removeComment(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
    @Param('commentId', { schema: id }) commentId: string,
  ): Promise<void> {
    await this.comments.remove(user.id, { postId }, commentId);
  }

  @Post(':postId/comments/:commentId/report')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report a comment to the moderators' })
  @ZodBody(reportSchema)
  @ZodResponse(201, reportResultSchema)
  async reportComment(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
    @Param('commentId', { schema: id }) commentId: string,
    @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>,
  ) {
    await this.comments.report(user.id, { postId }, commentId, body.reason, body.details);
    return { ok: true as const };
  }
}
