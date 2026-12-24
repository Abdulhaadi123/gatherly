import type { Server } from 'node:http';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp, setupSwagger } from './bootstrap.js';
import { PinoNestLogger, createLogger } from './common/logging/logger.js';
import { loadEnv } from './config/env.schema.js';

const LOAD_BALANCER_IDLE_MS = 60_000;

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const logger = createLogger(env);

  // A crash must be loud and structured, then let the orchestrator restart us.
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'Unhandled promise rejection');
    process.exit(1);
  });
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught exception');
    process.exit(1);
  });

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(new PinoNestLogger(logger));

  configureApp(app, env, logger);
  setupSwagger(app, env);

  await app.listen(env.PORT, '0.0.0.0');
  // A load balancer keeps idle connections for 60 seconds. If this side let go first, a request sent
  // at that moment would fail with a 502 for no reason, now and then, under any load.
  const server = app.getHttpServer() as Server;
  server.keepAliveTimeout = LOAD_BALANCER_IDLE_MS + 5_000;
  server.headersTimeout = LOAD_BALANCER_IDLE_MS + 10_000;
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'API listening');
}

await bootstrap();
