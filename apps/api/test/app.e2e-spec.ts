import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { pino } from 'pino';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';
import { loadEnv } from '../src/config/env.schema.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { REDIS } from '../src/redis/redis.module.js';

/**
 * Boots the real application (same configureApp as production) with the
 * database and Redis replaced by fakes, so it runs anywhere, even without Docker.
 */
const prisma = { $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]), $disconnect: vi.fn() };
const redis = { ping: vi.fn().mockResolvedValue('PONG'), disconnect: vi.fn(), status: 'wait' };

async function createTestApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(prisma)
    .overrideProvider(REDIS)
    .useValue(redis)
    .compile();

  const instance = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(instance, loadEnv(), pino({ level: 'silent' }));
  await instance.init();
  return instance;
}

describe('API (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    redis.ping.mockResolvedValue('PONG');
  });

  describe('health', () => {
    it('liveness never touches dependencies', async () => {
      prisma.$queryRaw.mockClear();
      const res = await request(app.getHttpServer()).get('/health/live').expect(200);
      expect(res.body.status).toBe('ok');
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });

    it('readiness is ok when database and Redis answer', async () => {
      const res = await request(app.getHttpServer()).get('/health/ready').expect(200);
      expect(res.body.status).toBe('ok');
      expect(Object.keys(res.body.info)).toEqual(expect.arrayContaining(['database', 'redis']));
    });

    it('readiness returns 503 when the database is down', async () => {
      prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));
      const res = await request(app.getHttpServer()).get('/health/ready').expect(503);
      expect(res.body.status).toBe('error');
      // The body says which dependency failed.
      expect(res.body.error.database.status).toBe('down');
      expect(res.body.info.redis.status).toBe('up');
    });

    it('readiness returns 503 when Redis is down', async () => {
      redis.ping.mockRejectedValue(new Error('ECONNREFUSED'));
      await request(app.getHttpServer()).get('/health/ready').expect(503);
    });
  });

  describe('meta', () => {
    it('serves app config under /v1 with a cache header', async () => {
      const res = await request(app.getHttpServer()).get('/v1/meta/app-config').expect(200);
      expect(res.body).toMatchObject({
        apiVersion: '1',
        minSupportedAppVersion: '1.2.0',
        defaultLanguage: 'en',
      });
      expect(res.body.languages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: 'ar', rtl: true }),
          expect.objectContaining({ code: 'en', rtl: false }),
        ]),
      );
      expect(res.headers['cache-control']).toBe('public, max-age=300');
    });

    it('is only served under the /v1 prefix', async () => {
      await request(app.getHttpServer()).get('/meta/app-config').expect(404);
    });
  });

  describe('cross-cutting behaviour', () => {
    it('returns the standard error envelope with a request id', async () => {
      const res = await request(app.getHttpServer()).get('/v1/nope').expect(404);
      expect(res.body.error).toMatchObject({ code: 'not_found' });
      expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
    });

    it('echoes a well-formed incoming request id and replaces a hostile one', async () => {
      const good = await request(app.getHttpServer())
        .get('/health/live')
        .set('x-request-id', 'client-req-12345')
        .expect(200);
      expect(good.headers['x-request-id']).toBe('client-req-12345');

      const bad = await request(app.getHttpServer())
        .get('/health/live')
        .set('x-request-id', '<script>alert(1)</script>')
        .expect(200);
      expect(bad.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('sets security headers and hides the framework', async () => {
      const res = await request(app.getHttpServer()).get('/health/live');
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['strict-transport-security']).toBeDefined();
    });
  });
});

describe('rate limiting (e2e)', () => {
  it('allows THROTTLE_LIMIT requests, then answers 429 in the standard envelope', async () => {
    // Own app instance: counters start from zero (THROTTLE_LIMIT=5 in the test env).
    const app = await createTestApp();
    try {
      const server = app.getHttpServer();
      const statuses: number[] = [];
      for (let i = 0; i < 8; i += 1) {
        statuses.push((await request(server).get('/v1/meta/app-config')).status);
      }
      expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
      expect(statuses.slice(5)).toEqual([429, 429, 429]);

      const blocked = await request(server).get('/v1/meta/app-config').expect(429);
      expect(blocked.body.error.code).toBe('rate_limited');

      // Health probes are exempt, or a busy load balancer would lock itself out.
      await request(server).get('/health/live').expect(200);
    } finally {
      await app.close();
    }
  });
});
