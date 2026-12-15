import { z } from 'zod';

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const csv = z.string().transform((v) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

/**
 * Every environment variable the API reads. The process refuses to start when
 * one is missing or malformed, so a bad deploy fails fast instead of at 3 am.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_NAME: z.string().min(1).default('gatherly-api'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  // Postgres. Pool size is per process: total connections = pool * instances.
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL must start with postgres:// or postgresql://'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),

  // Redis: cache, rate limits, sockets and queues.
  REDIS_URL: z.string().regex(/^rediss?:\/\//, 'REDIS_URL must start with redis:// or rediss://'),

  // Browser origins allowed to call the API (admin panel). Mobile apps send no Origin.
  CORS_ORIGINS: csv.default([]),

  // Number of reverse proxies in front of the API (load balancer = 1).
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(1),

  // Rate limiting. "redis" is required when more than one instance runs.
  THROTTLE_STORAGE: z.enum(['memory', 'redis']).default('memory'),
  THROTTLE_TTL_MS: z.coerce.number().int().min(1000).default(60_000),
  THROTTLE_LIMIT: z.coerce.number().int().min(1).default(120),

  // /docs (Swagger UI). Off by default in production.
  SWAGGER_ENABLED: bool.optional(),

  // Mobile force-update gate, served by GET /v1/meta/app-config.
  APP_MIN_SUPPORTED_VERSION: z
    .string()
    .regex(/^\d+\.\d+\.\d+$/, 'must look like 1.2.3')
    .default('0.0.0'),
});

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule. Throws a readable error listing every bad variable. */
export function loadEnv(raw: Record<string, unknown> = process.env): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const lines = parsed.error.issues.map(
      (i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`,
    );
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return parsed.data;
}

export function isSwaggerEnabled(env: Env): boolean {
  return env.SWAGGER_ENABLED ?? env.NODE_ENV !== 'production';
}
