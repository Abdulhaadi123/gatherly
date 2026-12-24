import { Module } from '@nestjs/common';
import { AccountModule } from '../account/account.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { BadgesModule } from '../badges/badges.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { LoungeModule } from '../lounge/lounge.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ProfileModule } from '../profile/profile.module.js';
import { TrustModule } from '../trust/trust.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { AdminAuthService } from './admin-auth.service.js';
import { AdminAccountController, AdminLoginController } from './admin-auth.controller.js';
import { AdminCirclesService } from './admin-circles.service.js';
import { AdminEventsController } from './admin-events.controller.js';
import { AdminEventsService } from './admin-events.service.js';
import { AdminGrowthController } from './admin-growth.controller.js';
import { AdminGrowthService } from './admin-growth.service.js';
import { AdminMeetController } from './admin-meet.controller.js';
import { AdminMeetService } from './admin-meet.service.js';
import { AdminMetricsService } from './admin-metrics.service.js';
import { AdminModerationService } from './admin-moderation.service.js';
import { AdminPaymentsController } from './admin-payments.controller.js';
import { AdminPaymentsService } from './admin-payments.service.js';
import { AdminPostsController } from './admin-posts.controller.js';
import { AdminPostsService } from './admin-posts.service.js';
import { AdminQueuesService } from './admin-queues.service.js';
import { AdminThriftController } from './admin-thrift.controller.js';
import { AdminThriftService } from './admin-thrift.service.js';
import { AdminTokenService } from './admin-token.service.js';
import { AdminTrustController } from './admin-trust.controller.js';
import { AdminTrustService } from './admin-trust.service.js';
import { AdminWaitingService } from './admin-waiting.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminWordsController } from './admin-words.controller.js';
import { AdminWordsService } from './admin-words.service.js';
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
  imports: [
    AccountModule,
    AuthModule,
    BadgesModule,
    ChatModule,
    LoungeModule,
    ModerationModule,
    NotificationsModule,
    ProfileModule,
    TrustModule,
    UploadsModule,
  ],
  controllers: [
    AdminLoginController,
    AdminAccountController,
    AdminUsersController,
    AdminQueuesController,
    AdminCirclesController,
    AdminAuditController,
    AdminPaymentsController,
    AdminEventsController,
    AdminPostsController,
    AdminMeetController,
    AdminTrustController,
    AdminThriftController,
    AdminGrowthController,
    AdminWordsController,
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
    AdminPostsService,
    AdminMeetService,
    AdminTrustService,
    AdminThriftService,
    AdminGrowthService,
    AdminWordsService,
    AdminMetricsService,
    AdminWaitingService,
    AuditService,
  ],
})
export class AdminModule {}
