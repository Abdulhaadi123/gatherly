import { Module } from '@nestjs/common';
import { GamesModule } from '../games/games.module.js';
import { VoiceModule } from '../voice/voice.module.js';
import { ErasureService } from './erasure.service.js';
import { MaintenanceService } from './maintenance.service.js';

/** Housekeeping on a timer. */
@Module({ imports: [GamesModule, VoiceModule], providers: [MaintenanceService, ErasureService] })
export class MaintenanceModule {}
