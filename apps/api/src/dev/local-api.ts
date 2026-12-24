import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../app.module.js';
import { configureApp, setupSwagger } from '../bootstrap.js';
import { PinoNestLogger, createLogger } from '../common/logging/logger.js';
import { loadEnv } from '../config/env.schema.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { Mailer } from '../infrastructure/mail/mailer.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { REDIS } from '../infrastructure/redis/redis.module.js';
import { ObjectStorage } from '../infrastructure/storage/object-storage.js';
import { type DevStorage, registerDevStorageRoutes } from './dev-storage.js';
import { FakeRedis } from './fake-redis.js';

interface Outside {
  storage: DevStorage;
  mailer: Pick<Mailer, 'send'>;
  /** Left out: the API opens its own connections to DATABASE_URL. */
  prisma?: PrismaClient;
}

/** The whole API as it really runs, with everything outside it (Redis, email, files) played by us. */
export async function startLocalApi(port: number, outside: Outside) {
  let testing = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(REDIS)
    .useValue(new FakeRedis())
    .overrideProvider(ObjectStorage)
    .useValue(outside.storage)
    .overrideProvider(Mailer)
    .useValue(outside.mailer);
  if (outside.prisma) testing = testing.overrideProvider(PrismaService).useValue(outside.prisma);
  const moduleRef = await testing.compile();

  const env = loadEnv();
  const logger = createLogger({ ...env, LOG_LEVEL: 'warn' });
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  // Before the app starts: routes added later would sit behind Nest's "not found" handler.
  registerDevStorageRoutes(app.getHttpAdapter().getInstance(), outside.storage);
  app.useLogger(new PinoNestLogger(logger));
  configureApp(app, env, logger);
  setupSwagger(app, env);
  await app.listen(port, '0.0.0.0');
  return app;
}
