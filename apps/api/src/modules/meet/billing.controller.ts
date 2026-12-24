import { timingSafeEqual } from 'node:crypto';
import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { z } from 'zod';
import { Public } from '../../common/auth/auth.types.js';
import { ZodBody } from '../../common/zod/zod-http.js';
import type { Env } from '../../config/env.schema.js';
import { storeEventSchema } from './billing.schemas.js';
import { BillingService } from './billing.service.js';

/** Called by RevenueCat, not by the app. Its shared secret is the only key. */
@Public()
@SkipThrottle()
@ApiTags('billing')
@Controller('billing')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post('webhook/revenuecat')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Store events: subscriptions and boosts sold' })
  @ZodBody(storeEventSchema)
  async revenuecat(
    @Headers('authorization') authorization: string | undefined,
    @Body({ schema: storeEventSchema }) body: z.infer<typeof storeEventSchema>,
  ): Promise<void> {
    const secret = this.config.get('REVENUECAT_WEBHOOK_SECRET', { infer: true });
    if (!secret) throw new NotFoundException();
    const given = Buffer.from(authorization ?? '');
    const wanted = Buffer.from(`Bearer ${secret}`);
    if (given.length !== wanted.length || !timingSafeEqual(given, wanted))
      throw new UnauthorizedException({ code: 'bad_signature', message: 'Not allowed.' });
    await this.billing.apply(body.event);
  }
}
