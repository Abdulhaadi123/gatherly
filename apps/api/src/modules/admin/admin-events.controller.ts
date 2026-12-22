import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { Client, type ClientInfo } from '../../common/http/client-info.decorator.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { adminEventListQuerySchema, adminEventPageSchema } from './admin-events.schemas.js';
import { AdminEventsService } from './admin-events.service.js';
import { adminOkSchema, featuredSchema } from './admin-payments.schemas.js';
import { AdminRoles, AdminRoute, CurrentAdmin, type CurrentAdminInfo } from './admin.decorators.js';
import { optionalReasonSchema } from './admin.schemas.js';

const uuid = z.uuid();
const actor = (admin: CurrentAdminInfo, client: ClientInfo) => ({
  adminId: admin.id,
  ip: client.ip,
});

@AdminRoute('events')
@Controller('admin/events')
export class AdminEventsController {
  constructor(private readonly events: AdminEventsService) {}

  @AdminRoles('ADMIN', 'MODERATOR')
  @Get()
  @ApiOperation({ summary: 'Events, upcoming or past' })
  @ZodQuery(adminEventListQuerySchema)
  @ZodResponse(200, adminEventPageSchema)
  list(
    @Query({ schema: adminEventListQuerySchema })
    query: z.infer<typeof adminEventListQuerySchema>,
  ) {
    return this.events.list(query);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Patch(':id/featured')
  @ApiOperation({ summary: 'Feature an event, or stop featuring it' })
  @ZodBody(featuredSchema)
  @ZodResponse(200, adminOkSchema)
  feature(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: featuredSchema }) body: z.infer<typeof featuredSchema>,
  ) {
    return this.events.feature(actor(admin, client), id, body.featured);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an event; paid tickets get refund requests' })
  @ZodBody(optionalReasonSchema)
  @ZodResponse(200, adminOkSchema)
  cancel(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: optionalReasonSchema }) body: z.infer<typeof optionalReasonSchema>,
  ) {
    return this.events.cancel(actor(admin, client), id, body.reason);
  }
}
