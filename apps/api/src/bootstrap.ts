import { VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { createValidationPipe } from './common/pipes/validation.pipe.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { shedLoad } from './common/http/shed-load.js';
import { createHttpLogger } from './common/logging/logger.js';
import { type Env, isSwaggerEnabled } from './config/env.schema.js';
import { httpMetrics } from './infrastructure/metrics/http-metrics.js';
import { MetricsRegistry } from './infrastructure/metrics/registry.js';

/**
 * Everything that makes the app behave like production. Shared by main.ts,
 * the end-to-end tests and the OpenAPI exporter, so they never drift apart.
 */
export function configureApp(app: NestExpressApplication, env: Env, logger: Logger): void {
  // Behind a load balancer: use the real client IP (rate limits, logs).
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(httpMetrics(app.get(MetricsRegistry)));
  app.use(shedLoad(env.MAX_OPEN_REQUESTS, app.get(MetricsRegistry), logger));
  app.use(createHttpLogger(logger));
  // JSON API: a Content-Security-Policy adds nothing, the other helmet headers stay on.
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(compression());

  app.enableCors({
    origin: env.CORS_ORIGINS.length > 0 ? env.CORS_ORIGINS : false,
    credentials: true,
    maxAge: 600,
  });

  // /v1/... Breaking changes ship as /v2 while old apps keep working on /v1.
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(createValidationPipe());
  app.enableShutdownHooks();
}

export function buildOpenApiDocument(app: NestExpressApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Gatherly API')
    .setDescription('Backend for the Gatherly mobile app and admin panel.')
    .setVersion('1')
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, config);
}

export function setupSwagger(app: NestExpressApplication, env: Env): void {
  if (!isSwaggerEnabled(env)) return;
  SwaggerModule.setup('docs', app, buildOpenApiDocument(app), {
    jsonDocumentUrl: 'docs/openapi.json',
  });
}
