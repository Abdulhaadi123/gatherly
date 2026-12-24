import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import {
  adminBoostPageSchema,
  adminGrantResultSchema,
  adminGrantSchema,
  adminSubscriptionPageSchema,
  adminSubscriptionQuerySchema,
} from './admin-meet.schemas.js';
import { AdminMeetService } from './admin-meet.service.js';
import { Acting, type Actor, AdminRoles, AdminRoute } from './admin.decorators.js';

@AdminRoute('meet')
@Controller('admin')
export class AdminMeetController {
  constructor(private readonly meet: AdminMeetService) {}

  @AdminRoles('ADMIN', 'FINANCE')
  @Get('subscriptions')
  @ApiOperation({ summary: 'Meet Plus subscriptions, newest first' })
  @ZodQuery(adminSubscriptionQuerySchema)
  @ZodResponse(200, adminSubscriptionPageSchema)
  subscriptions(
    @Query({ schema: adminSubscriptionQuerySchema })
    query: z.infer<typeof adminSubscriptionQuerySchema>,
  ) {
    return this.meet.subscriptions(query);
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Get('boosts')
  @ApiOperation({ summary: 'Profile boosts and what they brought, newest first' })
  @ZodQuery(adminSubscriptionQuerySchema)
  @ZodResponse(200, adminBoostPageSchema)
  boosts(
    @Query({ schema: adminSubscriptionQuerySchema })
    query: z.infer<typeof adminSubscriptionQuerySchema>,
  ) {
    return this.meet.boosts(query);
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Post('subscriptions')
  @ApiOperation({ summary: 'Give someone a Meet plan or a boost' })
  @ZodBody(adminGrantSchema)
  @ZodResponse(201, adminGrantResultSchema)
  grant(
    @Body({ schema: adminGrantSchema }) body: z.infer<typeof adminGrantSchema>,
    @Acting() actor: Actor,
  ) {
    return this.meet.grant(actor, body);
  }
}
