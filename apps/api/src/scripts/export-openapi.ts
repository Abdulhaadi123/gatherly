/**
 * Writes the API contract to packages/api-client/openapi.json.
 * Run through `pnpm gen:api` (builds first). Needs no database or Redis.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Placeholders: connections open lazily, so nothing is ever contacted.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://openapi:openapi@localhost:5432/openapi';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET ??= 'openapi-export-access-secret-0123456789abcdef';
process.env.JWT_ADMIN_SECRET ??= 'openapi-export-admin-secret-0123456789abcdef';
process.env.ENCRYPTION_KEY ??= 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';

const { NestFactory } = await import('@nestjs/core');
const { AppModule } = await import('../app.module.js');
const { buildOpenApiDocument, configureApp } = await import('../bootstrap.js');
const { createLogger } = await import('../common/logging/logger.js');
const { loadEnv } = await import('../config/env.schema.js');

const env = loadEnv();
const app = await NestFactory.create<import('@nestjs/platform-express').NestExpressApplication>(
  AppModule,
  { logger: false },
);
// Same setup as production, so URL versioning (/v1) appears in the contract.
configureApp(app, env, createLogger(env));
await app.init();

const document = buildOpenApiDocument(app);
const target = resolve(import.meta.dirname, '../../../../packages/api-client/openapi.json');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(document, null, 2)}\n`);

await app.close();
console.log(`OpenAPI written to ${target}`);
