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
import { uploadTicketSchema } from '../profile/profile.schemas.js';
import { CirclesService } from './circles.service.js';
import {
  circleDetailSchema,
  circleListQuerySchema,
  circlePageSchema,
  coverUploadRequestSchema,
  createCircleSchema,
  decideRequestSchema,
  invitablePageSchema,
  inviteResultSchema,
  inviteSchema,
  joinRequestPageSchema,
  memberPageSchema,
  memberRoleSchema,
  membershipResultSchema,
  removedPageSchema,
  updateCircleSchema,
} from './circles.schemas.js';
import { CircleManagementService } from './management.service.js';
import { CircleInvitesService } from './invites.service.js';
import { CircleMembershipService } from './membership.service.js';

const id = z.uuid();
/** Member and request lists page by person, so their cursor is a user id (a UUID too). */
const peopleQuery = cursorQuerySchema;
const membersQuery = peopleQuery.extend({
  /** Part of a name. */
  q: z.string().trim().min(1).max(60).optional(),
});

/** Circles (communities): browse, create, join, People and invites. Needs an approved profile. */
@ApiBearerAuth()
@ApiTags('circles')
@Controller('circles')
export class CirclesController {
  constructor(
    private readonly circles: CirclesService,
    private readonly membership: CircleMembershipService,
    private readonly management: CircleManagementService,
    private readonly invites: CircleInvitesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Suggested circles: your city first, biggest first (search and filter)',
  })
  @ZodQuery(circleListQuerySchema)
  @ZodResponse(200, circlePageSchema)
  discover(
    @CurrentUser() user: AuthUser,
    @Query({ schema: circleListQuerySchema }) query: z.infer<typeof circleListQuerySchema>,
  ) {
    return this.circles.discover(user.id, query);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Circles I belong to, asked to join, or created' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, circlePageSchema)
  mine(
    @CurrentUser() user: AuthUser,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.circles.mine(user.id, query.cursor, query.limit);
  }

  @Post('cover-upload-url')
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Step 1 of creating a circle: a signed slot for its cover picture' })
  @ZodBody(coverUploadRequestSchema)
  @ZodResponse(201, uploadTicketSchema)
  coverTicket(
    @CurrentUser() user: AuthUser,
    @Body({ schema: coverUploadRequestSchema }) body: z.infer<typeof coverUploadRequestSchema>,
  ) {
    return this.circles.coverTicket(user.id, body.contentType, body.sizeBytes);
  }

  @Post()
  @Publishes()
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit a new circle for approval' })
  @ZodBody(createCircleSchema)
  @ZodResponse(201, circleDetailSchema)
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createCircleSchema }) body: z.infer<typeof createCircleSchema>,
  ) {
    return this.circles.create(user.id, body);
  }

  @Get(':circleId')
  @ApiOperation({ summary: 'One circle: description, skill, who runs it, how I relate to it' })
  @ZodResponse(200, circleDetailSchema)
  detail(@CurrentUser() user: AuthUser, @Param('circleId', { schema: id }) circleId: string) {
    return this.circles.detail(user.id, circleId);
  }

  // ── Membership ────────────────────────────────────────────────────────────────────

  @Patch(':circleId')
  @Publishes()
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Change what a circle says about itself, and who may just walk in' })
  @ZodBody(updateCircleSchema)
  @ZodResponse(200, circleDetailSchema)
  update(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Body({ schema: updateCircleSchema }) body: z.infer<typeof updateCircleSchema>,
  ) {
    return this.management.update(user.id, circleId, body);
  }

  @Post(':circleId/join')
  @Throttle({ default: { limit: 60, ttl: 3_600_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Join a circle, or ask to join when it asks for approval' })
  @ZodResponse(200, membershipResultSchema)
  join(@CurrentUser() user: AuthUser, @Param('circleId', { schema: id }) circleId: string) {
    return this.membership.join(user.id, circleId);
  }

  @Delete(':circleId/membership')
  @ApiOperation({ summary: 'Leave a circle, or take back a request' })
  @ZodResponse(200, membershipResultSchema)
  leave(@CurrentUser() user: AuthUser, @Param('circleId', { schema: id }) circleId: string) {
    return this.membership.leave(user.id, circleId);
  }

  @Get(':circleId/members')
  @ApiOperation({ summary: 'People in the circle, in the order they joined; or found by name' })
  @ZodQuery(membersQuery)
  @ZodResponse(200, memberPageSchema)
  members(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Query({ schema: membersQuery }) query: z.infer<typeof membersQuery>,
  ) {
    return this.membership.members(user.id, circleId, query);
  }

  @Put(':circleId/members/:userId/role')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Choose who helps run the circle (its owner only)' })
  @ZodBody(memberRoleSchema)
  async setRole(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Param('userId', { schema: id }) userId: string,
    @Body({ schema: memberRoleSchema }) body: z.infer<typeof memberRoleSchema>,
  ): Promise<void> {
    await this.management.setRole(user.id, circleId, userId, body.role);
  }

  @Delete(':circleId/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Put someone out; they cannot come back until they are let back' })
  async removeMember(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Param('userId', { schema: id }) userId: string,
  ): Promise<void> {
    await this.management.remove(user.id, circleId, userId);
  }

  @Get(':circleId/removed')
  @ApiOperation({ summary: 'People who were put out (circle admins only)' })
  @ZodQuery(peopleQuery)
  @ZodResponse(200, removedPageSchema)
  removed(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Query({ schema: peopleQuery }) { cursor, limit }: z.infer<typeof peopleQuery>,
  ) {
    return this.membership.removed(user.id, circleId, cursor, limit);
  }

  @Delete(':circleId/removed/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Let someone who was put out join again (circle admins only)' })
  async letBack(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Param('userId', { schema: id }) userId: string,
  ): Promise<void> {
    await this.management.letBack(user.id, circleId, userId);
  }

  @Get(':circleId/requests')
  @ApiOperation({ summary: 'People waiting to be let in (circle admins only)' })
  @ZodQuery(peopleQuery)
  @ZodResponse(200, joinRequestPageSchema)
  requests(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Query({ schema: peopleQuery }) query: z.infer<typeof peopleQuery>,
  ) {
    return this.membership.requests(user.id, circleId, query.cursor, query.limit);
  }

  @Post(':circleId/requests/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Let someone in, or turn them down (circle admins only)' })
  @ZodBody(decideRequestSchema)
  @ZodResponse(200, membershipResultSchema)
  decide(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Param('userId', { schema: id }) userId: string,
    @Body({ schema: decideRequestSchema }) body: z.infer<typeof decideRequestSchema>,
  ) {
    return this.membership.decide(user.id, circleId, userId, body.decision);
  }

  // ── Invites ───────────────────────────────────────────────────────────────────────

  @Get(':circleId/invitable')
  @ApiOperation({ summary: 'My connections, marked: can invite / already in / already invited' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, invitablePageSchema)
  invitable(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.invites.invitable(user.id, circleId, query);
  }

  @Post(':circleId/invites')
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Invite connections to the circle (each one once)' })
  @ZodBody(inviteSchema)
  @ZodResponse(200, inviteResultSchema)
  invite(
    @CurrentUser() user: AuthUser,
    @Param('circleId', { schema: id }) circleId: string,
    @Body({ schema: inviteSchema }) body: z.infer<typeof inviteSchema>,
  ) {
    return this.invites.invite(user.id, circleId, body.userIds);
  }
}
