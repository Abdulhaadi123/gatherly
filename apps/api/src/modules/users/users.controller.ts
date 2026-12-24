import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { myCommentPageSchema } from '../comments/comments.schemas.js';
import { CommentsService } from '../comments/comments.service.js';
import { myListQuerySchema, planPageSchema } from '../plans/plans.schemas.js';
import { PlansService } from '../plans/plans.service.js';
import { postPageSchema } from '../posts/posts.schemas.js';
import { PostsService } from '../posts/posts.service.js';
import { languageQuerySchema } from '../reference-data/reference-data.schemas.js';
import { PublicProfileService, publicProfileSchema } from './public-profile.service.js';

@ApiBearerAuth()
@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(
    private readonly profiles: PublicProfileService,
    private readonly posts: PostsService,
    private readonly comments: CommentsService,
    private readonly plans: PlansService,
  ) {}

  @Get(':id')
  @ApiOperation({ summary: "Someone's public profile (hidden if blocked either way)" })
  @ZodQuery(languageQuerySchema)
  @ZodResponse(200, publicProfileSchema)
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: z.uuid() }) id: string,
    @Query({ schema: languageQuerySchema }) query: z.infer<typeof languageQuerySchema>,
  ) {
    return this.profiles.get(user.id, id, query.lang);
  }

  @Get(':id/plans')
  @ApiOperation({ summary: 'Plans someone made that I may see, newest first' })
  @ZodQuery(myListQuerySchema)
  @ZodResponse(200, planPageSchema)
  async plansOf(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: z.uuid() }) id: string,
    @Query({ schema: myListQuerySchema }) query: z.infer<typeof myListQuerySchema>,
  ) {
    await this.profiles.assertVisible(user.id, id);
    return this.plans.by(user.id, id, query);
  }

  @Get(':id/posts')
  @ApiOperation({ summary: 'Posts someone wrote under their own name that I may read' })
  @ZodQuery(myListQuerySchema)
  @ZodResponse(200, postPageSchema)
  async postsOf(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: z.uuid() }) id: string,
    @Query({ schema: myListQuerySchema }) query: z.infer<typeof myListQuerySchema>,
  ) {
    await this.profiles.assertVisible(user.id, id);
    return this.posts.by(user.id, id, query);
  }

  @Get(':id/comments')
  @ApiOperation({ summary: 'Comments someone wrote under their own name that I may read' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, myCommentPageSchema)
  async commentsOf(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: z.uuid() }) id: string,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    await this.profiles.assertVisible(user.id, id);
    return this.comments.by(user.id, id, query);
  }
}
