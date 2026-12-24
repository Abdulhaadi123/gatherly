import { Module } from '@nestjs/common';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PlansModule } from '../plans/plans.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { CommentsService } from './comments.service.js';
import { PlanCommentsController } from './plan-comments.controller.js';
import { PostCommentsController } from './post-comments.controller.js';

/** Comments, replies and their likes, shared by posts and plans. */
@Module({
  imports: [
    DirectoryModule,
    FriendsModule,
    NotificationsModule,
    PlansModule,
    PostsModule,
    UploadsModule,
  ],
  controllers: [PostCommentsController, PlanCommentsController],
  providers: [CommentsService],
  exports: [CommentsService],
})
export class CommentsModule {}
