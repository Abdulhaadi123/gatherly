import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { BroadcastsService } from './broadcasts.service.js';

/** One notification to many people: the admins' campaigns and the weekly recap. */
@Module({
  imports: [NotificationsModule],
  providers: [BroadcastsService],
  exports: [BroadcastsService],
})
export class BroadcastsModule {}
