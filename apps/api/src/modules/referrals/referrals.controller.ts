import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { ZodResponse } from '../../common/zod/zod-http.js';
import { ReferralsService } from './referrals.service.js';

const myReferralSchema = z.object({
  /** Null while I am too new to invite anybody. */
  code: z.string().nullable(),
  /** Somebody came in with it; it works once. */
  used: z.boolean(),
  /** When I may invite, while that is still to come. */
  availableAt: z.iso.datetime().nullable(),
});

@ApiBearerAuth()
@ApiTags('referrals')
@Controller('me/referral')
export class ReferralsController {
  constructor(private readonly referrals: ReferralsService) {}

  @Get()
  @ApiOperation({ summary: 'My code to let one friend in without waiting for approval' })
  @ZodResponse(200, myReferralSchema)
  mine(@CurrentUser() user: AuthUser) {
    return this.referrals.mine(user.id);
  }
}
