/**
 * A complete API for local development with NOTHING to install: Postgres runs inside this process
 * (PGlite), Redis is an in-memory fake, emails are printed to this console, photos are kept in memory.
 * Data disappears when it stops. Not for production, and never imported by the real server.
 *
 *   pnpm dev:stack          then open the admin panel at http://localhost:3001
 *
 * Admin sign-in:  admin@gatherly.local  /  dev-admin-Password-1   (two-factor is set up on first sign-in)
 */
import './dev-env.js';
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { GamesNightService } from '../modules/events/games-night.service.js';
import { LoungeService } from '../modules/lounge/lounge.service.js';
import { seedReferenceData } from '../seed/seed.js';
import { seedDemoCircles } from './demo-circles.js';
import { seedDemoFeed } from './demo-feed.js';
import { seedDemoMeet } from './demo-meet.js';
import { DevStorage, devPublicUrl } from './dev-storage.js';
import { startInProcessDatabase } from './in-process-database.js';
import { startLocalApi } from './local-api.js';

const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@gatherly.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'dev-admin-Password-1';
const PORT = Number(process.env.PORT ?? 3000);

const db = await startInProcessDatabase();
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: db.url, max: 1 }) });
await seedReferenceData(prisma);

await prisma.adminUser.create({
  data: {
    email: ADMIN_EMAIL,
    displayName: 'Dev Admin',
    role: 'SUPER_ADMIN',
    passwordHash: await hash(ADMIN_PASSWORD, { memoryCost: 4096, timeCost: 1, parallelism: 1 }),
  },
});

// A few people waiting for approval so the admin queue is not empty. Their password is the admin's.
const cityId = (await prisma.city.findFirstOrThrow({ where: { name: 'Multan' } })).id;
const demoHash = await hash(ADMIN_PASSWORD, { memoryCost: 4096, timeCost: 1, parallelism: 1 });
for (const [name, bio] of [
  ['Sara Ahmed', 'Coffee, board games and long walks.'],
  ['Bilal Khan', 'I teach guitar and want to learn photography.'],
  ['Hira Malik', 'New in town, looking for a book club.'],
] as const) {
  const email = `${name.split(' ')[0]!.toLowerCase()}@demo.local`;
  await prisma.user.create({
    data: {
      email,
      displayName: name,
      bio,
      cityId,
      profileCompletion: 40,
      emailVerifiedAt: new Date(),
      settings: { create: {} },
      authIdentities: {
        create: { provider: 'EMAIL', providerUserId: email, passwordHash: demoHash },
      },
    },
  });
}

const devStorage = new DevStorage(devPublicUrl(PORT));
await seedDemoCircles(prisma, devStorage, demoHash);
await seedDemoFeed(prisma);
await seedDemoMeet(prisma, devStorage, demoHash);

const app = await startLocalApi(PORT, {
  prisma,
  // Photos really upload and come back, so the phone's photo step works end to end.
  storage: devStorage,
  // Print emails (verification codes!) so signing up works without a mail server.
  mailer: {
    async send(message) {
      console.log(
        `\n📧 To: ${message.to}\n   Subject: ${message.subject}\n   ${message.text.replaceAll('\n', '\n   ')}\n`,
      );
    },
  },
});

// Everybody into the Lounge of their city, and the weekly evening, which otherwise waits until enough
// people live there.
await app.get(LoungeService).keep();
await app.get(GamesNightService).plan(new Date(), 1);

console.log(`
Gatherly dev stack is running (nothing is saved when it stops).

  API            http://localhost:${PORT}        docs: http://localhost:${PORT}/docs
  Admin sign-in  ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}   (then set up two-factor)
  Demo people    sara@demo.local, bilal@demo.local, hira@demo.local  (same password), waiting for approval
  Demo circles   five live circles in Multan and Lahore (owner: host@demo.local)
  Demo Meet      ayesha, usman, zara, hamza @demo.local; two of them like the member
  Try the app as member@demo.local (approved, joined nothing; same password)
  Mobile app     set EXPO_PUBLIC_API_URL to this machine, e.g. http://10.0.2.2:${PORT} on the Android emulator
`);

const shutdown = async () => {
  await app.close();
  await prisma.$disconnect();
  await db.stop();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
