import fs from 'node:fs';
import path from 'node:path';

function loadLocalEnv(): void {
  const file = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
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

async function main(): Promise<void> {
  loadLocalEnv();
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  const token = process.env.DEMO_RESET_TOKEN;
  if (!baseUrl) throw new Error('NEXT_PUBLIC_APP_URL is required');
  if (!token) throw new Error('DEMO_RESET_TOKEN is required');
  const dataset = process.argv[2] ?? process.env.SEED_DATASET ?? 'seed-dataset';
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/api/admin/demo-reset`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ dataset }),
  });
  const text = await response.text();
  if (!response.ok) {
    console.error(`Demo reset failed (${response.status}): ${text}`);
    process.exitCode = 1;
    return;
  }
  console.log(text);
}

main().catch((error: unknown) => {
  console.error('Demo reset failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
