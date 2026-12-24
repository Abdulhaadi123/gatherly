import { Module } from '@nestjs/common';
import { BadgesModule } from '../badges/badges.module.js';
import { CirclesModule } from '../circles/circles.module.js';
import { CommentsModule } from '../comments/comments.module.js';
import { EventsModule } from '../events/events.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { GamesModule } from '../games/games.module.js';
import { ProfileViewsModule } from '../meet/profile-views.module.js';
import { PlansModule } from '../plans/plans.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { TrustModule } from '../trust/trust.module.js';
import { PublicProfileService } from './public-profile.service.js';
import { UsersController } from './users.controller.js';

@Module({
  imports: [
    BadgesModule,
    CirclesModule,
    CommentsModule,
    EventsModule,
    FriendsModule,
    GamesModule,
    PlansModule,
    PostsModule,
    ProfileViewsModule,
    TrustModule,
  ],
  controllers: [UsersController],
  providers: [PublicProfileService],
})
export class UsersModule {}
