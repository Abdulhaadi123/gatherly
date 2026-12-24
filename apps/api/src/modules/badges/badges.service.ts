import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { BadgeKind } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

@Injectable()
export class BadgesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** How many people can be founding members. */
  get founders(): number {
    return this.config.get('FOUNDING_MEMBERS', { infer: true });
  }

  async of(userId: string): Promise<BadgeKind[]> {
    const rows = await this.prisma.userBadge.findMany({
      where: { userId },
      select: { kind: true },
    });
    return rows.map((row) => row.kind);
  }

  async has(userId: string, kind: BadgeKind): Promise<boolean> {
    return (await this.prisma.userBadge.count({ where: { userId, kind } })) > 0;
  }

  /** True when they did not have it yet. */
  async give(
    userId: string,
    kind: BadgeKind,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<boolean> {
    const added = await db.userBadge.createMany({ data: [{ userId, kind }], skipDuplicates: true });
    return added.count === 1;
  }

  async take(userId: string, kind: BadgeKind, db: Prisma.TransactionClient = this.prisma) {
    await db.userBadge.deleteMany({ where: { userId, kind } });
  }

  /**
   * Somebody was just let in: while there are places left they are a founding member. The lock lasts
   * until the approval is saved, so two approvals cannot both take the last place.
   */
  async welcome(userId: string, tx: Prisma.TransactionClient): Promise<void> {
    const places = this.founders;
    if (places === 0) return;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('founding-members'))`;
    const taken = await tx.userBadge.count({ where: { kind: 'FOUNDING_MEMBER' } });
    if (taken < places) await this.give(userId, 'FOUNDING_MEMBER', tx);
  }
}
