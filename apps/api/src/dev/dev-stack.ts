/**
 * A complete API for local development with NOTHING to install: Postgres runs inside this process
 * (PGlite), Redis is an in-memory fake, emails are printed to this console, photos are kept in memory.
 * Data disappears when it stops. Not for production, and never imported by the real server.
 *
 *   pnpm dev:stack          then open the admin panel at http://localhost:3001
 *
 * Admin sign-in:  admin@gatherly.local  /  dev-admin-Password-1   (two-factor is set up on first sign-in)
 */
process.env.NODE_ENV = 'development';
process.env.DATABASE_URL ??= 'postgresql://dev:dev@localhost:5432/dev'; // replaced below
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET ??= 'dev-only-access-secret-0123456789abcdef0123';
process.env.JWT_ADMIN_SECRET ??= 'dev-only-admin-secret-0123456789abcdef01234';
process.env.ENCRYPTION_KEY ??= 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';
process.env.ARGON2_MEMORY_KIB ??= '4096';
process.env.ARGON2_TIME_COST ??= '1';
process.env.THROTTLE_LIMIT ??= '100000';
process.env.CORS_ORIGINS ??= 'http://localhost:3001';
process.env.TRUST_PROXY ??= '0';

const { hash } = await import('@node-rs/argon2');
const { PrismaPg } = await import('@prisma/adapter-pg');
const { Test } = await import('@nestjs/testing');
const { AppModule } = await import('../app.module.js');
const { configureApp, setupSwagger } = await import('../bootstrap.js');
const { createLogger, PinoNestLogger } = await import('../common/logging/logger.js');
const { loadEnv } = await import('../config/env.schema.js');
const { PrismaClient } = await import('../generated/prisma/client.js');
const { PrismaService } = await import('../infrastructure/prisma/prisma.service.js');
const { REDIS } = await import('../infrastructure/redis/redis.module.js');
const { Mailer } = await import('../infrastructure/mail/mailer.js');
const { seedReferenceData } = await import('../seed/seed.js');
const { ObjectStorage } = await import('../infrastructure/storage/object-storage.js');
const { DevStorage, devPublicUrl, registerDevStorageRoutes } = await import('./dev-storage.js');
const { FakeRedis } = await import('./fake-redis.js');
const { startInProcessDatabase } = await import('./in-process-database.js');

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
const { seedDemoCircles } = await import('./demo-circles.js');
await seedDemoCircles(prisma, devStorage, demoHash);
const { seedDemoFeed } = await import('./demo-feed.js');
await seedDemoFeed(prisma);

const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(PrismaService)
  .useValue(prisma)
  .overrideProvider(REDIS)
  .useValue(new FakeRedis())
  // Photos really upload and come back (kept in memory), so the phone's photo step works end to end.
  .overrideProvider(ObjectStorage)
  .useValue(devStorage)
  // Print emails (verification codes!) so signing up works without a mail server.
  .overrideProvider(Mailer)
  .useValue({
    async send(message: { to: string; subject: string; text: string }) {
      console.log(
        `\n📧 To: ${message.to}\n   Subject: ${message.subject}\n   ${message.text.replaceAll('\n', '\n   ')}\n`,
      );
    },
  })
  .compile();

const env = loadEnv();
const logger = createLogger({ ...env, LOG_LEVEL: 'warn' });
const app =
  moduleRef.createNestApplication<import('@nestjs/platform-express').NestExpressApplication>();
// Before the app starts: routes added later would sit behind Nest's "not found" handler.
registerDevStorageRoutes(app.getHttpAdapter().getInstance(), devStorage);
app.useLogger(new PinoNestLogger(logger));
configureApp(app, env, logger);
setupSwagger(app, env);
await app.listen(PORT, '0.0.0.0');

console.log(`
Gatherly dev stack is running (nothing is saved when it stops).

  API            http://localhost:${PORT}        docs: http://localhost:${PORT}/docs
  Admin sign-in  ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}   (then set up two-factor)
  Demo people    sara@demo.local, bilal@demo.local, hira@demo.local  (same password), waiting for approval
  Demo circles   five live circles in Multan and Lahore (owner: host@demo.local)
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
