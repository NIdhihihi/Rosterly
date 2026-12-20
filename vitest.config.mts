import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    // The DB-backed integration suites share one test database and clear tables.
    fileParallelism: false,
    // Integration tests run against a hosted test database with network latency.
    testTimeout: 180_000,
    hookTimeout: 120_000,
  },
});
