import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { LogMailer } from './log.mailer.js';
import { Mailer } from './mailer.js';
import { SmtpMailer } from './smtp.mailer.js';

@Global()
@Module({
  providers: [
    LogMailer,
    {
      provide: Mailer,
      inject: [ConfigService, LogMailer],
      useFactory: (config: ConfigService<Env, true>, log: LogMailer) =>
        config.get('MAIL_DRIVER', { infer: true }) === 'smtp' ? new SmtpMailer(config) : log,
    },
  ],
  exports: [Mailer, LogMailer],
})
export class MailModule {}
