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
/** The value in `.env.example` and the dev stack: public, so never good enough for production. */
const SAMPLE_ENCRYPTION_KEY = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    APP_NAME: z.string().min(1).default('gatherly-api'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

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

    // ── Authentication ──────────────────────────────────────────────────────────
    // Separate secrets: a leaked app token can never act as an admin token.
    JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_ADMIN_SECRET: z.string().min(32, 'must be at least 32 characters'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(60),
    ADMIN_TOKEN_TTL_SECONDS: z.coerce.number().int().min(300).max(43_200).default(7200),
    // Argon2id cost. Defaults follow the OWASP minimum; tests lower them for speed.
    ARGON2_MEMORY_KIB: z.coerce.number().int().min(1024).default(19_456),
    ARGON2_TIME_COST: z.coerce.number().int().min(1).default(2),
    LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(3).default(5),
    LOGIN_LOCK_SECONDS: z.coerce.number().int().min(30).default(900),

    // 32 random bytes, base64. Encrypts secrets stored in the database (2FA, payout accounts).
    ENCRYPTION_KEY: z.string().refine((v) => Buffer.from(v, 'base64').length === 32, {
      message: 'must be 32 bytes encoded as base64 (openssl rand -base64 32)',
    }),

    // Live chat signals. "redis" is required when more than one instance runs.
    REALTIME_BUS: z.enum(['memory', 'redis']).default('memory'),

    // ── Push notifications ─────────────────────────────────────────────────────
    // "expo" sends through Expo's push service (needs a development or store build of the app).
    PUSH_PROVIDER: z.enum(['log', 'expo']).default('log'),
    EXPO_ACCESS_TOKEN: z.string().min(1).optional(),

    // ── Email ───────────────────────────────────────────────────────────────────
    MAIL_DRIVER: z.enum(['log', 'smtp']).default('log'),
    MAIL_FROM: z.string().min(3).default('Gatherly <no-reply@gatherly.invalid>'),
    SMTP_URL: z
      .string()
      .regex(/^smtps?:\/\//, 'must start with smtp:// or smtps://')
      .optional(),

    // ── File storage (photos) ───────────────────────────────────────────────────
    STORAGE_DRIVER: z.enum(['memory', 's3']).default('memory'),
    S3_BUCKET: z.string().min(3).optional(),
    S3_REGION: z.string().min(2).default('us-east-1'),
    // Set for MinIO or another S3-compatible store; leave empty for AWS.
    S3_ENDPOINT: z.string().url().optional(),
    S3_FORCE_PATH_STYLE: bool.optional(),
    UPLOAD_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
    MEDIA_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(3600),
    MAX_UPLOAD_BYTES: z.coerce.number().int().min(100_000).max(25_000_000).default(10_000_000),
  })
  .superRefine((env, ctx) => {
    const need = (ok: boolean, path: string, message: string) => {
      if (!ok) ctx.addIssue({ code: 'custom', path: [path], message });
    };
    need(
      env.STORAGE_DRIVER !== 's3' || !!env.S3_BUCKET,
      'S3_BUCKET',
      'required when STORAGE_DRIVER=s3',
    );
    need(
      env.MAIL_DRIVER !== 'smtp' || !!env.SMTP_URL,
      'SMTP_URL',
      'required when MAIL_DRIVER=smtp',
    );

    if (env.NODE_ENV === 'production') {
      // Production must never run on development stand-ins.
      need(env.STORAGE_DRIVER !== 'memory', 'STORAGE_DRIVER', 'memory storage loses every upload');
      need(env.MAIL_DRIVER !== 'log', 'MAIL_DRIVER', 'log driver drops every email');
      need(
        env.THROTTLE_STORAGE === 'redis',
        'THROTTLE_STORAGE',
        'use redis so limits hold across instances',
      );
      need(
        !env.JWT_ACCESS_SECRET.startsWith('dev-'),
        'JWT_ACCESS_SECRET',
        'looks like a development secret',
      );
      need(
        !env.JWT_ADMIN_SECRET.startsWith('dev-'),
        'JWT_ADMIN_SECRET',
        'looks like a development secret',
      );
      need(
        env.ENCRYPTION_KEY !== SAMPLE_ENCRYPTION_KEY,
        'ENCRYPTION_KEY',
        'is the sample key from the repository, which anyone can read',
      );
      need(
        env.JWT_ACCESS_SECRET !== env.JWT_ADMIN_SECRET,
        'JWT_ADMIN_SECRET',
        'must differ from JWT_ACCESS_SECRET',
      );
    }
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
