import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module.js';
import { PublicProfileService } from './public-profile.service.js';
import { UsersController } from './users.controller.js';

@Module({
  imports: [FriendsModule],
  controllers: [UsersController],
  providers: [PublicProfileService],
})
export class UsersModule {}
