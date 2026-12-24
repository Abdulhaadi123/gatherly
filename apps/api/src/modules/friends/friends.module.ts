import { Module } from '@nestjs/common';
import { DirectoryModule } from '../directory/directory.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { BlocksService } from './blocks.service.js';
import { ConnectionsService } from './connections.service.js';
import { FriendCodesService } from './friend-codes.service.js';
import { FriendActivityService } from './friend-activity.service.js';
import { FriendsController } from './friends.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [DirectoryModule, NotificationsModule],
  controllers: [FriendsController],
  providers: [
    ConnectionsService,
    BlocksService,
    FriendActivityService,
    FriendCodesService,
    ReportsService,
  ],
  exports: [ConnectionsService, BlocksService, ReportsService],
})
export class FriendsModule {}
