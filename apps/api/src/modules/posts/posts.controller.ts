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
import { type AuthUser, CurrentUser, Publishes } from '../../common/auth/auth.types.js';
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { reportResultSchema, reportSchema } from '../friends/friends.schemas.js';
import { ReportsService } from '../friends/reports.service.js';
import { uploadTicketSchema } from '../profile/profile.schemas.js';
import { PostsService } from './posts.service.js';
import {
  createPostSchema,
  feedQuerySchema,
  imageUploadRequestSchema,
  videoUploadRequestSchema,
  likeResultSchema,
  likerPageSchema,
  minePostsQuerySchema,
  myListQuerySchema,
  pollSchema,
  postHistorySchema,
  postPageSchema,
  postSchema,
  updatePostSchema,
  voteSchema,
} from './posts.schemas.js';
import { ReactionsService } from './reactions.service.js';

const id = z.uuid();
const HOUR = 3_600_000;

/** Posts in the activity feed and in circles, with likes and polls. Needs an approved profile. */
@ApiBearerAuth()
@ApiTags('posts')
@Controller('posts')
export class PostsController {
  constructor(
    private readonly posts: PostsService,
    private readonly reactions: ReactionsService,
    private readonly reports: ReportsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The activity feed of my city, or the posts of one circle' })
  @ZodQuery(feedQuerySchema)
  @ZodResponse(200, postPageSchema)
  feed(
    @CurrentUser() user: AuthUser,
    @Query({ schema: feedQuerySchema }) query: z.infer<typeof feedQuerySchema>,
  ) {
    return this.posts.feed(user.id, query);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Posts I wrote, including anonymous ones' })
  @ZodQuery(minePostsQuerySchema)
  @ZodResponse(200, postPageSchema)
  mine(
    @CurrentUser() user: AuthUser,
    @Query({ schema: minePostsQuerySchema }) query: z.infer<typeof minePostsQuerySchema>,
  ) {
    return this.posts.mine(user.id, query);
  }

  @Get('liked')
  @ApiOperation({ summary: 'Posts I liked' })
  @ZodQuery(myListQuerySchema)
  @ZodResponse(200, postPageSchema)
  liked(
    @CurrentUser() user: AuthUser,
    @Query({ schema: myListQuerySchema }) query: z.infer<typeof myListQuerySchema>,
  ) {
    return this.posts.liked(user.id, query);
  }

  @Post('image-upload-url')
  @Throttle({ default: { limit: 60, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'A signed slot to upload a picture for a post or a comment' })
  @ZodBody(imageUploadRequestSchema)
  @ZodResponse(201, uploadTicketSchema)
  imageTicket(
    @CurrentUser() user: AuthUser,
    @Body({ schema: imageUploadRequestSchema }) body: z.infer<typeof imageUploadRequestSchema>,
  ) {
    return this.posts.imageTicket(user.id, body.purpose, body.contentType, body.sizeBytes);
  }

  @Post('video-upload-url')
  @Throttle({ default: { limit: 20, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'A signed slot to upload the video of a post' })
  @ZodBody(videoUploadRequestSchema)
  @ZodResponse(201, uploadTicketSchema)
  videoTicket(
    @CurrentUser() user: AuthUser,
    @Body({ schema: videoUploadRequestSchema }) body: z.infer<typeof videoUploadRequestSchema>,
  ) {
    return this.posts.videoTicket(user.id, body.contentType, body.sizeBytes);
  }

  @Post()
  @Publishes()
  @Throttle({ default: { limit: 20, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Write a post' })
  @ZodBody(createPostSchema)
  @ZodResponse(201, postSchema)
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createPostSchema }) body: z.infer<typeof createPostSchema>,
  ) {
    return this.posts.create(user.id, body);
  }

  @Get(':postId')
  @ApiOperation({ summary: 'One post' })
  @ZodResponse(200, postSchema)
  get(@CurrentUser() user: AuthUser, @Param('postId', { schema: id }) postId: string) {
    return this.posts.get(user.id, postId);
  }

  @Patch(':postId')
  @Publishes()
  @Throttle({ default: { limit: 60, ttl: HOUR } })
  @ApiOperation({ summary: 'Change the words of my post' })
  @ZodBody(updatePostSchema)
  @ZodResponse(200, postSchema)
  update(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
    @Body({ schema: updatePostSchema }) { body }: z.infer<typeof updatePostSchema>,
  ) {
    return this.posts.update(user.id, postId, body);
  }

  @Get(':postId/history')
  @ApiOperation({ summary: 'What an edited post said before, for whoever may read it' })
  @ZodResponse(200, postHistorySchema)
  history(@CurrentUser() user: AuthUser, @Param('postId', { schema: id }) postId: string) {
    return this.posts.history(user.id, postId);
  }

  @Delete(':postId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete my post, or one in a circle I run',
    description:
      'A post of mine that people answered stays for them, anonymous and without pictures.',
  })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
  ): Promise<void> {
    await this.posts.remove(user.id, postId);
  }

  @Post(':postId/report')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report a post to the moderators' })
  @ZodBody(reportSchema)
  @ZodResponse(201, reportResultSchema)
  async report(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
    @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>,
  ) {
    await this.posts.assertReportable(user.id, postId);
    await this.reports.file(user.id, 'POST', postId, body.reason, body.details);
    return { ok: true as const };
  }

  // ── Likes and polls ───────────────────────────────────────────────────────────────

  @Put(':postId/like')
  @Throttle({ default: { limit: 600, ttl: HOUR } })
  @ApiOperation({ summary: 'Like a post (repeating it changes nothing)' })
  @ZodResponse(200, likeResultSchema)
  like(@CurrentUser() user: AuthUser, @Param('postId', { schema: id }) postId: string) {
    return this.reactions.like(user.id, postId);
  }

  @Delete(':postId/like')
  @Throttle({ default: { limit: 600, ttl: HOUR } })
  @ApiOperation({ summary: 'Take my like back' })
  @ZodResponse(200, likeResultSchema)
  unlike(@CurrentUser() user: AuthUser, @Param('postId', { schema: id }) postId: string) {
    return this.reactions.unlike(user.id, postId);
  }

  @Get(':postId/likes')
  @ApiOperation({ summary: 'Who liked the post' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, likerPageSchema)
  likers(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.reactions.likers(user.id, postId, query);
  }

  @Put(':postId/poll-vote')
  @Throttle({ default: { limit: 300, ttl: HOUR } })
  @ApiOperation({ summary: 'Set my vote in the poll of a post' })
  @ZodBody(voteSchema)
  @ZodResponse(200, pollSchema)
  vote(
    @CurrentUser() user: AuthUser,
    @Param('postId', { schema: id }) postId: string,
    @Body({ schema: voteSchema }) body: z.infer<typeof voteSchema>,
  ) {
    return this.reactions.vote(user.id, postId, body.optionIds);
  }
}
