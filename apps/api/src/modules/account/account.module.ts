import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { CirclesModule } from '../circles/circles.module.js';
import { EventsModule } from '../events/events.module.js';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';

/** Pausing and deleting an account. Knows the features whose promises to others have to be settled. */
@Module({
  imports: [AuthModule, ChatModule, CirclesModule, EventsModule],
  controllers: [AccountController],
  providers: [AccountService],
  exports: [AccountService],
})
export class AccountModule {}
