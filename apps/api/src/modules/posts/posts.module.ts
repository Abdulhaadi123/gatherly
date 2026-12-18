import { Module } from '@nestjs/common';
import { CirclesModule } from '../circles/circles.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { CommentsService } from './comments.service.js';
import { PostsController } from './posts.controller.js';
import { PostsService } from './posts.service.js';
import { ReactionsService } from './reactions.service.js';

/** Posts, likes, polls and comments, in the activity feed and inside circles. */
@Module({
  imports: [CirclesModule, DirectoryModule, FriendsModule, NotificationsModule, UploadsModule],
  controllers: [PostsController],
  providers: [PostsService, ReactionsService, CommentsService],
  exports: [PostsService],
})
export class PostsModule {}
