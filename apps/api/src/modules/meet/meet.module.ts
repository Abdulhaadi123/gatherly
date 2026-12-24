import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { MeetCardsService } from './meet-cards.service.js';
import { MeetPlusService } from './meet-plus.service.js';
import { MeetTravelService } from './meet-travel.service.js';
import { MeetController } from './meet.controller.js';
import { MeetService } from './meet.service.js';

/** Meet: swiping to connect, the paid plans, Travel Mode and boosts. */
@Module({
  imports: [ChatModule, DirectoryModule, FriendsModule, NotificationsModule],
  controllers: [MeetController, BillingController],
  providers: [MeetService, MeetCardsService, MeetPlusService, MeetTravelService, BillingService],
})
export class MeetModule {}
