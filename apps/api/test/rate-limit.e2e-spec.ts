import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { SignJWT } from 'jose';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// The limit is read when the configuration module loads, so set it before importing the app.
process.env.THROTTLE_LIMIT = '5';

describe('rate limiting (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const { AppModule } = await import('../src/app.module.js');
    const { configureApp } = await import('../src/bootstrap.js');
    const { loadEnv } = await import('../src/config/env.schema.js');
    const { PrismaService } = await import('../src/infrastructure/prisma/prisma.service.js');
    const { REDIS } = await import('../src/infrastructure/redis/redis.module.js');
    const { FakeRedis } = await import('../src/dev/fake-redis.js');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $disconnect: vi.fn() })
      .overrideProvider(REDIS)
      .useValue(new FakeRedis())
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app, loadEnv(), pino({ level: 'silent' }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows THROTTLE_LIMIT requests, then answers 429 in the standard envelope', async () => {
    const server = app.getHttpServer();
    const statuses: number[] = [];
    for (let i = 0; i < 8; i += 1) {
      statuses.push((await request(server).get('/v1/meta/app-config')).status);
    }
    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses.slice(5)).toEqual([429, 429, 429]);

    const blocked = await request(server).get('/v1/meta/app-config').expect(429);
    expect(blocked.body.error.code).toBe('rate_limited');

    // Someone signed in is counted as themselves, even behind the same busy address.
    const token = (userId: string) =>
      new SignJWT({ sid: randomUUID() })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setIssuer('gatherly-api')
        .setAudience('gatherly-app')
        .setExpirationTime('5m')
        .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET!));
    const as = async (bearer: string) =>
      (await request(server).get('/v1/meta/app-config').set('Authorization', `Bearer ${bearer}`))
        .status;
    const busy = await token(randomUUID());
    for (let i = 0; i < 5; i += 1) expect(await as(busy)).toBe(200);
    expect(await as(busy)).toBe(429);
    expect(await as(await token(randomUUID()))).toBe(200);
    // A made-up token buys nothing.
    expect(await as('not-a-real-token')).toBe(429);

    // Health probes are exempt, or a busy load balancer would lock itself out.
    await request(server).get('/health/live').expect(200);
  });
});
