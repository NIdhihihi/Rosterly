import { afterAll, afterEach, beforeEach, expect, it } from 'vitest';
import * as demoResetRoute from '@/app/api/admin/demo-reset/route';
import * as healthRoute from '@/app/api/health/route';
import * as collectionRoute from '@/app/api/v1/[resource]/route';
import * as itemRoute from '@/app/api/v1/[resource]/[id]/route';
import * as generateRoute from '@/app/api/v1/rosters/generate/route';
import * as validateRoute from '@/app/api/v1/rosters/[month]/validate/route';
import { hashLimitKey } from '@/lib/rateLimiter';
import {
  BASE_URL,
  dbTestsEnabled,
  describeDb,
  expectApiError,
  jsonRequest,
  params,
  resetEnvForTests,
  seedMinimalConfig,
  setDemoResetEnv,
  testPrisma,
} from '../setup/integration';

const RESET_TOKEN = 'test-reset-token-0123456789abcdef';
const RESET_PATH = '/api/admin/demo-reset';

function resetRequest(
  options: {
    token?: string;
    dataset?: string;
    ip?: string;
  } = {},
): Request {
  const headers: Record<string, string> = {};
  if (options.token !== undefined) headers.authorization = `Bearer ${options.token}`;
  if (options.ip) headers['x-forwarded-for'] = options.ip;
  const body = options.dataset !== undefined ? JSON.stringify({ dataset: options.dataset }) : '{}';
  headers['content-type'] = 'application/json';
  headers['content-length'] = String(Buffer.byteLength(body));
  return new Request(`${BASE_URL}${RESET_PATH}`, { method: 'POST', headers, body });
}

afterEach(() => {
  setDemoResetEnv(false);
});

afterAll(async () => {
  if (dbTestsEnabled) await testPrisma().$disconnect();
});

describeDb('TC-34 demo reset', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-34 enforces disabled state and token, replaces data, audits and cools down', async () => {
    setDemoResetEnv(false);
    const disabled = await demoResetRoute.POST(
      resetRequest({ token: RESET_TOKEN, dataset: 'seed-dataset' }),
    );
    await expectApiError(disabled, 403, 'FORBIDDEN');

    setDemoResetEnv(true, RESET_TOKEN);

    const missingToken = await demoResetRoute.POST(resetRequest());
    await expectApiError(missingToken, 403, 'FORBIDDEN');

    const wrongToken = await demoResetRoute.POST(resetRequest({ token: 'wrong-token' }));
    await expectApiError(wrongToken, 403, 'FORBIDDEN');

    const badDataset = await demoResetRoute.POST(
      resetRequest({ token: RESET_TOKEN, dataset: 'not-a-dataset' }),
    );
    await expectApiError(badDataset, 400, 'VALIDATION_ERROR');

    const valid = await demoResetRoute.POST(
      resetRequest({ token: RESET_TOKEN, dataset: 'seed-dataset' }),
    );
    expect(valid.status).toBe(200);
    expect(valid.headers.get('Cache-Control')).toBe('no-store');
    const text = await valid.text();
    expect(text).not.toContain(RESET_TOKEN);
    const body = JSON.parse(text) as {
      reset: boolean;
      dataset: string;
      counts: Record<string, number>;
    };
    expect(body.reset).toBe(true);
    expect(body.dataset).toBe('seed-dataset');
    expect(body.counts).toMatchObject({
      settings: 9,
      processTypes: 4,
      calendarProfiles: 3,
      calendarProfileDays: 21,
      brands: 15,
      pods: 5,
      employees: 34,
      processes: 32,
      requirementOverrides: 4,
      assignments: 57,
      holidays: 3,
      leaves: 10,
      compOffs: 3,
      unavailability: 2,
    });
    expect(text).not.toContain('password');

    const replaced = await itemRoute.GET(
      jsonRequest('/api/v1/brands/brand-min'),
      params({ resource: 'brands', id: 'brand-min' }),
    );
    await expectApiError(replaced, 404, 'NOT_FOUND');
    const seededBrand = await itemRoute.GET(
      jsonRequest('/api/v1/brands/brand-novaskin'),
      params({ resource: 'brands', id: 'brand-novaskin' }),
    );
    expect(seededBrand.status).toBe(200);
    expect(await testPrisma().employee.count()).toBe(34);

    const audit = await testPrisma().auditEntry.findFirst({
      where: { kind: 'DEMO_RESET' },
    });
    expect(audit).not.toBeNull();
    expect(audit?.rosterId).toBeNull();
    expect(audit?.actor).toBe('demo');
    const payload = JSON.parse(audit?.payload ?? '{}') as {
      dataset?: string;
      counts?: Record<string, number>;
    };
    expect(payload.dataset).toBe('seed-dataset');
    expect(payload.counts?.employees).toBe(34);

    const second = await demoResetRoute.POST(
      resetRequest({ token: RESET_TOKEN, dataset: 'seed-dataset' }),
    );
    await expectApiError(second, 429, 'RATE_LIMITED');
    expect(second.headers.get('Retry-After')).toBeTruthy();
  });
});

describeDb('SEC-04 rate limits through the API', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('SEC-04 blocks the sixth reset attempt, hashes keys and disables limits in test env', async () => {
    setDemoResetEnv(true, RESET_TOKEN);
    const resetIp = '203.0.113.50';
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await demoResetRoute.POST(
        resetRequest({ token: 'wrong-token', ip: resetIp }),
      );
      await expectApiError(response, 403, 'FORBIDDEN');
    }
    const sixth = await demoResetRoute.POST(resetRequest({ token: 'wrong-token', ip: resetIp }));
    await expectApiError(sixth, 429, 'RATE_LIMITED');
    expect(sixth.headers.get('Retry-After')).toBeTruthy();

    const resetRows = await testPrisma().rateLimitBucket.findMany();
    expect(resetRows.length).toBeGreaterThan(0);
    expect(resetRows.every((row) => !row.key.includes(resetIp))).toBe(true);
    const hashedReset = resetRows.filter((row) => row.key === hashLimitKey(resetIp, 'reset'));
    expect(hashedReset.length).toBeGreaterThan(0);
    expect(hashedReset.reduce((sum, row) => sum + row.count, 0)).toBe(6);

    await testPrisma().rateLimitBucket.deleteMany();
    const readIp = '198.51.100.9';
    for (let index = 0; index < 25; index += 1) {
      const response = await collectionRoute.GET(
        jsonRequest('/api/v1/brands', { headers: { 'x-forwarded-for': readIp } }),
        params({ resource: 'brands' }),
      );
      expect(response.status).toBe(200);
    }
    expect(await testPrisma().rateLimitBucket.count()).toBe(0);

    const generated = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2026-12', mode: 'FULL' },
      }),
    );
    expect(generated.status).toBe(201);

    // Leave enough time in the fixed minute window for the 21 requests to finish.
    // The first request validates the roster; the rest use a bad month so the
    // limiter runs quickly on a remote test database.
    const remaining = 60_000 - (Date.now() % 60_000);
    if (remaining < 30_000) {
      await new Promise((resolve) => setTimeout(resolve, remaining + 100));
    }

    const previousAppEnv = process.env.APP_ENV ?? 'test';
    process.env.APP_ENV = 'local';
    resetEnvForTests();
    try {
      const valid = await validateRoute.POST(
        jsonRequest('/api/v1/rosters/2026-12/validate', {
          method: 'POST',
          body: {},
          headers: { 'x-forwarded-for': readIp },
        }),
        params({ month: '2026-12' }),
      );
      expect(valid.status).toBe(200);
      for (let index = 0; index < 19; index += 1) {
        const response = await validateRoute.POST(
          jsonRequest('/api/v1/rosters/bad/validate', {
            method: 'POST',
            body: {},
            headers: { 'x-forwarded-for': readIp },
          }),
          params({ month: 'bad' }),
        );
        expect(response.status).toBe(400);
      }
      const blocked = await validateRoute.POST(
        jsonRequest('/api/v1/rosters/2026-12/validate', {
          method: 'POST',
          body: {},
          headers: { 'x-forwarded-for': readIp },
        }),
        params({ month: '2026-12' }),
      );
      await expectApiError(blocked, 429, 'RATE_LIMITED');
      expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    } finally {
      process.env.APP_ENV = previousAppEnv;
      resetEnvForTests();
    }

    const heavyRows = await testPrisma().rateLimitBucket.findMany({
      where: { key: hashLimitKey(readIp, 'heavy') },
    });
    expect(heavyRows.length).toBeGreaterThan(0);
    expect(heavyRows.reduce((sum, row) => sum + row.count, 0)).toBe(21);
    const allRows = await testPrisma().rateLimitBucket.findMany();
    expect(allRows.every((row) => !row.key.includes(readIp) && !row.key.includes(resetIp))).toBe(
      true,
    );
    const validation = await validateRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/validate', {
        method: 'POST',
        body: {},
        headers: { 'x-forwarded-for': '192.0.2.77' },
      }),
      params({ month: '2026-12' }),
    );
    expect(validation.status).toBe(200);
  });
});

describeDb('SEC-09 health endpoint', () => {
  it('SEC-09 returns component status only with no-store', async () => {
    const response = await healthRoute.GET(jsonRequest('/api/health'));
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBeTruthy();
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    const text = await response.text();
    const body = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(['status', 'components']);
    expect(body).toEqual({ status: 'ok', components: { database: 'ok' } });
    expect(text).not.toContain('host');
    expect(text).not.toContain('version');
  });
});
