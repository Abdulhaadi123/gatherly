import { Module } from '@nestjs/common';
import { LoungeService } from './lounge.service.js';

@Module({ providers: [LoungeService], exports: [LoungeService] })
export class LoungeModule {}
