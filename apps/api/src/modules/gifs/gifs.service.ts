import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { Env } from '../../config/env.schema.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import type { GifPage, GifQuery } from './gifs.schemas.js';

const API = 'https://api.giphy.com/v1/gifs';
const TIMEOUT_MS = 5000;
/** The same words give the same pictures for a while: one question to Giphy serves everybody. */
const KEPT_S = 600;

const image = z.object({ url: z.string(), width: z.string(), height: z.string() });
const answerSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      title: z.string().default(''),
      images: z.object({ fixed_width: image, fixed_width_still: image.partial().optional() }),
    }),
  ),
  pagination: z.object({ offset: z.number(), count: z.number(), total_count: z.number() }),
});

/** Looks up GIFs for the app, so that the key never leaves the server. */
@Injectable()
export class GifsService {
  private readonly logger = new Logger(GifsService.name);
  private readonly key: string | undefined;

  constructor(
    config: ConfigService<Env, true>,
    private readonly cache: CacheService,
  ) {
    this.key = config.get('GIPHY_API_KEY', { infer: true });
  }

  get available(): boolean {
    return this.key !== undefined;
  }

  /** Without words: what is popular now. */
  async find({ q, offset, limit }: GifQuery): Promise<GifPage> {
    const key = this.key;
    if (!key) return { available: false, items: [], nextOffset: null };
    const words = q.toLowerCase();
    return this.cache.remember(`gifs:${limit}:${offset}:${words}`, KEPT_S, () =>
      this.look(key, words, offset, limit),
    );
  }

  private async look(key: string, words: string, offset: number, limit: number): Promise<GifPage> {
    const params = new URLSearchParams({
      api_key: key,
      limit: String(limit),
      offset: String(offset),
      rating: 'pg',
      ...(words ? { q: words } : {}),
    });
    const { data, pagination } = await this.ask(
      `${API}/${words ? 'search' : 'trending'}?${params}`,
    );
    const next = pagination.offset + pagination.count;
    return {
      available: true,
      items: data.map((gif) => ({
        id: gif.id,
        title: gif.title,
        // Giphy adds tracking to the address; the picture is the same without it.
        url: gif.images.fixed_width.url.split('?')[0]!,
        width: Number(gif.images.fixed_width.width),
        height: Number(gif.images.fixed_width.height),
      })),
      nextOffset: pagination.count > 0 && next < pagination.total_count ? next : null,
    };
  }

  private async ask(url: string): Promise<z.infer<typeof answerSchema>> {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`answered ${response.status}`);
      return answerSchema.parse(await response.json());
    } catch (error) {
      // The address holds the key, so only the reason is written down.
      this.logger.warn(`Giphy: ${error instanceof Error ? error.message.slice(0, 200) : 'failed'}`);
      throw new ServiceUnavailableException({
        code: 'gifs_unavailable',
        message: 'GIFs are not available right now.',
      });
    }
  }
}
