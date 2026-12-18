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
import { Client, type ClientInfo } from '../../common/http/client-info.decorator.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { meSchema } from '../profile/profile.schemas.js';
import { AdminCirclesService } from './admin-circles.service.js';
import { AdminModerationService } from './admin-moderation.service.js';
import { AdminQueuesService } from './admin-queues.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminRoles, AdminRoute, CurrentAdmin, type CurrentAdminInfo } from './admin.decorators.js';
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
  auditPageSchema,
  auditQuerySchema,
  circleDecisionSchema,
  decisionSchema,
  optionalReasonSchema,
  reasonSchema,
  resolveReportSchema,
  takeDownSchema,
} from './admin.schemas.js';
import { AuditService } from './audit.service.js';

const uuid = z.uuid();
const actor = (admin: CurrentAdminInfo, client: ClientInfo) => ({
  adminId: admin.id,
  ip: client.ip,
});

const userDetailSchema = meSchema.extend({
  statusReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastActiveAt: z.iso.datetime().nullable(),
  approvedAt: z.iso.datetime().nullable(),
  openReports: z.number().int(),
  activeSessions: z.number().int(),
});

@AdminRoute('users')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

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
  approve(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.users.approve(actor(admin, client), id);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/request-changes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send the profile back with a reason' })
  @ZodBody(reasonSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  requestChanges(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    return this.users.requestChanges(actor(admin, client), id, body.reason);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend: signed out everywhere, blocked from signing in' })
  @ZodBody(reasonSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  suspend(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    return this.users.suspend(actor(admin, client), id, body.reason);
  }

  @AdminRoles('ADMIN')
  @Post(':id/ban')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ban: signed out everywhere, permanently blocked' })
  @ZodBody(reasonSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  ban(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    return this.users.ban(actor(admin, client), id, body.reason);
  }

  @AdminRoles('ADMIN')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lift a suspension or ban' })
  @ZodBody(optionalReasonSchema)
  @ZodResponse(200, adminUserActionResultSchema)
  restore(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: optionalReasonSchema }) body: z.infer<typeof optionalReasonSchema>,
  ) {
    return this.users.restore(actor(admin, client), id, body.reason);
  }
}

@AdminRoute('queues')
@Controller('admin')
export class AdminQueuesController {
  constructor(
    private readonly queues: AdminQueuesService,
    private readonly moderation: AdminModerationService,
  ) {}

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post('reports/:id/take-down')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove the reported post, comment or plan and close its reports' })
  @ZodBody(takeDownSchema)
  @ZodResponse(200, z.object({ id: z.uuid(), status: z.literal('ACTIONED') }))
  takeDown(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: takeDownSchema }) body: z.infer<typeof takeDownSchema>,
  ) {
    return this.moderation.takeDown(actor(admin, client), id, body.resolution);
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
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: decisionSchema }) body: z.infer<typeof decisionSchema>,
  ) {
    return this.queues.decideRequest(actor(admin, client), id, body.decision, body.reason);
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
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: resolveReportSchema }) body: z.infer<typeof resolveReportSchema>,
  ) {
    return this.queues.resolveReport(actor(admin, client), id, body.status, body.resolution);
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
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: circleDecisionSchema }) body: z.infer<typeof circleDecisionSchema>,
  ) {
    return this.circles.decide(actor(admin, client), id, body.decision, {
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
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: optionalReasonSchema }) body: z.infer<typeof optionalReasonSchema>,
  ) {
    return this.circles.archive(actor(admin, client), id, body.reason);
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
