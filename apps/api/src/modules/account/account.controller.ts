import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AllowPending, type AuthUser, CurrentUser } from '../../common/auth/auth.types.js';
import { ZodBody } from '../../common/zod/zod-http.js';
import { AccountService } from './account.service.js';

const deleteAccountSchema = z.object({
  /** Required for password accounts. */
  password: z.string().max(128).default(''),
});

@AllowPending()
@ApiBearerAuth()
@ApiTags('account')
@Controller('me')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Post('deactivate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Pause my account. Signing in again brings it back.' })
  async deactivate(@CurrentUser() user: AuthUser): Promise<void> {
    await this.account.deactivate(user.id);
  }

  @Post('delete-account')
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Permanently delete my account and personal data' })
  @ZodBody(deleteAccountSchema)
  async delete(
    @CurrentUser() user: AuthUser,
    @Body({ schema: deleteAccountSchema }) body: z.infer<typeof deleteAccountSchema>,
  ): Promise<void> {
    await this.account.deleteAccount(user.id, body.password);
  }
}
