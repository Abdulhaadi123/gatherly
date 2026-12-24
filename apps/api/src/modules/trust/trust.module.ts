import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { ProfileModule } from '../profile/profile.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { AppealsService } from './appeals.service.js';
import { FaceChecksService } from './face-checks.service.js';
import { TrustScoresService } from './trust-scores.service.js';
import {
  AppealsController,
  FaceCheckController,
  TrustScoresController,
} from './trust.controller.js';

/** Trust scores, photo verification and appeals. */
@Module({
  imports: [AuthModule, FriendsModule, ProfileModule, UploadsModule],
  controllers: [TrustScoresController, FaceCheckController, AppealsController],
  providers: [TrustScoresService, FaceChecksService, AppealsService],
  exports: [TrustScoresService, FaceChecksService],
})
export class TrustModule {}
