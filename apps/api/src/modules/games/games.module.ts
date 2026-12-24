import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { GamesController } from './games.controller.js';
import { GamesService } from './games.service.js';
import { LeaderboardsService } from './leaderboards.service.js';

/** Thirteen games in the chat. Each one is a file of plain rules in `rules/`. */
@Module({
  imports: [ChatModule, DirectoryModule, FriendsModule, NotificationsModule],
  controllers: [GamesController],
  providers: [GamesService, LeaderboardsService],
  exports: [GamesService, LeaderboardsService],
})
export class GamesModule {}
