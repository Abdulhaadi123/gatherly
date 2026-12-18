import { Module } from '@nestjs/common';
import { ImageUploadsService } from './image-uploads.service.js';

/** Picture uploads shared by circles, posts and plans. */
@Module({ providers: [ImageUploadsService], exports: [ImageUploadsService] })
export class UploadsModule {}
