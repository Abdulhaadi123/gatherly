import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { SmallGroupsService } from './small-groups.service.js';

@Module({
  imports: [ChatModule],
  providers: [SmallGroupsService],
  exports: [SmallGroupsService],
})
export class SmallGroupsModule {}
