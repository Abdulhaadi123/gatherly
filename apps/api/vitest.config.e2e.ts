import { defineConfig } from 'vitest/config';

/** Timed against the machine: they run one at a time, after everything else has finished. */
const LOAD = ['test/spike.e2e-spec.ts', 'test/live-load.e2e-spec.ts'];

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    projects: [
      {
        extends: true,
        test: {
          name: 'e2e',
          include: ['test/**/*.e2e-spec.ts'],
          exclude: LOAD,
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: 'load',
          include: LOAD,
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
    // Real databases take a moment to start and stop, and much longer while a virus scanner is busy.
    testTimeout: 30_000,
    hookTimeout: 180_000,
    // Set before any module is imported: ConfigModule validates at import time.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      REDIS_URL: 'redis://localhost:6379',
      // One connection, as slow as this computer: the tests judge the answers, not the speed.
      DATABASE_WAIT_MS: '60000',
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
