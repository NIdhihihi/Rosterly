import { expect, test } from '@playwright/test';

test('change lab previews an approved leave impact', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/rosters/2026-12/changes');
  await expect(page.getByRole('heading', { name: 'Pick a change' })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByRole('heading', { name: 'Impact preview' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText('Preview ready')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Save approved leave' })).toBeVisible({
    timeout: 30_000,
  });
});
