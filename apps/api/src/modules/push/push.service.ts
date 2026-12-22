import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { PushSender } from './push.sender.js';
import type { PushCategory } from './push.templates.js';

const SETTING: Record<
  PushCategory,
  | 'pushMessages'
  | 'pushAllMention'
  | 'pushConnections'
  | 'pushCommunities'
  | 'pushEvents'
  | 'pushDiscovery'
> = {
  messages: 'pushMessages',
  allMention: 'pushAllMention',
  connections: 'pushConnections',
  communities: 'pushCommunities',
  events: 'pushEvents',
  discovery: 'pushDiscovery',
};

export interface PushInput {
  userIds: string[];
  /** Null = sent whatever the switches say. */
  category: PushCategory | null;
  content: (language: string) => { title: string; body: string };
  data: Record<string, string>;
}

/** Sends a notification to every phone of some people, honouring their switches. */
@Injectable()
export class PushService implements OnModuleDestroy {
  private readonly logger = new Logger(PushService.name);
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: PushSender,
  ) {}

  /** Starts delivery and returns at once: a slow provider never slows the request that caused it. */
  send(input: PushInput): void {
    if (input.userIds.length === 0) return;
    const work = this.deliver(input).catch((error: unknown) =>
      this.logger.warn(`Push failed: ${String(error)}`),
    );
    this.pending.add(work);
    void work.finally(() => this.pending.delete(work));
  }

  /** Waits for everything started so far (tests, and shutting down cleanly). */
  async flush(): Promise<void> {
    await Promise.all(this.pending);
  }

  async onModuleDestroy(): Promise<void> {
    await this.flush();
  }

  private async deliver({ userIds, category, content, data }: PushInput): Promise<void> {
    const devices = await this.prisma.device.findMany({
      where: {
        userId: { in: userIds },
        user: {
          status: 'ACTIVE',
          // No settings row yet means every switch is on.
          ...(category ? { NOT: { settings: { [SETTING[category]]: false } } } : {}),
        },
      },
      select: { pushToken: true, user: { select: { language: true } } },
    });
    if (devices.length === 0) return;
    const { invalidTokens } = await this.sender.send(
      devices.map((d) => ({ to: d.pushToken, ...content(d.user.language), data })),
    );
    if (invalidTokens.length > 0)
      await this.prisma.device.deleteMany({ where: { pushToken: { in: invalidTokens } } });
  }
}
