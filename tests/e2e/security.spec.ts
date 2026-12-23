import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { seedDatabase } from './helpers/db';

function staticFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...staticFiles(full));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

test.describe('Security checks on the production server', () => {
  test('SEC-01 live responses carry the required security headers without unsafe-eval', async ({
    request,
  }) => {
    for (const url of ['/', '/api/health']) {
      const response = await request.get(url);
      expect(response.status(), url).toBe(200);
      const headers = response.headers();
      expect(headers['x-content-type-options'], url).toBe('nosniff');
      expect(headers['x-frame-options'], url).toBe('DENY');
      expect(headers['referrer-policy'], url).toBe('strict-origin-when-cross-origin');
      expect(headers['strict-transport-security'], url).toContain('max-age=');
      expect(headers['x-powered-by'], url).toBeUndefined();
      const csp = headers['content-security-policy'] ?? '';
      expect(csp, url).toContain("frame-ancestors 'none'");
      expect(csp, url).toContain("object-src 'none'");
      expect(csp, url).not.toContain('unsafe-eval');
    }
  });

  test('SEC-02 the built client bundle contains no demo reset token variable', async () => {
    const root = path.resolve(process.cwd(), '.next', 'static');
    expect(fs.existsSync(root), 'Run the production build before E2E tests').toBe(true);
    const needle = Buffer.from('DEMO_RESET_TOKEN');
    const matches = staticFiles(root).filter((file) => fs.readFileSync(file).includes(needle));
    expect(matches).toEqual([]);
  });

  test('SEC-07 brand, employee and conflict text with HTML render as plain text', async ({
    page,
    request,
  }) => {
    await seedDatabase();
    const generated = await request.post('/api/v1/rosters/generate', {
      data: { month: '2026-12', mode: 'FULL' },
    });
    expect([200, 201]).toContain(generated.status());

    const brandName = '<script>window.__xss=2</script>';
    const processName = '<img src=x onerror="window.__xss=1"> Bloom CS';
    const employeeName = '<img src=x onerror="window.__xss=3">';
    const brandPatch = await request.patch('/api/v1/brands/brand-bloom-co', {
      data: { name: brandName },
    });
    expect(brandPatch.status()).toBe(200);
    const processPatch = await request.patch('/api/v1/processes/proc-bloom-cs', {
      data: { name: processName },
    });
    expect(processPatch.status()).toBe(200);
    const employeePatch = await request.patch('/api/v1/employees/emp-008', {
      data: { fullName: employeeName },
    });
    expect(employeePatch.status()).toBe(200);

    await page.goto('/rosters/2026-12');
    await expect(page.getByText(employeeName).first()).toBeVisible();
    expect(await page.locator('img[src="x"]').count()).toBe(0);

    await page.goto('/rosters/2026-12/conflicts');
    await expect(page.getByRole('article').filter({ hasText: brandName }).first()).toBeVisible();
    await expect(
      page
        .getByRole('article')
        .filter({ hasText: new RegExp(processName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })
        .first(),
    ).toBeVisible();
    expect(await page.locator('img[src="x"]').count()).toBe(0);
    expect(await page.locator('script:has-text("window.__xss")').count()).toBe(0);
    expect(
      await page.evaluate(() => (window as unknown as { __xss?: unknown }).__xss),
    ).toBeUndefined();
  });
});
