import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { loadE2eEnv } from '../env';

const cli = path.resolve(process.cwd(), 'tests/e2e/db-cli.ts');
const tsx = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');

function runDbCommand(args: string[]): void {
  loadE2eEnv();
  const result = spawnSync(process.execPath, [tsx, cli, ...args], {
    cwd: process.cwd(),
    env: process.env,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(`E2E database helper failed: ${result.stderr || result.stdout}`);
  }
}

/** Reset the guarded test database to seed-dataset (no roster yet). */
export async function seedDatabase(): Promise<void> {
  runDbCommand(['seed']);
}

/** Seed the test database and generate December 2026 for the smoke tests. */
export async function seedAndGenerateDecember(): Promise<void> {
  runDbCommand(['seed-generate']);
}

/** Append synthetic audit rows for pagination checks (E2E-07). */
export async function addAuditEntries(
  rosterId: string,
  count: number,
  prefix = 'e2e',
): Promise<void> {
  runDbCommand(['add-audit', rosterId, String(count), prefix]);
}
