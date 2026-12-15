import { Injectable } from '@nestjs/common';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

const TTL_SECONDS = 300;

/**
 * Cities, skills, questions and interests are tiny and almost never change, but every profile screen
 * reads them. They are cached for five minutes so the database never sees that traffic.
 */
@Injectable()
export class ReferenceDataService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  cities() {
    return this.cached('cities', () =>
      this.prisma.city.findMany({
        where: { isActive: true },
        orderBy: [{ country: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, nameAr: true, country: true },
      }),
    );
  }

  async skills(lang: 'en' | 'ar') {
    const rows = await this.cached('skills', () =>
      this.prisma.skill.findMany({
        orderBy: [{ isFeatured: 'desc' }, { nameEn: 'asc' }],
        select: {
          id: true,
          slug: true,
          nameEn: true,
          nameAr: true,
          category: true,
          isFeatured: true,
        },
      }),
    );
    return rows.map((s) => ({
      id: s.id,
      slug: s.slug,
      name: lang === 'ar' ? (s.nameAr ?? s.nameEn) : s.nameEn,
      category: s.category,
      isFeatured: s.isFeatured,
    }));
  }

  async prompts(lang: 'en' | 'ar') {
    const rows = await this.cached('prompts', () =>
      this.prisma.promptQuestion.findMany({
        where: { isActive: true },
        orderBy: { position: 'asc' },
        select: { id: true, textEn: true, textAr: true },
      }),
    );
    return rows.map((q) => ({ id: q.id, text: lang === 'ar' ? (q.textAr ?? q.textEn) : q.textEn }));
  }

  async interests(lang: 'en' | 'ar') {
    const rows = await this.cached('interests', () =>
      this.prisma.interest.findMany({
        orderBy: { nameEn: 'asc' },
        select: { id: true, slug: true, nameEn: true, nameAr: true },
      }),
    );
    return rows.map((i) => ({
      id: i.id,
      slug: i.slug,
      name: lang === 'ar' ? (i.nameAr ?? i.nameEn) : i.nameEn,
    }));
  }

  private async cached<T>(name: string, load: () => Promise<T>): Promise<T> {
    const key = `refdata:${name}`;
    const hit = await this.cache.getJson<T>(key);
    if (hit) return hit;
    const value = await load();
    await this.cache.setJson(key, value, TTL_SECONDS);
    return value;
  }
}
