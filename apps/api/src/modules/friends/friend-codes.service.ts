import { Injectable, NotFoundException } from '@nestjs/common';
import { randomCode } from '../../common/crypto/tokens.js';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from './blocks.service.js';
import { ConnectionsService } from './connections.service.js';

const CODE_TTL_MS = 3 * 86_400_000;

/** "Add friends": an 8-character code, valid for three days after it was last copied or shared. */
@Injectable()
export class FriendCodesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly connections: ConnectionsService,
  ) {}

  /** The current code, or a fresh one when the last has expired. Copying and re-sharing keeps the same code. */
  async currentCode(userId: string): Promise<{ code: string; expiresAt: string }> {
    const active = await this.prisma.friendInvite.findFirst({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { id: 'desc' },
    });
    if (active) return { code: active.code, expiresAt: active.expiresAt.toISOString() };

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const created = await this.prisma.friendInvite.create({
          data: { userId, code: randomCode(8), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
        });
        return { code: created.code, expiresAt: created.expiresAt.toISOString() };
      } catch (error) {
        if (!isUniqueViolation(error)) throw error; // the (rare) clash with another person's code: roll again
      }
    }
    throw new Error('Could not generate a unique friend code');
  }

  /** It is being copied or shared: whoever receives it gets the full three days to use it. */
  async renew(userId: string): Promise<{ code: string; expiresAt: string }> {
    const { code } = await this.currentCode(userId);
    const expiresAt = new Date(Date.now() + CODE_TTL_MS);
    await this.prisma.friendInvite.update({ where: { code }, data: { expiresAt } });
    return { code, expiresAt: expiresAt.toISOString() };
  }

  /** Who owns this code? Shows their card so the person can choose to connect. */
  async lookup(me: string, code: string) {
    const invite = await this.prisma.friendInvite.findUnique({ where: { code } });
    const unavailable = () =>
      new NotFoundException({
        code: 'code_not_found',
        message: 'This code is invalid or has expired.',
      });
    if (!invite || invite.expiresAt <= new Date() || invite.userId === me) throw unavailable();
    if (await this.blocks.isBlockedEitherWay(me, invite.userId)) throw unavailable();

    const owner = (await this.summaries.summaries([invite.userId])).get(invite.userId);
    const active = await this.prisma.user.count({ where: { id: invite.userId, status: 'ACTIVE' } });
    if (!owner || active === 0) throw unavailable();
    return { user: owner, relationship: await this.connections.relationship(me, invite.userId) };
  }
}
