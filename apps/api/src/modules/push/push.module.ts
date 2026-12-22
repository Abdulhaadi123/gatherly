import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { ExpoPushSender, LogPushSender, PushSender } from './push.sender.js';
import { PushService } from './push.service.js';

/** Push notifications. `PUSH_PROVIDER=log` (the default) sends nothing. */
@Module({
  providers: [
    LogPushSender,
    {
      provide: PushSender,
      inject: [ConfigService, LogPushSender],
      useFactory: (config: ConfigService<Env, true>, log: LogPushSender) =>
        config.get('PUSH_PROVIDER', { infer: true }) === 'expo'
          ? new ExpoPushSender(config.get('EXPO_ACCESS_TOKEN', { infer: true }))
          : log,
    },
    PushService,
  ],
  exports: [PushService, LogPushSender],
})
export class PushModule {}
