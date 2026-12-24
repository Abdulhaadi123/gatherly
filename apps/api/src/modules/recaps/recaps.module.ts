import { Module } from '@nestjs/common';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { RecapsController } from './recaps.controller.js';
import { RecapsService } from './recaps.service.js';

/** The weekly recap of every city, made on Monday morning. */
@Module({
  imports: [DirectoryModule, FriendsModule],
  controllers: [RecapsController],
  providers: [RecapsService],
  exports: [RecapsService],
})
export class RecapsModule {}
