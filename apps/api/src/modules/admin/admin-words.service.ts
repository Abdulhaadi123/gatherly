import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { BLOCKED_WORDS_KEY, WordsService } from '../moderation/words.service.js';
import type { Actor } from './admin.decorators.js';
import { AuditService } from './audit.service.js';

@Injectable()
export class AdminWordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly words: WordsService,
  ) {}

  async list() {
    return { words: await this.words.list() };
  }

  async replace(actor: Actor, wanted: string[]) {
    const value = [...new Set(wanted.map((word) => word.toLowerCase()))].sort();
    const before = await this.words.list();
    await this.prisma.$transaction(async (tx) => {
      await tx.appSetting.upsert({
        where: { key: BLOCKED_WORDS_KEY },
        create: { key: BLOCKED_WORDS_KEY, value },
        update: { value },
      });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'settings.blocked_words',
          entityType: 'setting',
          metadata: {
            added: value.filter((word) => !before.includes(word)),
            removed: before.filter((word) => !value.includes(word)),
          },
          ip: actor.ip,
        },
        tx,
      );
    });
    this.words.forget();
    return { ok: true as const };
  }
}
