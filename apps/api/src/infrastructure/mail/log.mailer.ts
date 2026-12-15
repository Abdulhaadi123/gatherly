import { Injectable, Logger } from '@nestjs/common';
import { type MailMessage, Mailer } from './mailer.js';

/**
 * Development and test driver: nothing leaves the machine. Messages are kept in memory
 * (tests read them) and logged without their body, so codes never reach the log files.
 */
@Injectable()
export class LogMailer extends Mailer {
  private readonly logger = new Logger(LogMailer.name);
  readonly sent: MailMessage[] = [];

  async send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    this.logger.log(
      `Email "${message.subject}" captured for ${message.to.replace(/^(.).*(@.*)$/, '$1***$2')}`,
    );
  }
}
