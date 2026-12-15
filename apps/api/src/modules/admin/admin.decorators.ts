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

/** Which roles may call the route. SUPER_ADMIN may always call everything. */
export const AdminRoles = (...roles: AdminRole[]) => SetMetadata(ADMIN_ROLES_KEY, roles);

/** Usable before two-factor is set up (the setup endpoints themselves). */
export const AllowTwoFactorSetup = () => SetMetadata(ALLOW_SETUP_KEY, true);

export const CurrentAdmin = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): CurrentAdminInfo => {
    return ctx.switchToHttp().getRequest<{ admin: CurrentAdminInfo }>().admin;
  },
);
