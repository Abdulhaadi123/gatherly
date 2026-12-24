import { Module } from '@nestjs/common';
import { CirclesModule } from '../circles/circles.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { ComplimentsController } from './compliments.controller.js';
import { ComplimentsService } from './compliments.service.js';
import { EventDigestService } from './event-digest.service.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';
import { GamesNightService } from './games-night.service.js';
import { RegistrationsService } from './registrations.service.js';
import { ReviewsService } from './reviews.service.js';
import { SeatQueueService } from './seat-queue.service.js';

/** Events, seats and host ratings, and the weekly games night of every city. */
@Module({
  imports: [CirclesModule, DirectoryModule, FriendsModule, NotificationsModule, UploadsModule],
  controllers: [EventsController, ComplimentsController],
  providers: [
    EventsService,
    RegistrationsService,
    ReviewsService,
    ComplimentsService,
    EventDigestService,
    GamesNightService,
    SeatQueueService,
  ],
  exports: [EventsService, RegistrationsService],
})
export class EventsModule {}
