import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // Set before any module is imported: ConfigModule validates at import time.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      REDIS_URL: 'redis://localhost:6379',
      APP_MIN_SUPPORTED_VERSION: '1.2.0',
      THROTTLE_LIMIT: '5',
      THROTTLE_TTL_MS: '60000',
    },
  },
});
