import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Pure-logic tests only (language, versions, retry rules). Component tests
// arrive with Phase 1 on jest-expo + React Native Testing Library.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'node', include: ['src/**/*.spec.ts'] },
});
