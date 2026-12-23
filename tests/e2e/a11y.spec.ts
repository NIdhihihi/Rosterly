import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { seedDatabase } from './helpers/db';

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function assertNoSeriousAxeViolations(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  const blocking = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  const details = blocking.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.map((node) => node.target.join(' ')),
  }));
  expect(details, `axe violations on ${label}`).toEqual([]);
}

async function assertNoPageHorizontalScroll(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    overflow.scrollWidth,
    `${label} scrolls sideways at 375 px (${overflow.scrollWidth} > ${overflow.clientWidth})`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

async function generateDecember(request: import('@playwright/test').APIRequestContext) {
  const response = await request.post('/api/v1/rosters/generate', {
    data: { month: '2026-12', mode: 'FULL' },
  });
  expect([200, 201], await response.text()).toContain(response.status());
}

test.describe('TC-35 accessibility', () => {
  test.beforeEach(async () => {
    await seedDatabase();
  });

  test('TC-35 axe reports no serious or critical violations on main routes', async ({
    page,
    request,
  }) => {
    test.setTimeout(300_000);
    await generateDecember(request);

    const routes: { path: string; ready: () => Promise<void> }[] = [
      {
        path: '/',
        ready: async () => {
          await expect(page.getByRole('heading', { name: '2026-12', exact: true })).toBeVisible();
          await expect(page.getByText('Conflicts that block publishing (5)')).toBeVisible();
        },
      },
      {
        path: '/rosters/2026-12',
        ready: async () => {
          await expect(page.getByRole('heading', { name: 'Roster — 2026-12' })).toBeVisible();
          await expect(
            page.getByRole('button', { name: 'Nisha Kulkarni, 1 Dec 2026, Working' }),
          ).toBeVisible();
        },
      },
      {
        path: '/rosters/2026-12?view=pod',
        ready: async () => {
          await expect(page.getByLabel('Pod')).toBeVisible();
        },
      },
      {
        path: '/rosters/2026-12?view=brand',
        ready: async () => {
          await expect(page.getByText('Brand coverage matrix')).toBeVisible();
        },
      },
      {
        path: '/rosters/2026-12?view=process',
        ready: async () => {
          await expect(page.getByLabel('Process')).toBeVisible();
        },
      },
      {
        path: '/rosters/2026-12?view=employee',
        ready: async () => {
          await expect(page.getByLabel('Employee')).toBeVisible();
        },
      },
      {
        path: '/rosters/2026-12/conflicts',
        ready: async () => {
          await expect(page.getByRole('heading', { name: 'Conflicts — 2026-12' })).toBeVisible();
          await expect(page.locator('article').first()).toBeVisible();
        },
      },
      {
        path: '/rosters/2026-12/changes',
        ready: async () => {
          await expect(page.getByRole('heading', { name: 'Pick a change' })).toBeVisible();
        },
      },
      {
        path: '/configure/team',
        ready: async () => {
          await expect(
            page.getByRole('heading', { level: 1, name: 'Team and pods', exact: true }),
          ).toBeVisible();
        },
      },
      {
        path: '/configure/brands',
        ready: async () => {
          await expect(
            page.getByRole('heading', { level: 1, name: 'Brands, processes and process types' }),
          ).toBeVisible();
        },
      },
      {
        path: '/configure/assignments',
        ready: async () => {
          await expect(
            page.getByRole('heading', { level: 1, name: 'Assignments', exact: true }),
          ).toBeVisible();
        },
      },
      {
        path: '/configure/calendars',
        ready: async () => {
          await expect(
            page.getByRole('heading', { level: 1, name: 'Calendars and holidays', exact: true }),
          ).toBeVisible();
        },
      },
      {
        path: '/configure/overrides',
        ready: async () => {
          await expect(
            page.getByRole('heading', { level: 1, name: 'Requirement overrides', exact: true }),
          ).toBeVisible();
        },
      },
      {
        path: '/configure/availability',
        ready: async () => {
          await expect(
            page.getByRole('heading', { level: 1, name: 'Availability', exact: true }),
          ).toBeVisible();
        },
      },
      {
        path: '/configure/settings',
        ready: async () => {
          await expect(
            page.getByRole('heading', { level: 1, name: 'Settings', exact: true }),
          ).toBeVisible();
        },
      },
    ];

    for (const route of routes) {
      await page.goto(route.path);
      await route.ready();
      await assertNoSeriousAxeViolations(page, route.path);
    }

    await page.goto('/rosters/2027-01');
    await expect(page.getByText('No roster for 2027-01 yet')).toBeVisible();
    await assertNoSeriousAxeViolations(page, 'empty roster');

    const notFound = await page.goto('/rosters/2026-13');
    expect(notFound?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await assertNoSeriousAxeViolations(page, 'not found');
  });

  test('TC-35 axe reports no serious or critical violations in dialogs and inspectors', async ({
    page,
    request,
  }) => {
    await generateDecember(request);

    await page.goto('/rosters/2027-01');
    await expect(page.getByRole('heading', { name: 'Roster — 2027-01' })).toBeVisible();
    await page.getByRole('button', { name: 'Generate roster' }).click();
    const generateDialog = page.getByRole('dialog', { name: 'Generate roster' });
    await expect(generateDialog).toBeVisible();
    await assertNoSeriousAxeViolations(page, 'generate dialog');
    await generateDialog.getByRole('button', { name: 'Generate', exact: true }).click();
    const resultDialog = page.getByRole('dialog', { name: 'Generation complete' });
    await expect(resultDialog).toBeVisible();
    await assertNoSeriousAxeViolations(page, 'generation result dialog');
    await resultDialog.getByRole('button', { name: 'Close', exact: true }).click();

    await page.goto('/rosters/2026-12');
    await page.getByRole('button', { name: 'Nisha Kulkarni, 1 Dec 2026, Working' }).click();
    const dayDrawer = page.getByRole('dialog', { name: 'Nisha Kulkarni · 1 Dec 2026' });
    await expect(dayDrawer).toBeVisible();
    await assertNoSeriousAxeViolations(page, 'day inspector');
    await dayDrawer.getByRole('button', { name: 'Close', exact: true }).click();

    await page.getByRole('button', { name: 'History' }).click();
    const historyDrawer = page.getByRole('dialog', { name: 'History' });
    await expect(historyDrawer).toBeVisible();
    await assertNoSeriousAxeViolations(page, 'history drawer');
    await historyDrawer.getByRole('button', { name: 'Close', exact: true }).click();

    await page.goto('/rosters/2026-12/changes');
    await page.getByLabel('Employee').selectOption('emp-004');
    await page.getByLabel('From').fill('2026-12-16');
    await page.getByLabel('To').fill('2026-12-16');
    await page.getByRole('button', { name: 'Preview' }).click();
    await expect(page.getByText('Preview ready')).toBeVisible();
    await assertNoSeriousAxeViolations(page, 'change lab preview');
  });

  test('TC-35 keyboard-only flow reaches generate, edit, suggestion and publish', async ({
    page,
    request,
  }) => {
    // Skip link is the first tab stop and moves focus to the main landmark.
    await page.goto('/rosters/2027-01');
    await expect(page.getByRole('heading', { name: 'Roster — 2027-01' })).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeVisible();

    // Generate with the keyboard.
    const generateButton = page.getByRole('button', { name: 'Generate roster' });
    await generateButton.focus();
    await page.keyboard.press('Enter');
    const generateDialog = page.getByRole('dialog', { name: 'Generate roster' });
    await expect(generateDialog).toBeVisible();
    const dialogGenerate = generateDialog.getByRole('button', { name: 'Generate', exact: true });
    await dialogGenerate.focus();
    await page.keyboard.press('Enter');
    const resultDialog = page.getByRole('dialog', { name: 'Generation complete' });
    await expect(resultDialog).toBeVisible();
    const closeResult = resultDialog.getByRole('button', { name: 'Close', exact: true });
    await closeResult.focus();
    await page.keyboard.press('Enter');
    await expect(resultDialog).toHaveCount(0);

    // Open a day cell, edit it and close the drawer with Escape.
    const cell = page.getByRole('button', { name: /Nisha Kulkarni, 1 Jan 2027, Working/ });
    await cell.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog', { name: /Nisha Kulkarni · 1 Jan 2027/ });
    await expect(drawer).toBeVisible();
    const offButton = drawer.getByRole('button', { name: 'Set weekly off' });
    await offButton.focus();
    await page.keyboard.press('Enter');
    await expect(drawer.getByRole('status')).toContainText('errors');
    const workButton = drawer.getByRole('button', { name: 'Set working' });
    await expect(workButton).toBeEnabled();
    await workButton.focus();
    await page.keyboard.press('Enter');
    await expect(drawer.getByRole('status')).toContainText('2 errors removed');
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(cell).toBeFocused();

    // Focus stays inside the generate dialog while tabbing.
    const toolbarGenerate = page.getByRole('button', { name: 'Generate', exact: true });
    await toolbarGenerate.focus();
    await page.keyboard.press('Enter');
    await expect(generateDialog).toBeVisible();
    for (let step = 0; step < 5; step += 1) {
      const focusInside = await generateDialog.evaluate((node) =>
        node.contains(document.activeElement),
      );
      expect(focusInside).toBe(true);
      await page.keyboard.press('Tab');
    }
    await page.keyboard.press('Escape');
    await expect(generateDialog).toHaveCount(0);
    await expect(toolbarGenerate).toBeFocused();

    // Publish the clean month with the keyboard.
    const publishButton = page.getByRole('button', { name: 'Publish' });
    await publishButton.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/Company · PUBLISHED/)).toBeVisible();

    // Apply a backup cover suggestion with the keyboard on the December conflicts page.
    await generateDecember(request);
    await page.goto('/rosters/2026-12/conflicts');
    await expect(page.getByRole('heading', { name: 'Conflicts — 2026-12' })).toBeVisible();
    const bloomCard = page.getByRole('article', {
      name: /Bloom & Co Customer Support on 2026-12-10/,
    });
    const applyButton = bloomCard
      .getByRole('group', { name: /BACKUP_COVER/ })
      .filter({ hasText: /Cover by Priya Sen for Bloom & Co Customer Support on 2026-12-10/ })
      .getByRole('button', { name: 'Apply' });
    await applyButton.focus();
    await page.keyboard.press('Enter');
    await expect(bloomCard).toHaveCount(0);
  });

  test('TC-35 status is readable without colour at 375 px', async ({ page, request }) => {
    await generateDecember(request);
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/rosters/2026-12');
    await expect(page.getByRole('heading', { name: 'Roster — 2026-12' })).toBeVisible();

    await page.addStyleTag({ content: 'body { filter: grayscale(100%); }' });

    // Every status cell keeps a text mark and a full text accessible name.
    const workingCell = page.getByRole('button', { name: 'Nisha Kulkarni, 1 Dec 2026, Working' });
    await expect(workingCell).toBeVisible();
    await expect(workingCell).toHaveText('W');
    await expect(
      page.getByRole('button', { name: 'Nisha Kulkarni, 10 Dec 2026, Leave, locked' }),
    ).toBeVisible();

    for (const path of [
      '/',
      '/rosters/2026-12',
      '/rosters/2026-12?view=brand',
      '/rosters/2026-12/conflicts',
      '/rosters/2026-12/changes',
      '/configure/team',
      '/configure/availability',
      '/configure/settings',
    ]) {
      await page.goto(path);
      await expect(page.locator('h1').first()).toBeVisible();
      await assertNoPageHorizontalScroll(page, path);
    }
  });
});
