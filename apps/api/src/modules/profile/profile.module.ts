import { Module } from '@nestjs/common';
import { ChangeRequestsService } from './change-requests.service.js';
import { PhotosController } from './photos.controller.js';
import { PhotosService } from './photos.service.js';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';
import { SettingsService } from './settings.service.js';

@Module({
  controllers: [ProfileController, PhotosController],
  providers: [ProfileService, PhotosService, SettingsService, ChangeRequestsService],
  exports: [ProfileService],
})
export class ProfileModule {}
