import { Module } from '@nestjs/common';
import { ImageUploadsService } from './image-uploads.service.js';
import { VideoUploadsService } from './video-uploads.service.js';

/** Picture and video uploads shared by circles, posts and plans. */
@Module({
  providers: [ImageUploadsService, VideoUploadsService],
  exports: [ImageUploadsService, VideoUploadsService],
})
export class UploadsModule {}
