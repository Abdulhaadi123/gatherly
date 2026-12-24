import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ALLOW_PENDING_KEY,
  type AuthUser,
  IS_PUBLIC_KEY,
  PUBLISHES_KEY,
} from '../../common/auth/auth.types.js';
import { TokenService } from './token.service.js';
import { UserStateService } from './user-state.service.js';

/**
 * Global guard: every route needs a valid access token unless marked `@Public()`.
 * Beyond the signature it checks that the session was not signed out and that the account is
 * allowed in, so a ban or logout takes effect on the very next request.
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly states: UserStateService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: AuthUser;
    }>();

    const owner = await this.tokens.ofRequest(request);
    if (!owner)
      throw new UnauthorizedException({ code: 'unauthorized', message: 'Please sign in.' });

    const { userId, sessionId } = owner;
    // Asked together: they travel to Redis in one parcel.
    const [revoked, state] = await Promise.all([
      this.tokens.isSessionRevoked(sessionId),
      this.states.get(userId),
    ]);
    if (revoked) {
      throw new UnauthorizedException({ code: 'session_revoked', message: 'You were signed out.' });
    }
    if (!state || state.status === 'DELETED' || state.status === 'DEACTIVATED') {
      throw new UnauthorizedException({
        code: 'account_unavailable',
        message: 'This account is not available.',
      });
    }
    if (state.status === 'BANNED') {
      throw new ForbiddenException({
        code: 'account_banned',
        message: 'This account has been removed.',
      });
    }
    if (state.status === 'SUSPENDED') {
      throw new ForbiddenException({
        code: 'account_suspended',
        message: 'This account is suspended.',
      });
    }
    if (
      state.status === 'PENDING_APPROVAL' &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_KEY, targets)
    ) {
      throw new ForbiddenException({
        code: 'profile_pending_approval',
        message: 'Your profile is waiting for approval.',
      });
    }

    if (
      state.mutedUntil &&
      Date.parse(state.mutedUntil) > Date.now() &&
      this.reflector.getAllAndOverride<boolean>(PUBLISHES_KEY, targets)
    ) {
      throw new ForbiddenException({
        code: 'account_muted',
        message: 'You cannot post or send messages for now.',
        details: { until: state.mutedUntil },
      });
    }

    request.user = { id: userId, sessionId, status: state.status };
    return true;
  }
}
