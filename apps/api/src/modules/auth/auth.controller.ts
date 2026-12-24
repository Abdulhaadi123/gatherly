import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AllowPending, type AuthUser, CurrentUser, Public } from '../../common/auth/auth.types.js';
import { Client, type ClientInfo } from '../../common/http/client-info.decorator.js';
import { ZodBody, ZodResponse } from '../../common/zod/zod-http.js';
import {
  authSessionSchema,
  changePasswordSchema,
  emailVerifiedSchema,
  forgotPasswordSchema,
  loginMethodsSchema,
  loginSchema,
  okSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  tokenPairSchema,
  verifyEmailSchema,
} from './auth.schemas.js';
import type { z } from 'zod';
import { AuthService } from './auth.service.js';

const HOUR = 3_600_000;
const QUARTER_HOUR = 900_000;

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  // The limits of signed-out routes are per address, which many people can share (mobile networks, a
  // campus). Guessing at one account is stopped by its own lock and by the five tries per code.
  @Throttle({ default: { limit: 60, ttl: HOUR } })
  @Post('email/register')
  @ApiOperation({ summary: 'Create an account with email and password' })
  @ZodBody(registerSchema)
  @ZodResponse(201, authSessionSchema, 'Account created; profile waits for approval')
  register(
    @Body({ schema: registerSchema }) body: z.infer<typeof registerSchema>,
    @Client() client: ClientInfo,
  ) {
    return this.auth.register(body, client);
  }

  @Public()
  @Throttle({ default: { limit: 100, ttl: QUARTER_HOUR } })
  @HttpCode(HttpStatus.OK)
  @Post('email/login')
  @ApiOperation({ summary: 'Sign in with email and password' })
  @ZodBody(loginSchema)
  @ZodResponse(200, authSessionSchema)
  login(
    @Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>,
    @Client() client: ClientInfo,
  ) {
    return this.auth.login(body, client);
  }

  @Public()
  @Throttle({ default: { limit: 600, ttl: QUARTER_HOUR } })
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  @ApiOperation({
    summary: 'Swap a refresh token for a new token pair (the old one stops working)',
  })
  @ZodBody(refreshSchema)
  @ZodResponse(200, tokenPairSchema)
  refresh(
    @Body({ schema: refreshSchema }) body: z.infer<typeof refreshSchema>,
    @Client() client: ClientInfo,
  ) {
    return this.auth.refresh(body.refreshToken, client);
  }

  @AllowPending()
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  @ApiOperation({ summary: 'Sign out this device' })
  async logout(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.logout(user.sessionId);
  }

  @AllowPending()
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout-all')
  @ApiOperation({ summary: 'Sign out every device' })
  async logoutAll(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.logoutEverywhere(user.id);
  }

  @AllowPending()
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: QUARTER_HOUR } })
  @HttpCode(HttpStatus.OK)
  @Post('email/verify')
  @ApiOperation({ summary: 'Confirm the 6-digit code sent by email' })
  @ZodBody(verifyEmailSchema)
  @ZodResponse(200, emailVerifiedSchema)
  async verifyEmail(
    @CurrentUser() user: AuthUser,
    @Body({ schema: verifyEmailSchema }) body: z.infer<typeof verifyEmailSchema>,
  ) {
    await this.auth.verifyEmail(user.id, body.code);
    return { emailVerified: true as const };
  }

  @AllowPending()
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: HOUR } })
  @HttpCode(HttpStatus.OK)
  @Post('email/resend')
  @ApiOperation({ summary: 'Send a new verification code' })
  @ZodResponse(200, okSchema)
  async resendVerification(@CurrentUser() user: AuthUser) {
    await this.auth.resendVerification(user.id);
    return { ok: true as const };
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: HOUR } })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post('password/forgot')
  @ApiOperation({
    summary: 'Email a password reset code (always answers the same, to hide which emails exist)',
  })
  @ZodBody(forgotPasswordSchema)
  @ZodResponse(202, okSchema)
  async forgotPassword(
    @Body({ schema: forgotPasswordSchema }) body: z.infer<typeof forgotPasswordSchema>,
  ) {
    await this.auth.forgotPassword(body.email);
    return { ok: true as const };
  }

  @Public()
  @Throttle({ default: { limit: 50, ttl: QUARTER_HOUR } })
  @HttpCode(HttpStatus.OK)
  @Post('password/reset')
  @ApiOperation({ summary: 'Set a new password with the emailed code; signs out every device' })
  @ZodBody(resetPasswordSchema)
  @ZodResponse(200, okSchema)
  async resetPassword(
    @Body({ schema: resetPasswordSchema }) body: z.infer<typeof resetPasswordSchema>,
  ) {
    await this.auth.resetPassword(body.email, body.code, body.newPassword);
    return { ok: true as const };
  }

  @AllowPending()
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: QUARTER_HOUR } })
  @HttpCode(HttpStatus.OK)
  @Post('password/change')
  @ApiOperation({ summary: 'Change password; other devices are signed out' })
  @ZodBody(changePasswordSchema)
  @ZodResponse(200, okSchema)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body({ schema: changePasswordSchema }) body: z.infer<typeof changePasswordSchema>,
  ) {
    await this.auth.changePassword(user.id, user.sessionId, body.currentPassword, body.newPassword);
    return { ok: true as const };
  }

  @AllowPending()
  @ApiBearerAuth()
  @Get('methods')
  @ApiOperation({ summary: 'How this account can sign in ("Login methods")' })
  @ZodResponse(200, loginMethodsSchema)
  methods(@CurrentUser() user: AuthUser) {
    return this.auth.loginMethods(user.id);
  }
}
