import { Injectable, NotFoundException } from '@nestjs/common';
import { cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { contains } from '../../common/prisma/search.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AdminPostListQuery } from './admin-posts.schemas.js';
import { AuditService } from './audit.service.js';

interface Actor {
  adminId: string;
  ip?: string;
}

const postSelect = {
  id: true,
  body: true,
  isAnonymous: true,
  createdAt: true,
  likeCount: true,
  commentCount: true,
  city: { select: { name: true } },
  author: { select: { id: true, displayName: true } },
} satisfies Prisma.PostSelect;

const toPost = (row: Prisma.PostGetPayload<{ select: typeof postSelect }>) => ({
  ...row,
  city: row.city?.name ?? null,
  createdAt: row.createdAt.toISOString(),
});

/** Posts everybody sees whatever their city, and the one of them kept on top. */
const GLOBAL = { isGlobal: true, deletedAt: null } satisfies Prisma.PostWhereInput;

/** Choosing the post on top of "Global posts". Taking a post down is done from the reports. */
@Injectable()
export class AdminPostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(query: AdminPostListQuery) {
    const [rows, pinned] = await Promise.all([
      this.prisma.post.findMany({
        where: {
          ...GLOBAL,
          body: query.q ? contains(query.q) : undefined,
        },
        select: postSelect,
        ...cursorArgs(query, [{ createdAt: 'desc' }, { id: 'desc' }]),
      }),
      this.prisma.post.findFirst({
        where: { ...GLOBAL, pinnedAt: { not: null } },
        orderBy: { pinnedAt: 'desc' },
        select: postSelect,
      }),
    ]);
    return { ...toPage(rows, query.limit, toPost), pinned: pinned && toPost(pinned) };
  }

  /** Pins a post in place of the one that was, or takes it off the top. */
  async pin(actor: Actor, postId: string, pinned: boolean) {
    await this.prisma.$transaction(async (tx) => {
      if (pinned)
        await tx.post.updateMany({ where: { pinnedAt: { not: null } }, data: { pinnedAt: null } });
      const moved = await tx.post.updateMany({
        where: { id: postId, ...GLOBAL },
        data: { pinnedAt: pinned ? new Date() : null },
      });
      if (moved.count === 0)
        throw new NotFoundException({
          code: 'post_not_found',
          message: 'This post is not in "Global posts" any more.',
        });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: pinned ? 'post.pin' : 'post.unpin',
          entityType: 'post',
          entityId: postId,
          ip: actor.ip,
        },
        tx,
      );
    });
    return { ok: true as const };
  }
}
