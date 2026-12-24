import {
  SetMetadata,
  UseGuards,
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.types.js';
import type { AdminRole } from '../../generated/prisma/enums.js';
import { AdminGuard } from './admin.guard.js';

export interface CurrentAdminInfo {
  id: string;
  email: string;
  displayName: string;
  role: AdminRole;
  twoFactorEnabled: boolean;
}

export const ADMIN_ROLES_KEY = 'admin:roles';
export const ALLOW_SETUP_KEY = 'admin:allow-setup';

/** Marks an admin controller: skips the app-user guard and applies the admin guard instead. */
export const AdminRoute = (tag: string) =>
  applyDecorators(Public(), UseGuards(AdminGuard), ApiBearerAuth(), ApiTags(`admin-${tag}`));

/** Which roles may call the route; none of them without this. SUPER_ADMIN may call everything. */
export const AdminRoles = (...roles: AdminRole[]) => SetMetadata(ADMIN_ROLES_KEY, roles);

/** The admin's own sign-in routes: every role, also before two-factor is set up. */
export const AllowTwoFactorSetup = () => SetMetadata(ALLOW_SETUP_KEY, true);

export const CurrentAdmin = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): CurrentAdminInfo => {
    return ctx.switchToHttp().getRequest<{ admin: CurrentAdminInfo }>().admin;
  },
);

/** Who does something, for the audit log. */
export interface Actor {
  adminId: string;
  ip?: string;
}
export const Acting = createParamDecorator((_data: unknown, ctx: ExecutionContext): Actor => {
  const request = ctx.switchToHttp().getRequest<{ admin: CurrentAdminInfo; ip?: string }>();
  return { adminId: request.admin.id, ip: request.ip };
});
