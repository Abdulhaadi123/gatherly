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
import { type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { cursorQuerySchema } from '../../common/pagination/pagination.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { BlocksService } from './blocks.service.js';
import { ConnectionsService } from './connections.service.js';
import { FriendActivityService, friendActivitySchema } from './friend-activity.service.js';
import { FriendCodesService } from './friend-codes.service.js';
import {
  blockedPageSchema,
  connectionPageSchema,
  createConnectionSchema,
  friendCodeSchema,
  lookupCodeSchema,
  lookupResultSchema,
  reportResultSchema,
  reportSchema,
  respondSchema,
} from './friends.schemas.js';
import { ReportsService } from './reports.service.js';

const uuid = z.uuid();
const connectionResult = z.object({
  id: z.uuid(),
  status: z.enum(['PENDING', 'ACCEPTED', 'DECLINED']),
});

/** Friends, requests, blocking and reporting. Everything here needs an approved profile. */
@ApiBearerAuth()
@ApiTags('friends')
@Controller()
export class FriendsController {
  constructor(
    private readonly codes: FriendCodesService,
    private readonly connections: ConnectionsService,
    private readonly blocks: BlocksService,
    private readonly reports: ReportsService,
    private readonly activity: FriendActivityService,
  ) {}

  @Get('friends/activity')
  @ApiOperation({ summary: 'Circles and events my friends joined this week' })
  @ZodResponse(200, friendActivitySchema)
  async friendActivity(@CurrentUser() user: AuthUser) {
    return { items: await this.activity.latest(user.id) };
  }

  // ── Friend code ────────────────────────────────────────────────────────────────

  @Post('me/friend-code')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'My 8-character friend code (valid 3 days)' })
  @ZodResponse(200, friendCodeSchema)
  myCode(@CurrentUser() user: AuthUser) {
    return this.codes.currentCode(user.id);
  }

  @Post('me/friend-code/renew')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Copying or sharing my code: it is valid for 3 days from now' })
  @ZodResponse(200, friendCodeSchema)
  renewCode(@CurrentUser() user: AuthUser) {
    return this.codes.renew(user.id);
  }

  @Post('friends/lookup')
  // 32^8 possible codes, but guessing is still capped: 20 tries an hour.
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Find a person by their friend code' })
  @ZodBody(lookupCodeSchema)
  @ZodResponse(200, lookupResultSchema)
  lookup(
    @CurrentUser() user: AuthUser,
    @Body({ schema: lookupCodeSchema }) body: z.infer<typeof lookupCodeSchema>,
  ) {
    return this.codes.lookup(user.id, body.code);
  }

  // ── Connections ────────────────────────────────────────────────────────────────

  @Post('connections')
  @Throttle({ default: { limit: 60, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Send a connection request (or accept, if they already asked me)' })
  @ZodBody(createConnectionSchema)
  @ZodResponse(201, connectionResult)
  request(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createConnectionSchema }) body: z.infer<typeof createConnectionSchema>,
  ) {
    return this.connections.request(user.id, body.userId);
  }

  @Get('connections')
  @ApiOperation({ summary: 'My connections' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, connectionPageSchema)
  friends(
    @CurrentUser() user: AuthUser,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.connections.listFriends(user.id, query);
  }

  @Get('connections/requests')
  @ApiOperation({ summary: 'Requests waiting for my answer' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, connectionPageSchema)
  incoming(
    @CurrentUser() user: AuthUser,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.connections.listIncoming(user.id, query);
  }

  @Get('connections/sent')
  @ApiOperation({ summary: 'Requests I sent that are still waiting' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, connectionPageSchema)
  sent(
    @CurrentUser() user: AuthUser,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.connections.listSent(user.id, query);
  }

  @Post('connections/:id/respond')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept or decline a request I received' })
  @ZodBody(respondSchema)
  @ZodResponse(200, connectionResult)
  respond(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: respondSchema }) body: z.infer<typeof respondSchema>,
  ) {
    return this.connections.respond(user.id, id, body.action);
  }

  @Delete('connections/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a connection or cancel a request' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuid }) id: string,
  ): Promise<void> {
    await this.connections.remove(user.id, id);
  }

  // ── Block and report ───────────────────────────────────────────────────────────

  @Put('users/:id/block')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Block a person (also ends any connection)' })
  async block(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuid }) id: string,
  ): Promise<void> {
    await this.blocks.block(user.id, id);
  }

  @Delete('users/:id/block')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unblock a person' })
  async unblock(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuid }) id: string,
  ): Promise<void> {
    await this.blocks.unblock(user.id, id);
  }

  @Get('me/blocked')
  @ApiOperation({ summary: 'People I blocked' })
  @ZodQuery(cursorQuerySchema)
  @ZodResponse(200, blockedPageSchema)
  blocked(
    @CurrentUser() user: AuthUser,
    @Query({ schema: cursorQuerySchema }) query: z.infer<typeof cursorQuerySchema>,
  ) {
    return this.blocks.list(user.id, query);
  }

  @Post('users/:id/report')
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report a person to the moderators' })
  @ZodBody(reportSchema)
  @ZodResponse(201, reportResultSchema)
  async report(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>,
  ) {
    await this.reports.reportUser(user.id, id, body.reason, body.details);
    return { ok: true as const };
  }
}
