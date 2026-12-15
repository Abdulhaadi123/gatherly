import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // Real databases take a moment to start and stop.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Set before any module is imported: ConfigModule validates at import time.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      REDIS_URL: 'redis://localhost:6379',
      APP_MIN_SUPPORTED_VERSION: '1.2.0',
      // High on purpose; test/rate-limit.e2e-spec.ts lowers it for its own app.
      THROTTLE_LIMIT: '100000',
      THROTTLE_TTL_MS: '60000',
      JWT_ACCESS_SECRET: 'test-access-secret-0123456789abcdef0123456789',
      JWT_ADMIN_SECRET: 'test-admin-secret-0123456789abcdef0123456789',
      ENCRYPTION_KEY: 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=',
      // Cheapest legal Argon2 settings: hashing is real, just fast.
      ARGON2_MEMORY_KIB: '1024',
      ARGON2_TIME_COST: '1',
      LOGIN_MAX_ATTEMPTS: '5',
    },
  },
});
