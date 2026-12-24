import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { adminOkSchema } from './admin-payments.schemas.js';
import {
  adminPostListQuerySchema,
  adminPostPageSchema,
  pinnedSchema,
} from './admin-posts.schemas.js';
import { AdminPostsService } from './admin-posts.service.js';
import { Acting, type Actor, AdminRoles, AdminRoute } from './admin.decorators.js';

@AdminRoute('posts')
@Controller('admin/posts')
export class AdminPostsController {
  constructor(private readonly posts: AdminPostsService) {}

  @AdminRoles('ADMIN', 'MODERATOR')
  @Get()
  @ApiOperation({ summary: 'Global posts, newest first, and the pinned one' })
  @ZodQuery(adminPostListQuerySchema)
  @ZodResponse(200, adminPostPageSchema)
  list(
    @Query({ schema: adminPostListQuerySchema })
    query: z.infer<typeof adminPostListQuerySchema>,
  ) {
    return this.posts.list(query);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Patch(':id/pinned')
  @ApiOperation({ summary: 'Keep a global post on top for everybody, or stop' })
  @ZodBody(pinnedSchema)
  @ZodResponse(200, adminOkSchema)
  pin(
    @Acting() actor: Actor,
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: pinnedSchema }) body: z.infer<typeof pinnedSchema>,
  ) {
    return this.posts.pin(actor, id, body.pinned);
  }
}
