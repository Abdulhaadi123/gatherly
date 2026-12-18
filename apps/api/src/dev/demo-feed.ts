import type { PrismaClient } from '../generated/prisma/client.js';

/**
 * Development stack only: a few posts and plans by the demo host, so Home and Discover have
 * something to show. Run after `seedDemoCircles`, which creates the host.
 */
export async function seedDemoFeed(prisma: PrismaClient): Promise<void> {
  const host = await prisma.user.findUniqueOrThrow({
    where: { email: 'host@demo.local' },
    select: { id: true, cityId: true },
  });
  const cityId = host.cityId!;
  const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);
  const author = { authorId: host.id, cityId };

  await prisma.post.create({
    data: {
      ...author,
      body: 'Is there a quiet place to work from in the afternoons?',
      isAnonymous: true,
      createdAt: minutesAgo(190),
    },
  });
  await prisma.post.create({
    data: {
      ...author,
      body: 'Which day works best for the coding meetup?',
      createdAt: minutesAgo(95),
      poll: {
        create: {
          options: {
            create: ['Friday evening', 'Saturday morning', 'Sunday'].map((text, position) => ({
              text,
              position,
            })),
          },
        },
      },
    },
  });
  await prisma.post.create({
    data: {
      ...author,
      body: 'Just found a great chai spot near the old city. Who wants to go this week?',
      createdAt: minutesAgo(12),
    },
  });

  const expiresAt = new Date(Date.now() + 7 * 86_400_000);
  await prisma.plan.create({
    data: {
      ...author,
      activityKey: 'coffee',
      title: 'Chai after work',
      friendsOnly: false,
      areaText: 'Cantt',
      expiresAt,
    },
  });
  await prisma.plan.create({
    data: {
      ...author,
      activityKey: 'games',
      title: 'Board games at mine',
      friendsOnly: true,
      firstTimersWelcome: true,
      expiresAt,
    },
  });
}
