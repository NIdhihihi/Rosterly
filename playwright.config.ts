import { defineConfig } from '@playwright/test';
import { loadE2eEnv } from './tests/e2e/env';

const e2eEnv = loadE2eEnv();
const serverEnv: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) {
  if (typeof value === 'string') serverEnv[key] = value;
}
Object.assign(serverEnv, e2eEnv, { NODE_ENV: 'production', PORT: '3000' });

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 300_000,
  expect: { timeout: 60_000 },
  use: {
    baseURL: 'http://127.0.0.1:3000',
    headless: true,
    actionTimeout: 60_000,
    navigationTimeout: 60_000,
  },
  webServer: {
    command: 'npx next start -H 127.0.0.1 -p 3000',
    url: 'http://127.0.0.1:3000/api/health/live',
    reuseExistingServer: false,
    timeout: 180_000,
    env: serverEnv,
  },
});
