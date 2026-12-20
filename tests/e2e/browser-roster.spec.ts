import { expect, test } from '@playwright/test';

test('generate roster and switch all roster views', async ({ page, request }) => {
  test.setTimeout(180_000);
  const existing = await request.get('/api/v1/rosters/2026-12');
  const body: { month: string; mode: 'FULL'; expectedRevision?: number } = {
    month: '2026-12',
    mode: 'FULL',
  };
  if (existing.status() === 200) {
    const json = (await existing.json()) as { roster: { revision: number } };
    body.expectedRevision = json.roster.revision;
  }
  const generated = await request.post('/api/v1/rosters/generate', { data: body });
  expect([200, 201]).toContain(generated.status());

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/rosters/2026-12');
  await expect(page.getByRole('heading', { name: 'Roster — 2026-12' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole('tab', { name: 'Company' })).toBeVisible({
    timeout: 30_000,
  });

  for (const view of ['Pod', 'Brand', 'Process', 'Employee', 'Company']) {
    await page.getByRole('tab', { name: view }).click();
    await expect(page.getByRole('tab', { name: view })).toHaveAttribute('aria-selected', 'true');
  }

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
