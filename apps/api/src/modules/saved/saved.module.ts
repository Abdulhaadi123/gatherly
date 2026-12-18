import { Module } from '@nestjs/common';
import { CirclesModule } from '../circles/circles.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { PlansModule } from '../plans/plans.module.js';
import { SavedController } from './saved.controller.js';
import { SavedService } from './saved.service.js';

/** Bookmarks. */
@Module({
  imports: [CirclesModule, DirectoryModule, FriendsModule, PlansModule],
  controllers: [SavedController],
  providers: [SavedService],
})
export class SavedModule {}
