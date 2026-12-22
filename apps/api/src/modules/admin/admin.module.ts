import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ProfileModule } from '../profile/profile.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { AdminAuthService } from './admin-auth.service.js';
import { AdminAccountController, AdminLoginController } from './admin-auth.controller.js';
import { AdminCirclesService } from './admin-circles.service.js';
import { AdminEventsController } from './admin-events.controller.js';
import { AdminEventsService } from './admin-events.service.js';
import { AdminModerationService } from './admin-moderation.service.js';
import { AdminPaymentsController } from './admin-payments.controller.js';
import { AdminPaymentsService } from './admin-payments.service.js';
import { AdminQueuesService } from './admin-queues.service.js';
import { AdminTokenService } from './admin-token.service.js';
import { AdminUsersService } from './admin-users.service.js';
import {
  AdminAuditController,
  AdminCirclesController,
  AdminQueuesController,
  AdminUsersController,
} from './admin.controller.js';
import { AdminGuard } from './admin.guard.js';
import { AuditService } from './audit.service.js';

/** The back office: separate sign-in, two-factor, roles, review queues and an audit trail. */
@Module({
  imports: [AuthModule, NotificationsModule, ProfileModule, UploadsModule],
  controllers: [
    AdminLoginController,
    AdminAccountController,
    AdminUsersController,
    AdminQueuesController,
    AdminCirclesController,
    AdminAuditController,
    AdminPaymentsController,
    AdminEventsController,
  ],
  providers: [
    AdminGuard,
    AdminTokenService,
    AdminAuthService,
    AdminUsersService,
    AdminQueuesService,
    AdminModerationService,
    AdminCirclesService,
    AdminPaymentsService,
    AdminEventsService,
    AuditService,
  ],
})
export class AdminModule {}
