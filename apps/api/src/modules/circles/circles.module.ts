import { Module } from '@nestjs/common';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { CirclesController } from './circles.controller.js';
import { CirclesService } from './circles.service.js';
import { CircleManagementService } from './management.service.js';
import { CircleInvitesService } from './invites.service.js';
import { CircleMembershipService } from './membership.service.js';

/** Circles: communities people create, join and invite friends to. */
@Module({
  imports: [DirectoryModule, FriendsModule, NotificationsModule, UploadsModule],
  controllers: [CirclesController],
  providers: [
    CirclesService,
    CircleMembershipService,
    CircleManagementService,
    CircleInvitesService,
  ],
  exports: [CirclesService, CircleMembershipService],
})
export class CirclesModule {}
