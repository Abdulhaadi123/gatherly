import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { ZodBody, ZodResponse } from '../../common/zod/zod-http.js';
import { uploadTicketSchema } from '../profile/profile.schemas.js';
import {
  earningsSchema,
  paymentInstructionsSchema,
  paymentResultSchema,
  payoutAccountInputSchema,
  payoutAccountSchema,
  proofUploadSchema,
  refundableSchema,
  refundRequestSchema,
  refundResultSchema,
  submitPaymentSchema,
} from './payments.schemas.js';
import { PaymentsService } from './payments.service.js';

const id = z.uuid();
const HOUR = 3_600_000;

/** Ticket money: paying, refunds, and where hosts are paid. */
@ApiBearerAuth()
@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('payments/instructions')
  @ApiOperation({ summary: 'Where to send the money for a ticket' })
  @ZodResponse(200, paymentInstructionsSchema)
  instructions() {
    return this.payments.instructions();
  }

  @Post('payments/proof-upload-url')
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'A signed slot to upload the picture of a receipt' })
  @ZodBody(proofUploadSchema)
  @ZodResponse(201, uploadTicketSchema)
  proofTicket(
    @CurrentUser() user: AuthUser,
    @Body({ schema: proofUploadSchema }) body: z.infer<typeof proofUploadSchema>,
  ) {
    return this.payments.proofTicket(user.id, body.contentType, body.sizeBytes);
  }

  @Post('events/:eventId/payment')
  @Throttle({ default: { limit: 20, ttl: HOUR } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send the receipt for my ticket (repeating it changes nothing)' })
  @ZodBody(submitPaymentSchema)
  @ZodResponse(200, paymentResultSchema)
  submit(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: submitPaymentSchema }) body: z.infer<typeof submitPaymentSchema>,
  ) {
    return this.payments.submit(user.id, eventId, body);
  }

  @Get('payments/refundable')
  @ApiOperation({ summary: 'My ticket payments I can still ask a refund for' })
  @ZodResponse(200, refundableSchema)
  refundable(@CurrentUser() user: AuthUser) {
    return this.payments.refundable(user.id);
  }

  @Post('events/:eventId/refund')
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ask for my ticket money back' })
  @ZodBody(refundRequestSchema)
  @ZodResponse(200, refundResultSchema)
  refund(
    @CurrentUser() user: AuthUser,
    @Param('eventId', { schema: id }) eventId: string,
    @Body({ schema: refundRequestSchema }) body: z.infer<typeof refundRequestSchema>,
  ) {
    return this.payments.requestRefund(user.id, eventId, body.reason, body.accountDetails);
  }

  @Get('me/payout-account')
  @ApiOperation({ summary: 'Where my earnings are sent (only the last 4 digits come back)' })
  @ZodResponse(200, payoutAccountSchema)
  payoutAccount(@CurrentUser() user: AuthUser) {
    return this.payments.payoutAccount(user.id);
  }

  @Put('me/payout-account')
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  @ApiOperation({ summary: 'Set where my earnings are sent' })
  @ZodBody(payoutAccountInputSchema)
  @ZodResponse(200, payoutAccountSchema)
  setPayoutAccount(
    @CurrentUser() user: AuthUser,
    @Body({ schema: payoutAccountInputSchema }) body: z.infer<typeof payoutAccountInputSchema>,
  ) {
    return this.payments.setPayoutAccount(user.id, body);
  }

  @Get('me/earnings')
  @ApiOperation({ summary: 'What I am owed and what was sent' })
  @ZodResponse(200, earningsSchema)
  earnings(@CurrentUser() user: AuthUser) {
    return this.payments.earnings(user.id);
  }
}
