import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { STARTER_WORDS } from './starter-words.js';
import { wordFilter } from './word-filter.js';

export const BLOCKED_WORDS_KEY = 'blocked_words';
/** How long an instance goes on with the list it knows after it was changed on another one. */
const FRESH_MS = 60_000;

/** The words nobody may write where others read them. */
@Injectable()
export class WordsService {
  private known?: { until: number; blocks: Promise<(text: string) => boolean> };

  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<string[]> {
    const setting = await this.prisma.appSetting.findUnique({ where: { key: BLOCKED_WORDS_KEY } });
    return Array.isArray(setting?.value) ? setting.value.map(String) : [...STARTER_WORDS];
  }

  /** The list was changed: read it again. */
  forget(): void {
    this.known = undefined;
  }

  async blocks(texts: readonly string[]): Promise<boolean> {
    if (texts.length === 0) return false;
    if (!this.known || this.known.until < Date.now()) {
      const blocks = this.list().then(wordFilter);
      // A failed read is not remembered.
      blocks.catch(() => this.forget());
      this.known = { until: Date.now() + FRESH_MS, blocks };
    }
    const blocks = await this.known.blocks;
    return texts.some(blocks);
  }
}
