import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';

const DAY_MS = 86_400_000;
/**
 * What somebody deletes disappears for everybody at once, and for good after this long. The time in
 * between is for moderators: deleting a post must not also delete the proof.
 */
const KEPT_MS = 30 * DAY_MS;
const BATCH = 200;
const MAX_BATCHES = 50;
const FILES_AT_ONCE = 20;

type Kind = 'posts' | 'leftPosts' | 'comments' | 'messages';
const TABLE = { posts: 'posts', leftPosts: 'posts', comments: 'comments', messages: 'messages' };
/** Rows of a batch, and the files that belong to nothing else. */
type Erase = (ids: string[]) => Promise<(string | null)[]>;

@Injectable()
export class ErasureService {
  private readonly logger = new Logger(ErasureService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  /** Erases what was deleted long enough ago. Resolves with how much of each kind that was. */
  async erase(now: Date): Promise<Record<Kind, number>> {
    const before = new Date(now.getTime() - KEPT_MS);
    return {
      posts: await this.inBatches('posts', before, (ids) => this.posts(ids)),
      leftPosts: await this.inBatches('leftPosts', before, (ids) => this.leftPosts(ids)),
      comments: await this.inBatches('comments', before, (ids) => this.comments(ids)),
      messages: await this.inBatches('messages', before, (ids) => this.messages(ids)),
    };
  }

  private async inBatches(kind: Kind, before: Date, erase: Erase): Promise<number> {
    const due =
      kind === 'leftPosts'
        ? Prisma.sql`t."authorLeftAt" < ${before} AND t."emptiedAt" IS NULL AND t."deletedAt" IS NULL`
        : Prisma.sql`t."deletedAt" < ${before}`;
    let total = 0;
    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      const rows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT t."id" FROM ${Prisma.raw(`"${TABLE[kind]}"`)} t
        WHERE ${due} AND NOT EXISTS (
          SELECT 1 FROM "reports" r WHERE r."targetId" = t."id" AND r."status" IN ('OPEN', 'REVIEWING'))
        LIMIT ${BATCH}`;
      if (rows.length === 0) break;
      // The rows first: a file nobody points at is harmless, a picture that is gone is not.
      await this.deleteFiles(await erase(rows.map((row) => row.id)));
      total += rows.length;
      if (rows.length < BATCH) break;
    }
    return total;
  }

  private async posts(ids: string[]) {
    const where = { id: { in: ids } };
    const posts = await this.prisma.post.findMany({
      where,
      select: {
        videoKey: true,
        images: { select: { key: true } },
        comments: { where: { imageKey: { not: null } }, select: { imageKey: true } },
      },
    });
    await this.prisma.post.deleteMany({ where });
    return posts.flatMap((post) => [
      post.videoKey,
      ...post.images.map((image) => image.key),
      ...post.comments.map((comment) => comment.imageKey),
    ]);
  }

  /** A post that stays for its comments: what its author took along goes for good. */
  private async leftPosts(ids: string[]) {
    const ofPosts = { postId: { in: ids } };
    const [images, videos] = await Promise.all([
      this.prisma.postImage.findMany({ where: ofPosts, select: { key: true } }),
      this.prisma.post.findMany({ where: { id: { in: ids } }, select: { videoKey: true } }),
    ]);
    await this.prisma.$transaction([
      this.prisma.postImage.deleteMany({ where: ofPosts }),
      this.prisma.postVersion.deleteMany({ where: ofPosts }),
      this.prisma.post.updateMany({
        where: { id: { in: ids } },
        data: { videoKey: null, emptiedAt: new Date() },
      }),
    ]);
    return [...images, ...videos].map((file) => ('key' in file ? file.key : file.videoKey));
  }

  /** Replies went with their comment when it was deleted, so they are found by themselves. */
  private async comments(ids: string[]) {
    const where = { OR: [{ id: { in: ids } }, { parentId: { in: ids } }] };
    const comments = await this.prisma.comment.findMany({ where, select: { imageKey: true } });
    await this.prisma.comment.deleteMany({ where });
    return comments.map((comment) => comment.imageKey);
  }

  private async messages(ids: string[]) {
    const where = { id: { in: ids } };
    const messages = await this.prisma.message.findMany({
      where,
      select: { mediaKey: true, posterKey: true },
    });
    await this.prisma.message.deleteMany({ where });
    return messages.flatMap((message) => [message.mediaKey, message.posterKey]);
  }

  private async deleteFiles(keys: (string | null)[]): Promise<void> {
    const files = [...new Set(keys.filter((key) => key !== null))];
    for (let at = 0; at < files.length; at += FILES_AT_ONCE) {
      await Promise.all(
        files.slice(at, at + FILES_AT_ONCE).map((key) =>
          this.storage.delete(key).catch((error: unknown) => {
            this.logger.warn(`Could not delete ${key}: ${String(error)}`);
          }),
        ),
      );
    }
  }
}
