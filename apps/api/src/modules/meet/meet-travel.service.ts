import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { MeetStatus, TravelCities } from './meet.schemas.js';

export const TRIAL_MS = 86_400_000;
const RANK_TTL_SECONDS = 600;
const POPULAR = 3;

export interface TravelState {
  /** The other city being browsed, or null when at home. */
  travel: MeetStatus['travel'];
  /** The one free day has not been used yet. */
  trialAvailable: boolean;
}

/** Travel Mode: browse Meet in another city of the same country. Premium, after one free day. */
@Injectable()
export class MeetTravelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async state(userId: string, premium: boolean, lang: 'en' | 'ar'): Promise<TravelState> {
    const row = await this.prisma.meetTravel.findUnique({
      where: { userId },
      select: {
        trialStartedAt: true,
        city: { select: { id: true, name: true, nameAr: true, isActive: true } },
      },
    });
    const trialAvailable = !row?.trialStartedAt;
    const trialEnds = row?.trialStartedAt
      ? new Date(row.trialStartedAt.getTime() + TRIAL_MS)
      : null;
    const city = row?.city;
    const running = premium || (trialEnds !== null && trialEnds.getTime() > Date.now());
    if (!city?.isActive || !running) return { travel: null, trialAvailable };
    return {
      travel: {
        cityId: city.id,
        city: lang === 'ar' ? (city.nameAr ?? city.name) : city.name,
        endsAt: premium ? null : trialEnds!.toISOString(),
      },
      trialAvailable,
    };
  }

  /** The other cities of my country, the busiest first. */
  async cities(userId: string, lang: 'en' | 'ar'): Promise<TravelCities> {
    const home = await this.homeCity(userId);
    const cities = await this.prisma.city.findMany({
      where: { country: home.country, isActive: true },
      select: { id: true, name: true, nameAr: true },
      orderBy: { name: 'asc' },
    });
    const people = await this.peoplePerCity(
      home.country,
      cities.map((c) => c.id),
    );
    return {
      items: cities
        .sort((a, b) => (people[b.id] ?? 0) - (people[a.id] ?? 0))
        .filter((c) => c.id !== home.id)
        .map((c, i) => ({
          id: c.id,
          name: lang === 'ar' ? (c.nameAr ?? c.name) : c.name,
          popular: i < POPULAR,
        })),
    };
  }

  /** Go to a city, or back home with null. */
  async choose(userId: string, cityId: string | null, premium: boolean): Promise<void> {
    const home = await this.homeCity(userId);
    if (cityId === null || cityId === home.id) {
      await this.prisma.meetTravel.updateMany({ where: { userId }, data: { cityId: null } });
      return;
    }
    const known = await this.prisma.city.count({
      where: { id: cityId, isActive: true, country: home.country },
    });
    if (!known)
      throw new NotFoundException({
        code: 'unknown_city',
        message: 'Choose a city in your country.',
      });
    const row = await this.prisma.meetTravel.findUnique({
      where: { userId },
      select: { trialStartedAt: true },
    });
    let trialStartedAt: Date | undefined;
    if (!premium) {
      if (!row?.trialStartedAt) trialStartedAt = new Date();
      else if (Date.now() - row.trialStartedAt.getTime() >= TRIAL_MS)
        throw new ForbiddenException({
          code: 'travel_needs_premium',
          message: 'Your free day of Travel Mode is over.',
        });
    }
    await this.prisma.meetTravel.upsert({
      where: { userId },
      create: { userId, cityId, trialStartedAt },
      update: { cityId, trialStartedAt },
    });
  }

  private async homeCity(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { city: { select: { id: true, country: true } } },
    });
    if (!user.city)
      throw new ForbiddenException({ code: 'city_required', message: 'Choose your city first.' });
    return user.city;
  }

  /** Counting a country's people on every opening of the list would be waste: ten minutes is fine. */
  private peoplePerCity(country: string, ids: string[]): Promise<Record<string, number>> {
    return this.cache.remember(`meet:city-people:${country}`, RANK_TTL_SECONDS, async () => {
      const rows = await this.prisma.user.groupBy({
        by: ['cityId'],
        where: { cityId: { in: ids }, status: 'ACTIVE' },
        _count: { _all: true },
      });
      return Object.fromEntries(rows.map((r) => [r.cityId!, r._count._all]));
    });
  }
}
