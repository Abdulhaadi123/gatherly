import { Module } from '@nestjs/common';
import { ProfileViewsService } from './profile-views.service.js';

/** Apart from the Meet module, so that opening a profile does not pull in all of Meet. */
@Module({
  providers: [ProfileViewsService],
  exports: [ProfileViewsService],
})
export class ProfileViewsModule {}
