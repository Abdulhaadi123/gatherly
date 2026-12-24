import type { PrismaClient } from '../generated/prisma/client.js';
import { portraitPng, type Rgb } from './demo-png.js';
import type { DevStorage } from './dev-storage.js';

interface DemoPerson {
  name: string;
  gender: 'MALE' | 'FEMALE';
  born: string;
  city: string;
  bio: string;
  wall: Rgb;
  figure: Rgb;
  /** Has already liked the demo member, so "Liked you" has something to count. */
  likesMember?: boolean;
}

const PEOPLE: DemoPerson[] = [
  {
    name: 'Ayesha Noor',
    gender: 'FEMALE',
    born: '2002-03-14',
    city: 'Multan',
    bio: 'Design student. Ask me about posters and good chai.',
    wall: [201, 188, 246],
    figure: [74, 56, 132],
    likesMember: true,
  },
  {
    name: 'Usman Tariq',
    gender: 'MALE',
    born: '1999-09-02',
    city: 'Multan',
    bio: 'Weekend cricket, weekday code.',
    wall: [176, 222, 201],
    figure: [34, 96, 70],
  },
  {
    name: 'Zara Sheikh',
    gender: 'FEMALE',
    born: '2000-12-20',
    city: 'Multan',
    bio: 'Learning to cook. Bring patience.',
    wall: [255, 205, 180],
    figure: [150, 70, 48],
    likesMember: true,
  },
  {
    name: 'Hamza Ali',
    gender: 'MALE',
    born: '2001-06-30',
    city: 'Lahore',
    bio: 'Board games and street food.',
    wall: [187, 203, 255],
    figure: [44, 55, 120],
  },
];

/**
 * Development stack only: a few approved people with pictures for Meet, and pictures for the two
 * demo sign-ins so they can use it too.
 */
export async function seedDemoMeet(
  prisma: PrismaClient,
  storage: DevStorage,
  passwordHash: string,
) {
  const givePhoto = async (userId: string, wall: Rgb, figure: Rgb) => {
    const key = `users/${userId}/photos/demo.png`;
    storage.save(key, { bytes: portraitPng(wall, figure), contentType: 'image/png' });
    await prisma.userPhoto.create({
      data: { userId, key, position: 0, isMain: true, status: 'APPROVED' },
    });
  };

  const skills = await prisma.skill.findMany({ orderBy: { slug: 'asc' }, take: 16 });
  const member = await prisma.user.update({
    where: { email: 'member@demo.local' },
    data: { gender: 'MALE', dateOfBirth: new Date('2001-04-21') },
    select: { id: true },
  });
  const host = await prisma.user.update({
    where: { email: 'host@demo.local' },
    data: { gender: 'FEMALE', dateOfBirth: new Date('1998-01-09') },
    select: { id: true },
  });
  await givePhoto(member.id, [236, 232, 251], [107, 79, 216]);
  await givePhoto(host.id, [223, 243, 233], [46, 158, 107]);

  for (const [index, demo] of PEOPLE.entries()) {
    const email = `${demo.name.split(' ')[0]!.toLowerCase()}@demo.local`;
    const city = await prisma.city.findFirstOrThrow({ where: { name: demo.city } });
    const mine = skills.slice(index * 4, index * 4 + 4);
    const user = await prisma.user.create({
      data: {
        email,
        displayName: demo.name,
        bio: demo.bio,
        gender: demo.gender,
        dateOfBirth: new Date(demo.born),
        cityId: city.id,
        status: 'ACTIVE',
        approvedAt: new Date(),
        onboardingCompletedAt: new Date(),
        emailVerifiedAt: new Date(),
        // Newest first in the deck, in the order written here.
        lastActiveAt: new Date(Date.now() - index * 60_000),
        settings: { create: {} },
        authIdentities: { create: { provider: 'EMAIL', providerUserId: email, passwordHash } },
        skills: {
          create: mine.map((skill, i) => ({ skillId: skill.id, kind: i < 2 ? 'TEACH' : 'LEARN' })),
        },
      },
      select: { id: true },
    });
    await givePhoto(user.id, demo.wall, demo.figure);
    if (demo.likesMember)
      await prisma.meetSwipe.create({
        data: { swiperId: user.id, targetId: member.id, direction: 'LIKE' },
      });
  }
}
