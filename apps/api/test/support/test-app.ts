import { PrismaPg } from '@prisma/adapter-pg';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { pino } from 'pino';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/bootstrap.js';
import { loadEnv } from '../../src/config/env.schema.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { FaceReader } from '../../src/infrastructure/faces/face-reader.js';
import { LogMailer } from '../../src/infrastructure/mail/log.mailer.js';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { PageReader } from '../../src/modules/posts/links/page-reader.js';
import { REDIS } from '../../src/infrastructure/redis/redis.module.js';
import { MemoryStorage } from '../../src/infrastructure/storage/memory.storage.js';
import { FakeRedis } from '../../src/dev/fake-redis.js';
import {
  type InProcessDatabase,
  startInProcessDatabase,
} from '../../src/dev/in-process-database.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
export type HttpClient = Record<
  Method,
  (url: string) => ReturnType<ReturnType<typeof request>['get']>
>;

let nextHost = 1;
const randomIp = () => `10.${(nextHost >> 16) & 255}.${(nextHost >> 8) & 255}.${nextHost++ & 255}`;

export interface TestContext {
  app: NestExpressApplication;
  prisma: PrismaClient;
  redis: FakeRedis;
  /** The internet as posts with a link see it: address → HTML. */
  webPages: Map<string, string>;
  mailer: LogMailer;
  storage: MemoryStorage;
  db: InProcessDatabase;
  /**
   * supertest against the running app. Every request comes from a different (fake) client IP so the
   * per-route rate limits do not interfere between tests; pass `ip` to simulate one client repeatedly.
   */
  http(ip?: string): HttpClient;
  /** Runs `work` and returns how many database queries it caused (for "no N+1" checks). */
  countQueries(work: () => Promise<unknown>): Promise<number>;
  close(): Promise<void>;
}

/**
 * The real application, wired exactly like production (same `configureApp`, same modules, real
 * Prisma over the Postgres wire protocol), with only the outside world faked: Redis, email, file storage,
 * and the reader of faces.
 */
export async function createTestContext(): Promise<TestContext> {
  const env = loadEnv();
  const db = await startInProcessDatabase();
  const prisma = new PrismaClient({
    // One connection: the in-process Postgres (PGlite) mixes up prepared statements when several connections
    adapter:
      // talk at once. Requests still run concurrently in the app; their queries just take turns.
      new PrismaPg({ connectionString: db.url, max: 1 }),
    log: [{ emit: 'event', level: 'query' }],
    transactionOptions: { maxWait: env.DATABASE_WAIT_MS },
  });
  let queryCount = 0;
  prisma.$on('query', () => {
    queryCount++;
  });
  const redis = new FakeRedis();
  const webPages = new Map<string, string>();

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(prisma)
    .overrideProvider(REDIS)
    .useValue(redis)
    .overrideProvider(PageReader)
    .useValue({ read: async (url: string) => webPages.get(url) ?? null })
    // A test "picture" is a list of the faces in it.
    .overrideProvider(FaceReader)
    .useValue({ read: async (picture: Buffer) => JSON.parse(picture.toString('utf8')) })
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app, env, pino({ level: 'silent' }));
  await app.init();

  return {
    app,
    prisma,
    redis,
    webPages,
    mailer: app.get(LogMailer),
    storage: app.get(MemoryStorage),
    db,
    http: (ip) => {
      const server = request(app.getHttpServer());
      const make = (method: Method) => (url: string) =>
        server[method](url).set('X-Forwarded-For', ip ?? randomIp());
      return {
        get: make('get'),
        post: make('post'),
        put: make('put'),
        patch: make('patch'),
        delete: make('delete'),
      };
    },
    async countQueries(work) {
      const before = queryCount;
      await work();
      return queryCount - before;
    },
    async close() {
      await app.close();
      await prisma.$disconnect();
      await db.stop();
    },
  };
}
