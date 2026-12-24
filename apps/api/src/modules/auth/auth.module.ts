import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessTokenGuard } from './access-token.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { EmailCodeService } from './email-code.service.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';
import { UserStateService } from './user-state.service.js';

/**
 * Sign-in, sessions and the global "must be signed in" rule.
 * Google sign-in is paused: nothing here depends on it, and adding it later only adds an identity provider.
 */
@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    TokenService,
    EmailCodeService,
    UserStateService,
    { provide: APP_GUARD, useClass: AccessTokenGuard },
  ],
  exports: [AuthService, TokenService, UserStateService, PasswordService],
})
export class AuthModule {}
