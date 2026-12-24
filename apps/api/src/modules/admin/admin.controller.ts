import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Patch,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { BadgeKind } from '../../generated/prisma/enums.js';
import { meSchema } from '../profile/profile.schemas.js';
import { AdminCirclesService } from './admin-circles.service.js';
import { AdminMetricsService, metricsSchema } from './admin-metrics.service.js';
import { AdminModerationService } from './admin-moderation.service.js';
import { AdminQueuesService } from './admin-queues.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminWaitingService, waitingSchema } from './admin-waiting.service.js';
import {
  Acting,
  type Actor,
  AdminRoles,
  AdminRoute,
  CurrentAdmin,
  type CurrentAdminInfo,
} from './admin.decorators.js';
import {
  adminCircleListQuerySchema,
  adminCirclePageSchema,
  adminCircleResultSchema,
  adminReportListQuerySchema,
  adminReportPageSchema,
  adminRequestListQuerySchema,
  adminRequestPageSchema,
  adminUserActionResultSchema,
  adminUserListQuerySchema,
  adminUserPageSchema,
  approveManyResultSchema,
  approveManySchema,
  auditPageSchema,
  auditQuerySchema,
  circleDecisionSchema,
  decisionSchema,
  eraseUserSchema,
  optionalReasonSchema,
  reasonSchema,
  moderatorBadgeSchema,
  muteSchema,
  resolveReportSchema,
  takeDownSchema,
  tierSchema,
} from './admin.schemas.js';
import { AuditService } from './audit.service.js';

const uuid = z.uuid();

const userDetailSchema = meSchema.extend({
  statusReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastActiveAt: z.iso.datetime().nullable(),
  approvedAt: z.iso.datetime().nullable(),
  openReports: z.number().int(),
  activeSessions: z.number().int(),
  tier: z.number().int(),
  mutedUntil: z.iso.datetime().nullable(),
  warnings: z.number().int(),
  /** The member whose referral code let this person in without a review. */
  invitedBy: z.object({ id: z.uuid(), displayName: z.string() }).nullable(),
  /** Badges they keep. */
  badges: z.array(z.enum(BadgeKind)),
});

@AdminRoute('users')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post('approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve several waiting profiles; says which could not be' })
  @ZodBody(approveManySchema)
  @ZodResponse(200, approveManyResultSchema)
  approveMany(
    @Acting() actor: Actor,
    @Body({ schema: approveManySchema }) body: z.infer<typeof approveManySchema>,
  ) {
    return this.users.approveMany(actor, body.ids);
  }

  @AdminRoles('ADMIN', 'MODERATOR', 'SUPPORT')
  @Get()
  @ApiOperation({ summary: 'People, newest first. Filter by status; search by name or email.' })
  @ZodQuery(adminUserListQuerySchema)
  @ZodResponse(200, adminUserPageSchema)
  list(
    @Query({ schema: adminUserListQuerySchema }) query: z.infer<typeof adminUserListQuerySchema>,
  ) {
    return this.users.list(query);
  }

  @AdminRoles('ADMIN', 'MODERATOR', 'SUPPORT')
  @Get(':id')
  @ApiOperation({ summary: 'Everything an admin needs to review one person' })
  @ZodResponse(200, userDetailSchema)
  detail(@Param('id', { schema: uuid }) id: string) {
    return this.users.detail(id);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve the profile: the person gets in and their photos go live' })
  @ZodResponse(200, adminUserActionResultSchema)
  approve(@Acting() actor: Actor, @Param('id', { schema: uuid }) id: string) {
    return this.users.approve(actor, id);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/request-changes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send the profile back with a reason' })
  @ZodBody(reasonSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  requestChanges(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    return this.users.requestChanges(actor, id, body.reason);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend: signed out everywhere, blocked from signing in' })
  @ZodBody(reasonSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  suspend(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    return this.users.suspend(actor, id, body.reason);
  }

  @AdminRoles('ADMIN')
  @Post(':id/ban')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ban: signed out everywhere, permanently blocked' })
  @ZodBody(reasonSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  ban(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    return this.users.ban(actor, id, body.reason);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/warn')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Warn: the person is told why, nothing else changes' })
  @ZodBody(reasonSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  warn(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    return this.users.warn(actor, id, body.reason);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/mute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mute: no posting or messaging for a while' })
  @ZodBody(muteSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  mute(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: muteSchema }) body: z.infer<typeof muteSchema>,
  ) {
    return this.users.mute(actor, id, body.hours, body.reason);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/unmute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lift a mute early' })
  @ZodResponse(200, adminUserActionResultSchema)
  unmute(@Acting() actor: Actor, @Param('id', { schema: uuid }) id: string) {
    return this.users.unmute(actor, id);
  }

  @AdminRoles('ADMIN')
  @Post(':id/tier')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Change the member's tier" })
  @ZodBody(tierSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  tier(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: tierSchema }) body: z.infer<typeof tierSchema>,
  ) {
    return this.users.setTier(actor, id, body.tier);
  }

  @AdminRoles('ADMIN')
  @Post(':id/moderator-badge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Give or take back the "Moderator" badge on their profile' })
  @ZodBody(moderatorBadgeSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  moderatorBadge(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: moderatorBadgeSchema }) body: z.infer<typeof moderatorBadgeSchema>,
  ) {
    return this.users.setModerator(actor, id, body.on);
  }

  @AdminRoles('ADMIN')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lift a suspension or ban' })
  @ZodBody(optionalReasonSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  restore(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: optionalReasonSchema }) body: z.infer<typeof optionalReasonSchema>,
  ) {
    return this.users.restore(actor, id, body.reason);
  }

  @AdminRoles('SUPER_ADMIN')
  @Post(':id/erase')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete the account for somebody who asked for it by mail' })
  @ZodBody(eraseUserSchema)
  async erase(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: eraseUserSchema }) body: z.infer<typeof eraseUserSchema>,
  ): Promise<void> {
    await this.users.erase(actor, id, body);
  }
}

@AdminRoute('queues')
@Controller('admin')
export class AdminQueuesController {
  constructor(
    private readonly queues: AdminQueuesService,
    private readonly moderation: AdminModerationService,
    private readonly waiting: AdminWaitingService,
    private readonly metrics: AdminMetricsService,
  ) {}

  @AdminRoles('ADMIN')
  @Get('metrics')
  @ApiOperation({ summary: 'Members, activity and the last 30 days' })
  @ZodResponse(200, metricsSchema)
  overview() {
    return this.metrics.overview();
  }

  @AdminRoles('ADMIN', 'MODERATOR', 'FINANCE', 'SUPPORT')
  @Get('waiting')
  @ApiOperation({ summary: 'How much waits in each queue (null: not this role’s work)' })
  @ZodResponse(200, waitingSchema)
  counts(@CurrentAdmin() admin: CurrentAdminInfo) {
    return this.waiting.waiting(admin.role);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post('reports/:id/take-down')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove the reported post, comment or plan and close its reports' })
  @ZodBody(takeDownSchema)
  @ZodResponse(200, z.object({ id: z.uuid(), status: z.literal('ACTIONED') }))
  takeDown(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: takeDownSchema }) body: z.infer<typeof takeDownSchema>,
  ) {
    return this.moderation.takeDown(actor, id, body.resolution);
  }

  @AdminRoles('ADMIN', 'SUPPORT')
  @Get('change-requests')
  @ApiOperation({ summary: 'Name and gender change requests' })
  @ZodQuery(adminRequestListQuerySchema)
  @ZodResponse(200, adminRequestPageSchema)
  requests(
    @Query({ schema: adminRequestListQuerySchema })
    query: z.infer<typeof adminRequestListQuerySchema>,
  ) {
    return this.queues.listRequests(query);
  }

  @AdminRoles('ADMIN', 'SUPPORT')
  @Patch('change-requests/:id')
  @ApiOperation({ summary: 'Approve (applies the change) or reject a request' })
  @ZodBody(decisionSchema)
  @ZodResponse(200, z.object({ id: z.uuid(), status: z.enum(['APPROVED', 'REJECTED']) }))
  decide(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: decisionSchema }) body: z.infer<typeof decisionSchema>,
  ) {
    return this.queues.decideRequest(actor, id, body.decision, body.reason);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Get('reports')
  @ApiOperation({ summary: 'Reports from people' })
  @ZodQuery(adminReportListQuerySchema)
  @ZodResponse(200, adminReportPageSchema)
  reports(
    @Query({ schema: adminReportListQuerySchema })
    query: z.infer<typeof adminReportListQuerySchema>,
  ) {
    return this.queues.listReports(query);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Patch('reports/:id')
  @ApiOperation({ summary: 'Mark a report as being reviewed, actioned or dismissed' })
  @ZodBody(resolveReportSchema)
  @ZodResponse(
    200,
    z.object({ id: z.uuid(), status: z.enum(['REVIEWING', 'ACTIONED', 'DISMISSED']) }),
  )
  resolve(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: resolveReportSchema }) body: z.infer<typeof resolveReportSchema>,
  ) {
    return this.queues.resolveReport(actor, id, body.status, body.resolution);
  }
}

@AdminRoute('circles')
@Controller('admin/circles')
export class AdminCirclesController {
  constructor(private readonly circles: AdminCirclesService) {}

  @AdminRoles('ADMIN', 'MODERATOR')
  @Get()
  @ApiOperation({ summary: 'Circles waiting for review (or by status)' })
  @ZodQuery(adminCircleListQuerySchema)
  @ZodResponse(200, adminCirclePageSchema)
  list(
    @Query({ schema: adminCircleListQuerySchema })
    query: z.infer<typeof adminCircleListQuerySchema>,
  ) {
    return this.circles.list(query);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Patch(':id')
  @ApiOperation({ summary: 'Approve (it goes live) or reject a waiting circle' })
  @ZodBody(circleDecisionSchema)
  @ZodResponse(200, adminCircleResultSchema)
  decide(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: circleDecisionSchema }) body: z.infer<typeof circleDecisionSchema>,
  ) {
    return this.circles.decide(actor, id, body.decision, {
      reason: body.reason,
      requiresApproval: body.requiresApproval,
    });
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Take a live circle down' })
  @ZodBody(optionalReasonSchema)
  @ZodResponse(200, adminCircleResultSchema)
  archive(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: optionalReasonSchema }) body: z.infer<typeof optionalReasonSchema>,
  ) {
    return this.circles.archive(actor, id, body.reason);
  }
}

@AdminRoute('audit')
@Controller('admin/audit-logs')
export class AdminAuditController {
  constructor(private readonly audit: AuditService) {}

  @AdminRoles('ADMIN')
  @Get()
  @ApiOperation({ summary: 'Who did what, newest first' })
  @ZodQuery(auditQuerySchema)
  @ZodResponse(200, auditPageSchema)
  list(@Query({ schema: auditQuerySchema }) query: z.infer<typeof auditQuerySchema>) {
    return this.audit.list(query);
  }
}
