import { Injectable, Logger } from '@nestjs/common';

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  /** Read by the app when the notification is tapped. */
  data: Record<string, string>;
}

/** Port for delivering push notifications. */
export abstract class PushSender {
  /** Returns the tokens the provider says are dead, so they can be forgotten. */
  abstract send(messages: PushMessage[]): Promise<{ invalidTokens: string[] }>;
}

/** Development and tests: keeps what would have been sent, sends nothing. */
@Injectable()
export class LogPushSender extends PushSender {
  readonly sent: PushMessage[] = [];
  private readonly logger = new Logger(LogPushSender.name);

  async send(messages: PushMessage[]): Promise<{ invalidTokens: string[] }> {
    this.sent.push(...messages);
    // Kept short so a long-running dev server does not grow without end.
    if (this.sent.length > 500) this.sent.splice(0, this.sent.length - 500);
    this.logger.debug(`${messages.length} push message(s) not sent (PUSH_PROVIDER=log)`);
    return { invalidTokens: [] };
  }
}

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
/** Expo accepts at most this many messages per request. */
const BATCH = 100;
const ATTEMPTS = 2;
const RETRY_AFTER_MS = 1_000;

interface ExpoTicket {
  status: 'ok' | 'error';
  details?: { error?: string };
}

/**
 * Expo's push service, which forwards to FCM and APNs. The app must be a development or store
 * build with the project's push credentials; Expo Go cannot receive these on Android.
 */
export class ExpoPushSender extends PushSender {
  private readonly logger = new Logger(ExpoPushSender.name);

  constructor(private readonly accessToken?: string) {
    super();
  }

  async send(messages: PushMessage[]): Promise<{ invalidTokens: string[] }> {
    const invalidTokens: string[] = [];
    for (let start = 0; start < messages.length; start += BATCH) {
      const batch = messages.slice(start, start + BATCH);
      const tickets = await this.post(batch);
      tickets.forEach((ticket, index) => {
        const token = batch[index]?.to;
        if (ticket.details?.error === 'DeviceNotRegistered' && token) invalidTokens.push(token);
      });
    }
    return { invalidTokens };
  }

  /** One batch, tried again once if Expo is busy or out of reach. A lost batch never stops the next. */
  private async post(batch: PushMessage[]): Promise<ExpoTicket[]> {
    for (let attempt = 1; ; attempt += 1) {
      let problem: string;
      try {
        const response = await fetch(EXPO_URL, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
          },
          body: JSON.stringify(batch),
          signal: AbortSignal.timeout(10_000),
        });
        if (response.ok) return ((await response.json()) as { data?: ExpoTicket[] }).data ?? [];
        problem = String(response.status);
        // Anything else would be refused the same way again.
        if (response.status !== 429 && response.status < 500) attempt = ATTEMPTS;
      } catch (error) {
        problem = String(error);
      }
      if (attempt >= ATTEMPTS) {
        this.logger.warn(`Expo did not take a batch of ${batch.length}: ${problem}`);
        return [];
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    }
  }
}
