import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module.js';
import { GrowthController } from './growth.controller.js';
import { GrowthService } from './growth.service.js';

/** Promos and "Help Gatherly grow". The admins fill both. */
@Module({
  imports: [UploadsModule],
  controllers: [GrowthController],
  providers: [GrowthService],
})
export class GrowthModule {}
