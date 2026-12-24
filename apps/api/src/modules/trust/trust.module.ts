import { Module } from '@nestjs/common';
import { FacesModule } from '../../infrastructure/faces/faces.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ProfileModule } from '../profile/profile.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { AppealsService } from './appeals.service.js';
import { FaceComparerService } from './face-comparer.service.js';
import { FaceChecksService } from './face-checks.service.js';
import { TrustScoresService } from './trust-scores.service.js';
import {
  AppealsController,
  FaceCheckController,
  TrustScoresController,
} from './trust.controller.js';

/** Trust scores, photo verification and appeals. */
@Module({
  imports: [
    AuthModule,
    FacesModule,
    FriendsModule,
    NotificationsModule,
    ProfileModule,
    UploadsModule,
  ],
  controllers: [TrustScoresController, FaceCheckController, AppealsController],
  providers: [TrustScoresService, FaceChecksService, FaceComparerService, AppealsService],
  exports: [TrustScoresService, FaceChecksService],
})
export class TrustModule {}
