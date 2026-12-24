import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { WordsInterceptor } from './words.interceptor.js';
import { WordsService } from './words.service.js';

@Module({
  providers: [WordsService, { provide: APP_INTERCEPTOR, useClass: WordsInterceptor }],
  exports: [WordsService],
})
export class ModerationModule {}
