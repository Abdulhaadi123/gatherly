import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';
import { Public } from '../../common/auth/auth.types.js';
import { Client, type ClientInfo } from '../../common/http/client-info.decorator.js';
import { ZodBody, ZodResponse } from '../../common/zod/zod-http.js';
import { AdminAuthService } from './admin-auth.service.js';
import {
  AdminRoute,
  AllowTwoFactorSetup,
  CurrentAdmin,
  type CurrentAdminInfo,
} from './admin.decorators.js';
import {
  adminLoginSchema,
  adminProfileSchema,
  adminSessionSchema,
  totpConfirmSchema,
  totpSetupSchema,
} from './admin.schemas.js';

/** Admin sign-in. The only admin route without the admin guard, for obvious reasons. */
@Public()
@ApiTags('admin-auth')
@Controller('admin/auth')
export class AdminLoginController {
  constructor(private readonly auth: AdminAuthService) {}

  @Post('login')
  @Throttle({ default: { limit: 20, ttl: 900_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Admin sign-in (password, plus an authenticator code once two-factor is on)',
  })
  @ZodBody(adminLoginSchema)
  @ZodResponse(200, adminSessionSchema)
  login(
    @Body({ schema: adminLoginSchema }) body: z.infer<typeof adminLoginSchema>,
    @Client() client: ClientInfo,
  ) {
    return this.auth.login(body, client);
  }
}

@AdminRoute('auth')
@ApiBearerAuth()
@Controller('admin/auth')
export class AdminAccountController {
  constructor(private readonly auth: AdminAuthService) {}

  @AllowTwoFactorSetup()
  @Get('me')
  @ZodResponse(200, adminProfileSchema)
  me(@CurrentAdmin() admin: CurrentAdminInfo) {
    return admin;
  }

  @AllowTwoFactorSetup()
  @Post('2fa/setup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Start two-factor setup: returns the secret to scan' })
  @ZodResponse(200, totpSetupSchema)
  setup(@CurrentAdmin() admin: CurrentAdminInfo) {
    return this.auth.beginTwoFactorSetup(admin);
  }

  @AllowTwoFactorSetup()
  @Post('2fa/confirm')
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Finish two-factor setup with a code from the app; returns a full-access token',
  })
  @ZodBody(totpConfirmSchema)
  @ZodResponse(200, adminSessionSchema)
  confirm(
    @CurrentAdmin() admin: CurrentAdminInfo,
    @Body({ schema: totpConfirmSchema }) body: z.infer<typeof totpConfirmSchema>,
    @Client() client: ClientInfo,
  ) {
    return this.auth.confirmTwoFactor(admin, body.code, client);
  }
}
