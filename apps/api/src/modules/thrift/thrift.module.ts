import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { ThriftController } from './thrift.controller.js';
import { ThriftService } from './thrift.service.js';

/** Thrift: second-hand things for sale in your city. */
@Module({
  imports: [ChatModule, DirectoryModule, FriendsModule, UploadsModule],
  controllers: [ThriftController],
  providers: [ThriftService],
})
export class ThriftModule {}
