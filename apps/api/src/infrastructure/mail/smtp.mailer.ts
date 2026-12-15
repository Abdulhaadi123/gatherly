import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Transporter, createTransport } from 'nodemailer';
import type { Env } from '../../config/env.schema.js';
import { type MailMessage, Mailer } from './mailer.js';

/** Sends through any SMTP server: Mailpit locally, the provider's SMTP endpoint in production. */
@Injectable()
export class SmtpMailer extends Mailer {
  private readonly transport: Transporter;
  private readonly from: string;

  constructor(config: ConfigService<Env, true>) {
    super();
    const url = config.getOrThrow('SMTP_URL', { infer: true });
    // Timeouts keep a stuck mail server from holding requests open.
    this.transport = createTransport(
      `${url}${url.includes('?') ? '&' : '?'}connectionTimeout=5000&socketTimeout=10000`,
    );
    this.from = config.get('MAIL_FROM', { infer: true });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.from, ...message });
  }
}
