import { Module } from '@nestjs/common';
import { CirclesModule } from '../circles/circles.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { EventsModule } from '../events/events.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { EventMediaController } from './event-media.controller.js';
import { EventMediaService } from './event-media.service.js';
import { LinkPreviewService } from './links/link-preview.service.js';
import { PageReader } from './links/page-reader.js';
import { PostsController } from './posts.controller.js';
import { PostsService } from './posts.service.js';
import { ReactionsService } from './reactions.service.js';

/** Posts, likes and polls, in the activity feed, inside circles and from events. */
@Module({
  imports: [
    CirclesModule,
    DirectoryModule,
    EventsModule,
    FriendsModule,
    ModerationModule,
    NotificationsModule,
    UploadsModule,
  ],
  controllers: [PostsController, EventMediaController],
  providers: [PostsService, ReactionsService, EventMediaService, LinkPreviewService, PageReader],
  exports: [PostsService],
})
export class PostsModule {}
