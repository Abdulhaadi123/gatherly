import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { ChatAccessService } from './chat-access.service.js';
import { ChatController } from './chat.controller.js';
import { ChatGateway } from './chat.gateway.js';
import { ConversationsService } from './conversations.service.js';
import { MessagesService } from './messages.service.js';
import { RealtimeBus } from './realtime.bus.js';

/** Chat: direct, group, circle, event and plan conversations, live over a WebSocket. */
@Module({
  imports: [AuthModule, DirectoryModule, FriendsModule, NotificationsModule, UploadsModule],
  controllers: [ChatController],
  providers: [ChatAccessService, ConversationsService, MessagesService, RealtimeBus, ChatGateway],
})
export class ChatModule {}
