import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BadgesModule } from '../badges/badges.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { LoungeModule } from '../lounge/lounge.module.js';
import { ReferralsModule } from '../referrals/referrals.module.js';
import { ActivityService } from './activity.service.js';
import { ChangeRequestsService } from './change-requests.service.js';
import { PhotosController } from './photos.controller.js';
import { PhotosService } from './photos.service.js';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';
import { SettingsService } from './settings.service.js';

@Module({
  imports: [
    AuthModule,
    BadgesModule,
    DirectoryModule,
    FriendsModule,
    LoungeModule,
    ReferralsModule,
  ],
  controllers: [ProfileController, PhotosController],
  providers: [
    ProfileService,
    PhotosService,
    SettingsService,
    ChangeRequestsService,
    ActivityService,
  ],
  exports: [ProfileService, PhotosService],
})
export class ProfileModule {}
