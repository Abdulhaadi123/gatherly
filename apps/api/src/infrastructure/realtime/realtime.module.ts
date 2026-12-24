import { Global, Module } from '@nestjs/common';
import { PresenceService } from './presence.service.js';
import { RealtimeBus } from './realtime.bus.js';

/** Signals to open apps, whichever server they are connected to, and who has the app open. */
@Global()
@Module({
  providers: [RealtimeBus, PresenceService],
  exports: [RealtimeBus, PresenceService],
})
export class RealtimeModule {}
