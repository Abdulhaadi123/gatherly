import { Module } from '@nestjs/common';
import { DirectoryModule } from '../directory/directory.module.js';
import { PushModule } from '../push/push.module.js';
import { NotificationPictures } from './notification-pictures.service.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  imports: [DirectoryModule, PushModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationPictures],
  exports: [NotificationsService, PushModule],
})
export class NotificationsModule {}
