import { Module } from '@nestjs/common';
import { UserSummaryService } from './user-summary.service.js';

/** Read-only person cards shared by every module that lists people. */
@Module({ providers: [UserSummaryService], exports: [UserSummaryService] })
export class DirectoryModule {}
