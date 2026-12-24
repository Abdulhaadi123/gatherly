import { Module } from '@nestjs/common';
import { BadgesModule } from '../badges/badges.module.js';
import { CirclesModule } from '../circles/circles.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { ParticipationService } from './participation.service.js';
import { PlanProgressService } from './plan-progress.service.js';
import { PlanReplyMailService } from './plan-reply-mail.service.js';
import { PlansController } from './plans.controller.js';
import { PlansService } from './plans.service.js';

/** Plans and skill exchanges, with who is coming. */
@Module({
  imports: [
    BadgesModule,
    CirclesModule,
    DirectoryModule,
    FriendsModule,
    NotificationsModule,
    UploadsModule,
  ],
  controllers: [PlansController],
  providers: [PlansService, ParticipationService, PlanProgressService, PlanReplyMailService],
  exports: [PlansService, ParticipationService, PlanProgressService, PlanReplyMailService],
})
export class PlansModule {}
