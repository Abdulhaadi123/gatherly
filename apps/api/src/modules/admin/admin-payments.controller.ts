import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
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
  instructionsSchema,
} from './admin-payments.schemas.js';
import { AdminPaymentsService } from './admin-payments.service.js';
import { Acting, type Actor, AdminRoles, AdminRoute } from './admin.decorators.js';
import { optionalReasonSchema } from './admin.schemas.js';

const uuid = z.uuid();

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
  verify(@Acting() actor: Actor, @Param('id', { schema: uuid }) id: string) {
    return this.finance.verify(actor, id);
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Post('payments/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'The receipt does not check out' })
  @ZodBody(optionalReasonSchema)
  @ZodResponse(200, adminPaymentResultSchema)
  reject(
    @Acting() actor: Actor,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: optionalReasonSchema }) body: z.infer<typeof optionalReasonSchema>,
  ) {
    return this.finance.reject(actor, id, body.reason);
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
  approve(@Acting() actor: Actor, @Param('id', { schema: uuid }) id: string) {
    return this.finance.decideRefund(actor, id, 'approve');
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Post('refunds/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refuse a refund' })
  @ZodResponse(200, adminPaymentResultSchema)
  refuse(@Acting() actor: Actor, @Param('id', { schema: uuid }) id: string) {
    return this.finance.decideRefund(actor, id, 'reject');
  }

  @AdminRoles('ADMIN', 'FINANCE')
  @Post('refunds/:id/paid')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'The refund has been sent' })
  @ZodResponse(200, adminPaymentResultSchema)
  refunded(@Acting() actor: Actor, @Param('id', { schema: uuid }) id: string) {
    return this.finance.markRefunded(actor, id);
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
    @Acting() actor: Actor,
    @Body({ schema: adminPayoutSchema }) body: z.infer<typeof adminPayoutSchema>,
  ) {
    return this.finance.payOut(actor, body.hostId, body.reference);
  }

  @AdminRoles('ADMIN')
  @Put('payment-instructions')
  @ApiOperation({ summary: 'Where buyers are told to send money' })
  @ZodBody(instructionsSchema)
  @ZodResponse(200, adminOkSchema)
  instructions(
    @Acting() actor: Actor,
    @Body({ schema: instructionsSchema }) body: z.infer<typeof instructionsSchema>,
  ) {
    return this.finance.setInstructions(actor, body.instructions);
  }
}
