import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import { Acting, type Actor, AdminRoles, AdminRoute } from './admin.decorators.js';
import {
  adminListingListQuerySchema,
  adminListingPageSchema,
  adminListingResultSchema,
  listingDecisionSchema,
} from './admin-thrift.schemas.js';
import { AdminThriftService } from './admin-thrift.service.js';

@AdminRoute('thrift')
@AdminRoles('ADMIN', 'MODERATOR')
@Controller('admin/listings')
export class AdminThriftController {
  constructor(private readonly thrift: AdminThriftService) {}

  @Get()
  @ApiOperation({ summary: 'Things for sale, by status; the waiting ones oldest first' })
  @ZodQuery(adminListingListQuerySchema)
  @ZodResponse(200, adminListingPageSchema)
  list(
    @Query({ schema: adminListingListQuerySchema })
    query: z.infer<typeof adminListingListQuerySchema>,
  ) {
    return this.thrift.list(query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Let it be sold, turn it down, or take it off' })
  @ZodBody(listingDecisionSchema)
  @ZodResponse(200, adminListingResultSchema)
  decide(
    @Acting() actor: Actor,
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: listingDecisionSchema }) body: z.infer<typeof listingDecisionSchema>,
  ) {
    return this.thrift.decide(actor, id, body);
  }
}
