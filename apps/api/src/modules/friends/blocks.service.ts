import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { type CursorQuery, toPage } from '../../common/pagination/pagination.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RealtimeBus } from '../../infrastructure/realtime/realtime.bus.js';
import { UserSummaryService } from '../directory/user-summary.service.js';

@Injectable()
export class BlocksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summaries: UserSummaryService,
    private readonly bus: RealtimeBus,
  ) {}

  /** True if either person has blocked the other. Blocking is symmetric in what each side can see. */
  async isBlockedEitherWay(a: string, b: string): Promise<boolean> {
    const count = await this.prisma.block.count({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
    });
    return count > 0;
  }

  /**
   * A filter for queries over people (or over things with an author): leaves out anyone who blocked the
   * viewer or whom the viewer blocked. Other modules use this instead of reading the blocks table.
   */
  visibleTo(viewerId: string): Prisma.UserWhereInput {
    return {
      blocksReceived: { none: { blockerId: viewerId } },
      blocksMade: { none: { blockedId: viewerId } },
    };
  }

  async block(blockerId: string, blockedId: string): Promise<void> {
    if (blockerId === blockedId)
      throw new BadRequestException({
        code: 'cannot_block_self',
        message: 'You cannot block yourself.',
      });
    const target = await this.prisma.user.findFirst({
      where: { id: blockedId, status: { not: 'DELETED' } },
      select: { id: true },
    });
    if (!target)
      throw new NotFoundException({ code: 'user_not_found', message: 'User not found.' });

    await this.prisma.$transaction([
      this.prisma.block.upsert({
        where: { blockerId_blockedId: { blockerId, blockedId } },
        update: {},
        create: { blockerId, blockedId },
      }),
      // Blocking ends any friendship or pending request between the two.
      this.prisma.connection.deleteMany({
        where: {
          OR: [
            { requesterId: blockerId, addresseeId: blockedId },
            { requesterId: blockedId, addresseeId: blockerId },
          ],
        },
      }),
    ]);
    this.bus.publish({ block: { between: [blockerId, blockedId], on: true } });
  }

  async unblock(blockerId: string, blockedId: string): Promise<void> {
    await this.prisma.block.deleteMany({ where: { blockerId, blockedId } });
    // The other one may have blocked them as well.
    if (!(await this.isBlockedEitherWay(blockerId, blockedId)))
      this.bus.publish({ block: { between: [blockerId, blockedId], on: false } });
  }

  /** Everyone this person does not see, and who does not see them, whoever of the two wanted it. */
  async hiddenFrom(userId: string): Promise<string[]> {
    const rows = await this.prisma.block.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
  }

  async list(blockerId: string, query: CursorQuery) {
    // Blocks have a composite key, so the cursor is the blocked person's id.
    const rows = await this.prisma.block.findMany({
      where: { blockerId },
      orderBy: { blockedId: 'desc' },
      take: query.limit + 1,
      ...(query.cursor
        ? { cursor: { blockerId_blockedId: { blockerId, blockedId: query.cursor } }, skip: 1 }
        : {}),
    });
    const people = await this.summaries.summaries(rows.map((r) => r.blockedId));
    const page = toPage(
      rows.map((r) => ({ ...r, id: r.blockedId })),
      query.limit,
    );
    return {
      items: page.items.flatMap((r) => {
        const user = people.get(r.blockedId);
        return user ? [{ id: r.blockedId, user, blockedAt: r.createdAt.toISOString() }] : [];
      }),
      nextCursor: page.nextCursor,
    };
  }
}
