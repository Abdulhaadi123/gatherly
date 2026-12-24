import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { PushModule } from '../push/push.module.js';
import { CallsController } from './calls.controller.js';
import { CallsService } from './calls.service.js';
import { VoiceController } from './voice.controller.js';
import { VoiceProvider } from './voice-provider.js';
import { VoiceService } from './voice.service.js';

/** One voice room per circle, for up to ten people, and calls between two friends. */
@Module({
  imports: [ChatModule, DirectoryModule, FriendsModule, PushModule],
  controllers: [VoiceController, CallsController],
  providers: [VoiceProvider, VoiceService, CallsService],
  exports: [VoiceService, CallsService],
})
export class VoiceModule {}
