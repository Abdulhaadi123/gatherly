import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { Mailer } from '../../infrastructure/mail/mailer.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { planReplyEmail, type PlanReplyKind } from './plans.emails.js';

const DAY_SECONDS = 86_400;

export interface PlanReply {
  kind: PlanReplyKind;
  planId: string;
  authorId: string;
  plan: string;
  person: string;
}

/** "When someone replies to a plan you posted." At most one email per plan per day. */
@Injectable()
export class PlanReplyMailService implements OnModuleDestroy {
  private readonly logger = new Logger(PlanReplyMailService.name);
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly mailer: Mailer,
  ) {}

  /** Returns at once: a slow mail server never slows the person who tapped "join". */
  send(reply: PlanReply): void {
    const work = this.deliver(reply).catch((error: unknown) =>
      this.logger.warn(`Plan reply email failed: ${String(error)}`),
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

  private async deliver({ kind, planId, authorId, plan, person }: PlanReply): Promise<void> {
    const author = await this.prisma.user.findFirst({
      where: {
        id: authorId,
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
        NOT: { settings: { emailPlanReplies: false } },
      },
      select: { email: true, displayName: true, language: true },
    });
    if (!author?.email) return;
    if (!(await this.cache.claim(`mail:plan-reply:${planId}`, DAY_SECONDS))) return;
    await this.mailer.send({
      to: author.email,
      ...planReplyEmail(author.language, { kind, name: author.displayName, person, plan }),
    });
  }
}
