import fs from 'node:fs';
import path from 'node:path';
import { assertTestDatabase } from '../setup/db';

function loadLocalEnvFile(): void {
  const file = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed
      .slice(index + 1)
      .trim()
      .replace(/^"(.*)"$/, '$1');
    if (!process.env[key]) process.env[key] = value;
  }
}

/**
 * Build a guarded E2E environment: the production server and the test
 * helpers use TEST_DATABASE_URL only, and DATABASE_URL differs from it (as
 * src/lib/env.ts requires) through an application_name parameter.
 */
export function loadE2eEnv(): Record<string, string> {
  loadLocalEnvFile();
  const testUrl = process.env.TEST_DATABASE_URL?.trim();
  const currentDatabaseUrl = process.env.DATABASE_URL;
  assertTestDatabase(testUrl, currentDatabaseUrl);
  if (!testUrl) throw new Error('TEST_DATABASE_URL is required for E2E tests');

  const appUrl = new URL(testUrl);
  appUrl.searchParams.set('application_name', `rosterly_e2e_${process.pid}`);

  const env: Record<string, string> = {
    APP_ENV: 'test',
    NEXT_PUBLIC_APP_URL: 'http://127.0.0.1:3000',
    DATABASE_URL: appUrl.toString(),
    DIRECT_DATABASE_URL: appUrl.toString(),
    TEST_DATABASE_URL: testUrl,
    LOG_LEVEL: 'error',
    SEED_DATASET: 'seed-dataset',
    DEMO_RESET_ENABLED: 'false',
  };
  Object.assign(process.env, env);
  delete process.env.DEMO_RESET_TOKEN;
  process.env.DATABASE_URL = env.DATABASE_URL;
  process.env.DIRECT_DATABASE_URL = env.DIRECT_DATABASE_URL;
  return env;
}
