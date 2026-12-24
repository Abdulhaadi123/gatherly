import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AdminRole } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AdminTokenService } from './admin-token.service.js';
import { ADMIN_ROLES_KEY, ALLOW_SETUP_KEY, type CurrentAdminInfo } from './admin.decorators.js';

/**
 * Guards every /admin route. The admin row is read on every request (admin traffic is tiny), so
 * deactivating an account or changing a role applies instantly, with no token to wait out.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AdminTokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined>; admin?: CurrentAdminInfo }>();
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (!token)
      throw new UnauthorizedException({ code: 'unauthorized', message: 'Please sign in.' });

    const { adminId, twoFactor } = await this.tokens.verify(token);
    const admin = await this.prisma.adminUser.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        isActive: true,
        totpSecretEncrypted: true,
      },
    });
    if (!admin?.isActive)
      throw new UnauthorizedException({ code: 'unauthorized', message: 'Please sign in.' });

    const targets = [context.getHandler(), context.getClass()];
    // The admin's own sign-in routes: for every role, and before two-factor is set up.
    const own = this.reflector.getAllAndOverride<boolean>(ALLOW_SETUP_KEY, targets);
    if (!twoFactor && !own) {
      throw new ForbiddenException({
        code: 'two_factor_required',
        message: 'Finish setting up two-factor first.',
      });
    }

    // A route that names no roles is closed: forgetting to name them must not open it to everybody.
    const roles =
      this.reflector.getAllAndOverride<AdminRole[] | undefined>(ADMIN_ROLES_KEY, targets) ?? [];
    if (!own && admin.role !== 'SUPER_ADMIN' && !roles.includes(admin.role)) {
      throw new ForbiddenException({
        code: 'insufficient_role',
        message: 'Your role cannot do this.',
      });
    }

    request.admin = {
      id: admin.id,
      email: admin.email,
      displayName: admin.displayName,
      role: admin.role,
      twoFactorEnabled: admin.totpSecretEncrypted !== null,
    };
    return true;
  }
}
