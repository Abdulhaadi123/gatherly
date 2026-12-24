import type { PrismaClient } from '../generated/prisma/client.js';
import { solidPng } from './demo-png.js';
import type { DevStorage } from './dev-storage.js';

const DEMO: Array<{
  name: string;
  description: string;
  category:
    'TECHNOLOGY' | 'SPORTS_FITNESS' | 'ARTS_CULTURE' | 'FOOD_COOKING' | 'GAMING' | 'HOBBIES';
  city: string;
  members: number;
  requiresApproval?: boolean;
  colour: [number, number, number];
}> = [
  {
    name: 'Multan Coders',
    description: 'Developers and learners who meet to build small projects together.',
    category: 'TECHNOLOGY',
    city: 'Multan',
    members: 14,
    colour: [107, 79, 216],
  },
  {
    name: 'Weekend Cricket',
    description: 'Casual matches every Saturday morning. All levels welcome.',
    category: 'SPORTS_FITNESS',
    city: 'Multan',
    members: 9,
    colour: [46, 158, 107],
  },
  {
    name: 'Sketch and Chai',
    description: 'Bring a notebook, draw what you see, and share a cup of tea.',
    category: 'ARTS_CULTURE',
    city: 'Multan',
    members: 5,
    requiresApproval: true,
    colour: [217, 119, 87],
  },
  {
    name: 'Board Game Night',
    description: 'Strategy games, party games and snacks, once a week.',
    category: 'GAMING',
    city: 'Lahore',
    members: 21,
    colour: [162, 177, 255],
  },
  {
    name: 'Street Food Trail',
    description: 'We try a new street food spot together every two weeks.',
    category: 'FOOD_COOKING',
    city: 'Lahore',
    members: 12,
    colour: [255, 177, 208],
  },
];

/**
 * Development stack only: a host, a member who has joined nothing, and a handful of live circles in two cities, so Discover has
 * something to show without going through admin approval first.
 */
export async function seedDemoCircles(
  prisma: PrismaClient,
  storage: DevStorage,
  passwordHash: string,
) {
  const host = await prisma.user.create({
    data: {
      email: 'host@demo.local',
      displayName: 'Demo Host',
      status: 'ACTIVE',
      approvedAt: new Date(),
      onboardingCompletedAt: new Date(),
      emailVerifiedAt: new Date(),
      cityId: (await prisma.city.findFirstOrThrow({ where: { name: 'Multan' } })).id,
      settings: { create: {} },
      badges: { create: [{ kind: 'MODERATOR' }, { kind: 'FOUNDING_MEMBER' }] },
      authIdentities: {
        create: { provider: 'EMAIL', providerUserId: 'host@demo.local', passwordHash },
      },
    },
  });

  // A second, approved person who has joined nothing yet and is a connection of the host: the one to
  // sign in as to try joining, requesting and inviting.
  const member = await prisma.user.create({
    data: {
      email: 'member@demo.local',
      displayName: 'Demo Member',
      status: 'ACTIVE',
      approvedAt: new Date(),
      onboardingCompletedAt: new Date(),
      emailVerifiedAt: new Date(),
      cityId: host.cityId,
      settings: { create: {} },
      badges: { create: { kind: 'FOUNDING_MEMBER' } },
      authIdentities: {
        create: { provider: 'EMAIL', providerUserId: 'member@demo.local', passwordHash },
      },
    },
  });
  await prisma.connection.create({
    data: {
      requesterId: host.id,
      addresseeId: member.id,
      status: 'ACCEPTED',
      respondedAt: new Date(),
    },
  });

  for (const [index, demo] of DEMO.entries()) {
    const city = await prisma.city.findFirstOrThrow({ where: { name: demo.city } });
    const coverKey = `users/${host.id}/circle-covers/demo-${index}.png`;
    storage.save(coverKey, { bytes: solidPng(demo.colour), contentType: 'image/png' });
    await prisma.community.create({
      data: {
        name: demo.name,
        description: demo.description,
        category: demo.category,
        coverKey,
        showCreator: true,
        requiresApproval: demo.requiresApproval ?? false,
        status: 'APPROVED',
        approvedAt: new Date(),
        cityId: city.id,
        createdById: host.id,
        memberCount: demo.members,
        members: { create: { userId: host.id, role: 'OWNER', status: 'ACTIVE' } },
      },
    });
  }
}
