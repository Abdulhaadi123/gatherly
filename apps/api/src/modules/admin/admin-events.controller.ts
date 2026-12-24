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
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { adminEventListQuerySchema, adminEventPageSchema } from './admin-events.schemas.js';
import { AdminEventsService } from './admin-events.service.js';
import { adminOkSchema, featuredSchema } from './admin-payments.schemas.js';
import { Acting, type Actor, AdminRoles, AdminRoute } from './admin.decorators.js';
import { optionalReasonSchema } from './admin.schemas.js';

const uuid = z.uuid();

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
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: featuredSchema }) body: z.infer<typeof featuredSchema>,
  ) {
    return this.events.feature(actor, id, body.featured);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an event; paid tickets get refund requests' })
  @ZodBody(optionalReasonSchema)
  @ZodResponse(200, adminOkSchema)
  cancel(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: optionalReasonSchema }) body: z.infer<typeof optionalReasonSchema>,
  ) {
    return this.events.cancel(actor, id, body.reason);
  }
}
