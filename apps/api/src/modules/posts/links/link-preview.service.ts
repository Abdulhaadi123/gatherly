import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { WordsService } from '../../moderation/words.service.js';
import type { LinkPreview } from '../posts.schemas.js';
import { pageMeta } from './page-meta.js';
import { PageReader } from './page-reader.js';

/** Pages opened at the same time, per instance. Past that a post simply has no card. */
const MAX_OPEN = 20;
const REMEMBER_S = 24 * 60 * 60;

/** The first web address in a text, without the punctuation that follows it. */
export function firstLink(text: string): string | null {
  const found = /\bhttps?:\/\/[^\s<>"']{4,2000}/i.exec(text)?.[0].replace(/[.,;:!?)\]}…]+$/u, '');
  return found && URL.canParse(found) ? new URL(found).href : null;
}

/**
 * Puts the card under a post that has a link: the page's title and description. It is made after
 * the post is saved, so a slow site never holds anybody up, and a post without its card is fine.
 */
@Injectable()
export class LinkPreviewService {
  private readonly logger = new Logger(LinkPreviewService.name);
  private open = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly words: WordsService,
    private readonly pages: PageReader,
  ) {}

  async addTo(postId: string, body: string): Promise<void> {
    const url = firstLink(body);
    if (!url || this.open >= MAX_OPEN) return;
    this.open++;
    try {
      const preview = await this.previewOf(url);
      if (preview)
        await this.prisma.post.updateMany({
          where: { id: postId, deletedAt: null },
          data: { linkPreview: { ...preview } },
        });
    } catch (error) {
      this.logger.debug(`No preview: ${String(error)}`);
    } finally {
      this.open--;
    }
  }

  private async previewOf(url: string): Promise<LinkPreview | null> {
    const key = `link:${createHash('sha256').update(url).digest('base64url')}`;
    const known = await this.cache.getJson<LinkPreview>(key);
    if (known) return known;
    const html = await this.pages.read(url);
    const meta = html && pageMeta(html);
    if (!meta) return null;
    // Somebody else's words, shown in our app: held to the same list as our own people's.
    if (await this.words.blocks([meta.title, meta.description ?? ''])) return null;
    const preview: LinkPreview = { url, host: new URL(url).hostname, ...meta };
    await this.cache.setJson(key, preview, REMEMBER_S);
    return preview;
  }
}
