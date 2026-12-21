import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { Client, type ClientInfo } from '../../common/http/client-info.decorator.js';
import { ZodBody, ZodQuery, ZodResponse } from '../../common/zod/zod-http.js';
import {
  adminOkSchema,
  adminPaymentListQuerySchema,
  adminPaymentPageSchema,
  adminPaymentResultSchema,
  adminPayoutDueSchema,
  adminPayoutResultSchema,
  adminPayoutSchema,
  adminRefundListQuerySchema,
  adminRefundPageSchema,
  featuredSchema,
  instructionsSchema,
} from './admin-payments.schemas.js';
import { AdminPaymentsService } from './admin-payments.service.js';
import { AdminRoles, AdminRoute, CurrentAdmin, type CurrentAdminInfo } from './admin.decorators.js';
import { optionalReasonSchema } from './admin.schemas.js';

const uuid = z.uuid();
const actor = (admin: CurrentAdminInfo, client: ClientInfo) => ({
  adminId: admin.id,
  ip: client.ip,
});

@AdminRoute('payments')
@Controller('admin')
export class AdminPaymentsController {
  constructor(private readonly finance: AdminPaymentsService) {}

  @AdminRoles('ADMIN', 'FINANCE')
  @Get('payments')
  @ApiOperation({ summary: 'Receipts waiting to be checked (or by status)' })
  @ZodQuery(adminPaymentListQuerySchema)
  @ZodResponse(200, adminPaymentPageSchema)
  payments(
    @Query({ schema: adminPaymentListQuerySchema })
    query: z.infer<typeof adminPaymentListQuerySchema>,
  ) {
    return this.finance.payments(query);
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Post('payments/:id/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'The money arrived: confirm the seat' })
  @ZodResponse(200, adminPaymentResultSchema)
  verify(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.finance.verify(actor(admin, client), id);
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Post('payments/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'The receipt does not check out' })
  @ZodBody(optionalReasonSchema)
  @ZodResponse(200, adminPaymentResultSchema)
  reject(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: optionalReasonSchema }) body: z.infer<typeof optionalReasonSchema>,
  ) {
    return this.finance.reject(actor(admin, client), id, body.reason);
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Get('refunds')
  @ApiOperation({ summary: 'Refund requests' })
  @ZodQuery(adminRefundListQuerySchema)
  @ZodResponse(200, adminRefundPageSchema)
  refunds(
    @Query({ schema: adminRefundListQuerySchema })
    query: z.infer<typeof adminRefundListQuerySchema>,
  ) {
    return this.finance.refunds(query);
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Post('refunds/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Agree to a refund' })
  @ZodResponse(200, adminPaymentResultSchema)
  approve(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.finance.decideRefund(actor(admin, client), id, 'approve');
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Post('refunds/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refuse a refund' })
  @ZodResponse(200, adminPaymentResultSchema)
  refuse(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.finance.decideRefund(actor(admin, client), id, 'reject');
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Post('refunds/:id/paid')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'The refund has been sent' })
  @ZodResponse(200, adminPaymentResultSchema)
  refunded(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
  ) {
    return this.finance.markRefunded(actor(admin, client), id);
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Get('payouts/due')
  @ApiOperation({ summary: 'Hosts who can be paid now' })
  @ZodResponse(200, adminPayoutDueSchema)
  due() {
    return this.finance.payoutsDue();
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Post('payouts')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Record that a host was paid' })
  @ZodBody(adminPayoutSchema)
  @ZodResponse(201, adminPayoutResultSchema)
  pay(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Body({ schema: adminPayoutSchema }) body: z.infer<typeof adminPayoutSchema>,
  ) {
    return this.finance.payOut(actor(admin, client), body.hostId, body.reference);
  }

  @AdminRoles('ADMIN', 'MODERATOR')
  @Patch('events/:id/featured')
  @ApiOperation({ summary: 'Feature an event, or stop featuring it' })
  @ZodBody(featuredSchema)
  @ZodResponse(200, adminOkSchema)
  feature(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: featuredSchema }) body: z.infer<typeof featuredSchema>,
  ) {
    return this.finance.feature(actor(admin, client), id, body.featured);
  }

  @AdminRoles('ADMIN')
  @Put('payment-instructions')
  @ApiOperation({ summary: 'Where buyers are told to send money' })
  @ZodBody(instructionsSchema)
  @ZodResponse(200, adminOkSchema)
  instructions(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Client() client: ClientInfo,
    @Body({ schema: instructionsSchema }) body: z.infer<typeof instructionsSchema>,
  ) {
    return this.finance.setInstructions(actor(admin, client), body.instructions);
  }
}
