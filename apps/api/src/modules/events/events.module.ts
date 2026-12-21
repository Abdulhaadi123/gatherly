import { Module } from '@nestjs/common';
import { CirclesModule } from '../circles/circles.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';
import { RegistrationsService } from './registrations.service.js';
import { ReviewsService } from './reviews.service.js';

/** Events, seats and host ratings. */
@Module({
  imports: [CirclesModule, DirectoryModule, FriendsModule, NotificationsModule, UploadsModule],
  controllers: [EventsController],
  providers: [EventsService, RegistrationsService, ReviewsService],
  exports: [EventsService],
})
export class EventsModule {}
