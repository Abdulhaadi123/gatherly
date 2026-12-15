import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp, setupSwagger } from './bootstrap.js';
import { PinoNestLogger, createLogger } from './common/logging/logger.js';
import { loadEnv } from './config/env.schema.js';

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
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'API listening');
}

await bootstrap();
