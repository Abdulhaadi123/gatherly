import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RegistrationsService } from '../src/modules/events/registrations.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestContext, createTestContext } from './support/test-app.js';

/**
 * The worst realistic moment from docs/SCALABILITY.md: hundreds of people asking for a seat at one
 * event at once. Exactly the seats that exist are given out, and everyone else is told it is full.
 * They queue for the one connection of this small database as long as it takes; what a real one does
 * in time is measured on staging.
 */
let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
});
afterAll(async () => {
  await ctx.close();
});

describe('a rush for the last seats', () => {
  it('gives out exactly the seats there are to 500 people asking together', async () => {
    const PEOPLE = 500;
    const SEATS = 100;
    const city = await ctx.prisma.city.findFirstOrThrow({ select: { id: true } });
    const people = await ctx.prisma.user.createManyAndReturn({
      data: Array.from({ length: PEOPLE }, (_, i) => ({
        email: `rush-${i}@example.com`,
        displayName: `Rush ${i}`,
        status: 'ACTIVE' as const,
        cityId: city.id,
      })),
      select: { id: true },
    });
    const startsAt = new Date(Date.now() + 48 * 3_600_000);
    const event = await ctx.prisma.event.create({
      data: {
        title: 'Rush hour',
        description: 'Everyone wants to come.',
        category: 'SOCIAL',
        coverKey: 'covers/test.jpg',
        areaText: 'Gulgasht',
        venueText: 'Gate 2',
        cityId: city.id,
        hostId: people[0]!.id,
        capacity: SEATS,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 7_200_000),
        status: 'PUBLISHED',
      },
      select: { id: true },
    });

    const service = ctx.app.get(RegistrationsService);
    // The host does not take a seat at their own event.
    const results = await Promise.allSettled(
      people.slice(1).map((person) => service.register(person.id, event.id)),
    );

    const failures = results.flatMap((r) =>
      r.status === 'rejected'
        ? [String((r.reason as { response?: { code?: string } }).response?.code ?? r.reason)]
        : [],
    );
    expect([...new Set(failures)]).toEqual(['event_full']);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(SEATS);
    expect(
      await ctx.prisma.registration.count({ where: { eventId: event.id, status: 'CONFIRMED' } }),
    ).toBe(SEATS);
    const after = await ctx.prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      select: { attendeeCount: true },
    });
    expect(after.attendeeCount).toBe(SEATS);
  }, 120_000);
});
