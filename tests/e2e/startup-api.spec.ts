import { expect, test } from '@playwright/test';

test('startup health and canonical read endpoints respond', async ({ request }) => {
  const health = await request.get('/api/health');
  expect(health.status()).toBe(200);
  expect(await health.json()).toMatchObject({
    status: 'ok',
    components: { database: 'ok' },
  });

  for (const path of [
    '/api/v1/rosters',
    '/api/v1/pods',
    '/api/v1/employees',
    '/api/v1/brands',
    '/api/v1/process-types',
    '/api/v1/processes',
    '/api/v1/calendars',
    '/api/v1/assignments',
    '/api/v1/leaves',
    '/api/v1/comp-offs',
    '/api/v1/unavailability',
    '/api/v1/settings',
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
  }

  const unknown = await request.get('/api/v1/not-a-resource');
  expect(unknown.status()).toBe(404);
});
