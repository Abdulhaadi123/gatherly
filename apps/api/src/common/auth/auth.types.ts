import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { UserStatus } from '../../generated/prisma/enums.js';

/** The signed-in app user, attached to the request by the access-token guard. */
export interface AuthUser {
  id: string;
  /** Session the access token belongs to (revoked on logout). */
  sessionId: string;
  status: UserStatus;
}

export const IS_PUBLIC_KEY = 'auth:public';
export const ALLOW_PENDING_KEY = 'auth:allow-pending';

/** No sign-in needed. Everything else requires a valid access token. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Also reachable by someone whose profile is still waiting for approval
 * (onboarding: finishing the profile, verifying email, logging out).
 */
export const AllowPending = () => SetMetadata(ALLOW_PENDING_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthUser }>();
    return request.user;
  },
);
