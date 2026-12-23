import { expect, test, type APIRequestContext } from '@playwright/test';
import { addAuditEntries, seedDatabase } from './helpers/db';

async function generateMonth(
  request: APIRequestContext,
  month: string,
  mode: 'FULL' | 'PRESERVE_MANUAL' | 'REPAIR_WINDOW' = 'FULL',
) {
  const existing = await request.get(`/api/v1/rosters/${month}`);
  const body: {
    month: string;
    mode: typeof mode;
    expectedRevision?: number;
  } = { month, mode };
  if (existing.status() === 200) {
    const json = (await existing.json()) as { roster: { revision: number } };
    body.expectedRevision = json.roster.revision;
  }
  const response = await request.post('/api/v1/rosters/generate', { data: body });
  expect([200, 201], await response.text()).toContain(response.status());
  return response.json();
}

test.describe('End-to-end flows', () => {
  test.beforeEach(async () => {
    await seedDatabase();
  });

  test('E2E-01 generate December roster, compare views and check baseline conflicts', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '2026-12' })).toBeVisible();
    await expect(page.getByText('No roster for 2026-12 yet')).toBeVisible();
    await page.getByRole('link', { name: 'Open roster' }).click();
    await expect(page).toHaveURL(/\/rosters\/2026-12$/);
    await expect(page.getByRole('heading', { name: 'Roster — 2026-12' })).toBeVisible();

    await page.getByRole('button', { name: 'Generate roster' }).click();
    const generateDialog = page.getByRole('dialog', { name: 'Generate roster' });
    await expect(generateDialog).toBeVisible();
    await expect(generateDialog.getByRole('button', { name: 'FULL' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await generateDialog.getByRole('button', { name: 'Generate', exact: true }).click();

    const resultDialog = page.getByRole('dialog', { name: 'Generation complete' });
    await expect(resultDialog).toBeVisible();
    await expect(resultDialog.getByText('Errors', { exact: true }).locator('..')).toContainText(
      '5',
    );
    await expect(resultDialog.getByText('Warnings', { exact: true }).locator('..')).toContainText(
      '5',
    );
    await resultDialog.getByRole('link', { name: 'View conflicts' }).click();
    await expect(page).toHaveURL(/\/rosters\/2026-12\/conflicts$/);
    await expect(page.getByRole('heading', { name: 'Conflicts — 2026-12' })).toBeVisible();
    await expect(page.getByText('Error 5 · Warning 5 · Info 12')).toBeVisible();

    const rosterResponse = await request.get('/api/v1/rosters/2026-12');
    expect(rosterResponse.status()).toBe(200);
    const rosterJson = (await rosterResponse.json()) as {
      conflicts: Array<{
        code: string;
        severity: string;
        isRollup?: boolean;
        scope: { date?: string; processId?: string };
      }>;
    };
    const baselineKeys = rosterJson.conflicts
      .filter((conflict) => conflict.severity === 'ERROR' && !conflict.isRollup)
      .map((conflict) => `${conflict.code}|${conflict.scope.date}|${conflict.scope.processId}`)
      .sort();
    expect(baselineKeys).toEqual([
      'BELOW_MINIMUM|2026-12-15|proc-novaskin-cs',
      'INFEASIBLE_REQUIREMENT|2026-12-31|proc-glowmint-cs',
      'NO_COVERAGE|2026-12-10|proc-bloom-acc',
      'NO_COVERAGE|2026-12-10|proc-bloom-cs',
      'NO_COVERAGE|2026-12-18|proc-kaya-ndr',
    ]);

    await page.goto('/rosters/2026-12');
    await expect(page.getByRole('heading', { name: 'Roster — 2026-12' })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Nisha Kulkarni, 1 Dec 2026, Working' }),
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Pod' }).click();
    await page.getByLabel('Pod').selectOption('pod-bravo');
    await expect(
      page.getByRole('button', { name: 'Nisha Kulkarni, 1 Dec 2026, Working' }),
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Brand' }).click();
    await expect(page.getByText('Brand coverage matrix')).toBeVisible();
    await page.getByLabel('Brand').selectOption('brand-bloom-co');
    await expect(
      page.getByRole('link', {
        name: /Bloom & Co Customer Support, 1 Dec 2026, 1 of 1, at minimum/,
      }),
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Process' }).click();
    await page.getByLabel('Process').selectOption('proc-bloom-cs');
    await expect(
      page.getByRole('button', { name: 'Nisha Kulkarni, 1 Dec 2026, Working' }),
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Employee' }).click();
    await page.getByLabel('Employee').selectOption('emp-008');
    await expect(
      page.getByRole('group', { name: 'Nisha Kulkarni, 1 Dec 2026, Working' }),
    ).toBeVisible();
  });

  test('E2E-02 manual edit delta, locked cell, publish gate and clean month publish', async ({
    page,
    request,
  }) => {
    await generateMonth(request, '2026-12');
    await page.goto('/rosters/2026-12');
    await expect(page.getByRole('heading', { name: 'Roster — 2026-12' })).toBeVisible();

    await page.getByRole('button', { name: 'Nisha Kulkarni, 1 Dec 2026, Working' }).click();
    const drawer = page.getByRole('dialog', { name: 'Nisha Kulkarni · 1 Dec 2026' });
    await expect(drawer).toBeVisible();
    await drawer.getByRole('button', { name: 'Set weekly off' }).click();
    await expect(drawer.getByRole('status')).toContainText('0 errors removed · 2 added');
    await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled();

    await drawer.getByRole('button', { name: 'Set working' }).click();
    await expect(drawer.getByRole('status')).toContainText('2 errors removed · 0 added');
    await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled();
    await drawer.getByRole('button', { name: 'Close', exact: true }).click();

    await page.getByRole('button', { name: 'Nisha Kulkarni, 10 Dec 2026, Leave, locked' }).click();
    const lockedDrawer = page.getByRole('dialog', { name: 'Nisha Kulkarni · 10 Dec 2026' });
    await expect(lockedDrawer.getByText('Locked day')).toBeVisible();
    await expect(
      lockedDrawer.getByText(/This day comes from approved input or the calendar/),
    ).toBeVisible();
    await expect(lockedDrawer.getByRole('button', { name: 'Set weekly off' })).toBeDisabled();
    await expect(lockedDrawer.getByRole('button', { name: 'Set working' })).toBeDisabled();
    await lockedDrawer.getByRole('button', { name: 'Close', exact: true }).click();

    await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled();
    await expect(page.getByText('5 errors block publishing')).toBeAttached();

    await page.goto('/rosters/2027-01');
    await expect(page.getByRole('heading', { name: 'Roster — 2027-01' })).toBeVisible();
    await page.getByRole('button', { name: 'Generate roster' }).click();
    const generateDialog = page.getByRole('dialog', { name: 'Generate roster' });
    await generateDialog.getByRole('button', { name: 'Generate', exact: true }).click();
    const resultDialog = page.getByRole('dialog', { name: 'Generation complete' });
    await expect(resultDialog).toBeVisible();
    await expect(resultDialog.getByText('Errors', { exact: true }).locator('..')).toContainText(
      '0',
    );
    await resultDialog.getByRole('button', { name: 'Close', exact: true }).click();

    await expect(page.getByText(/Company · DRAFT · rev 1/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish' })).toBeEnabled();
    await page.getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByText(/Company · PUBLISHED/)).toBeVisible();
    await page.getByRole('button', { name: 'Unpublish' }).click();
    await expect(page.getByText(/Company · DRAFT/)).toBeVisible();
  });

  test('E2E-03 apply backup cover and preview/save approved leave', async ({ page, request }) => {
    await generateMonth(request, '2026-12');
    await page.goto('/rosters/2026-12/conflicts');
    await expect(page.getByRole('heading', { name: 'Conflicts — 2026-12' })).toBeVisible();

    const bloomCard = page.getByRole('article', {
      name: /Bloom & Co Customer Support on 2026-12-10/,
    });
    await expect(bloomCard).toBeVisible();
    const priyaSuggestion = bloomCard
      .getByRole('group', { name: /BACKUP_COVER/ })
      .filter({ hasText: /Cover by Priya Sen for Bloom & Co Customer Support on 2026-12-10/ });
    await expect(priyaSuggestion).toBeVisible();
    await priyaSuggestion.getByRole('button', { name: 'Apply' }).click();
    await expect(bloomCard).toHaveCount(0);

    await page.goto('/rosters/2026-12');
    await expect(
      page.getByRole('button', { name: /Priya Sen, 10 Dec 2026, Working.*has a cover/ }),
    ).toBeVisible();

    await page.goto('/rosters/2026-12/changes');
    await expect(page.getByRole('heading', { name: 'Pick a change' })).toBeVisible();
    await page.getByLabel('Employee').selectOption('emp-004');
    await page.getByLabel('From').fill('2026-12-16');
    await page.getByLabel('To').fill('2026-12-16');
    await page.getByRole('button', { name: 'Preview' }).click();
    await expect(page.getByText('Preview ready')).toBeVisible();

    const verdicts = page.getByRole('region', { name: 'Brand verdicts' });
    await expect(verdicts.getByText('Kaya Care', { exact: true })).toBeVisible();
    await expect(verdicts.getByText('BREACHED')).toBeVisible();
    await expect(verdicts.getByText(/16 Dec 2026.*Kaya Care Customer Support/)).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: 'Conflict delta' })
        .getByText(/No one is available for Kaya Care Customer Support on 2026-12-16/),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Save approved leave' }).click();
    await expect(page.getByText('Leave saved')).toBeVisible();
    await expect(page.getByText(/The roster is now DRAFT/)).toBeVisible();
    await page.getByRole('link', { name: 'View conflicts' }).click();
    await expect(page.getByRole('heading', { name: 'Conflicts — 2026-12' })).toBeVisible();
    await expect(
      page.getByRole('article', { name: /Kaya Care Customer Support on 2026-12-16/ }),
    ).toBeVisible();
  });

  test('E2E-04 add employee and assignment, then preview/save unavailability', async ({
    page,
    request,
  }) => {
    await generateMonth(request, '2026-12');

    await page.goto('/configure/team');
    await expect(page.getByRole('heading', { name: 'Team and pods' })).toBeVisible();
    await page.getByRole('button', { name: 'New employee' }).click();
    const employeeDialog = page.getByRole('dialog', { name: 'New employee' });
    await employeeDialog.getByLabel(/Full name/).fill('Kiran Rao');
    await employeeDialog.getByLabel(/Employee code/).fill('EMP-035');
    await employeeDialog.getByLabel('Pod').selectOption('pod-alpha');
    await employeeDialog.getByRole('button', { name: 'Save' }).click();
    await expect(employeeDialog).toHaveCount(0);

    await page.goto('/configure/assignments');
    await page.getByRole('button', { name: 'New assignment' }).click();
    const assignmentDialog = page.getByRole('dialog', { name: 'New assignment' });
    await assignmentDialog.getByLabel(/Employee/).selectOption({ label: 'EMP-035 — Kiran Rao' });
    await assignmentDialog
      .getByLabel(/Process/)
      .selectOption({ label: 'NovaSkin Customer Support (NovaSkin)' });
    await assignmentDialog.getByLabel(/Allocation %/).fill('50');
    await assignmentDialog.getByRole('button', { name: 'Save' }).click();
    await expect(assignmentDialog).toHaveCount(0);

    await generateMonth(request, '2026-12');
    await page.goto('/rosters/2026-12?view=brand');
    await page.getByLabel('Brand').selectOption('brand-novaskin');
    await expect(
      page.getByRole('link', { name: /NovaSkin Customer Support, 17 Dec 2026, 3 of 2, covered/ }),
    ).toBeVisible();

    await page.goto('/rosters/2026-12/changes');
    await page.getByLabel('Change type').selectOption('UNAVAILABILITY_ADD');
    await page.getByLabel('Employee').selectOption('emp-002');
    await page.getByLabel('Date').fill('2026-12-17');
    await page.getByRole('button', { name: 'Preview' }).click();
    await expect(page.getByText('Preview ready')).toBeVisible();

    const verdicts = page.getByRole('region', { name: 'Brand verdicts' });
    await expect(verdicts.getByText('NovaSkin', { exact: true })).toBeVisible();
    await expect(verdicts.getByText('DEGRADED')).toBeVisible();
    await expect(
      verdicts.getByText(/17 Dec 2026.*NovaSkin Customer Support.*Covered → At minimum/),
    ).toBeVisible();
    const delta = page.getByRole('region', { name: 'Conflict delta' });
    await expect(delta.getByText('No new shortfalls.')).toBeVisible();
    await expect(delta.getByText(/0 added/)).toBeVisible();

    await page.getByRole('button', { name: 'Save unavailability' }).click();
    await expect(page.getByText('Unavailability saved')).toBeVisible();
    await expect(page.getByText(/The roster is now DRAFT/)).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Conflict delta' }).getByText('No new shortfalls.'),
    ).toBeVisible();
    const rosterResponse = await request.get('/api/v1/rosters/2026-12');
    const rosterJson = (await rosterResponse.json()) as { roster: { status: string } };
    expect(rosterJson.roster.status).toBe('DRAFT');
  });

  test('E2E-05 configure a new brand/process/calendar/employee and generate January 2027', async ({
    page,
  }) => {
    await page.goto('/configure/calendars');
    await expect(page.getByRole('heading', { name: 'Calendars and holidays' })).toBeVisible();
    await page.getByRole('button', { name: 'New calendar' }).click();
    const calendarDialog = page.getByRole('dialog', { name: 'New calendar' });
    await calendarDialog.getByLabel(/Name/).fill('Aurora Calendar');
    await calendarDialog.getByRole('button', { name: 'Save' }).click();
    await expect(calendarDialog).toHaveCount(0);

    await page.goto('/configure/brands');
    await expect(
      page.getByRole('heading', { name: 'Brands, processes and process types' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'New process type' }).click();
    const typeDialog = page.getByRole('dialog', { name: 'New process type' });
    await typeDialog.getByLabel(/Name/).fill('Onboarding');
    await typeDialog.getByRole('button', { name: 'Save' }).click();
    await expect(typeDialog).toHaveCount(0);

    await page.getByRole('button', { name: 'New brand' }).click();
    const brandDialog = page.getByRole('dialog', { name: 'New brand' });
    await brandDialog.getByLabel(/Name/).fill('Aurora Labs');
    await brandDialog.getByRole('button', { name: 'Save' }).click();
    await expect(brandDialog).toHaveCount(0);

    await page.getByRole('button', { name: 'New process', exact: true }).click();
    const processDialog = page.getByRole('dialog', { name: 'New process' });
    await processDialog.getByLabel(/Brand/).selectOption({ label: 'Aurora Labs' });
    await processDialog.getByLabel(/Process type/).selectOption({ label: 'Onboarding' });
    await processDialog.getByLabel(/Calendar profile/).selectOption({ label: 'Aurora Calendar' });
    await processDialog.getByLabel(/Name/).fill('Aurora Labs Onboarding');
    await processDialog.getByRole('button', { name: 'Save' }).click();
    await expect(processDialog).toHaveCount(0);

    await page.goto('/configure/team');
    await page.getByRole('button', { name: 'New employee' }).click();
    const employeeDialog = page.getByRole('dialog', { name: 'New employee' });
    await employeeDialog.getByLabel(/Full name/).fill('Tara Sen');
    await employeeDialog.getByLabel(/Employee code/).fill('EMP-036');
    await employeeDialog.getByLabel('Pod').selectOption({ label: 'Pod Alpha' });
    await employeeDialog.getByLabel(/Weekly offs per week/).fill('0');
    await employeeDialog.getByRole('button', { name: 'Save' }).click();
    await expect(employeeDialog).toHaveCount(0);

    await page.goto('/configure/assignments');
    await page.getByRole('button', { name: 'New assignment' }).click();
    const assignmentDialog = page.getByRole('dialog', { name: 'New assignment' });
    await assignmentDialog.getByLabel(/Employee/).selectOption({ label: 'EMP-036 — Tara Sen' });
    await assignmentDialog
      .getByLabel(/Process/)
      .selectOption({ label: 'Aurora Labs Onboarding (Aurora Labs)' });
    await assignmentDialog.getByLabel(/Allocation %/).fill('100');
    await assignmentDialog.getByRole('button', { name: 'Save' }).click();
    await expect(assignmentDialog).toHaveCount(0);

    await page.goto('/rosters/2027-01');
    await expect(page.getByRole('heading', { name: 'Roster — 2027-01' })).toBeVisible();
    await page.getByRole('button', { name: 'Generate roster' }).click();
    const generateDialog = page.getByRole('dialog', { name: 'Generate roster' });
    await generateDialog.getByRole('button', { name: 'Generate', exact: true }).click();
    const resultDialog = page.getByRole('dialog', { name: 'Generation complete' });
    await expect(resultDialog).toBeVisible();
    await resultDialog.getByRole('button', { name: 'Close', exact: true }).click();

    await page.getByRole('tab', { name: 'Brand' }).click();
    await page.getByLabel('Brand').selectOption({ label: 'Aurora Labs' });
    await expect(
      page.getByRole('link', { name: /Aurora Labs Onboarding, 4 Jan 2027, 1 of 1, at minimum/ }),
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Company' }).click();
    await expect(page.getByRole('button', { name: 'Tara Sen, 4 Jan 2027, Working' })).toBeVisible();
  });

  test('E2E-06 conflict filters, rollup section, day inspector causes and audit drawer', async ({
    page,
    request,
  }) => {
    await generateMonth(request, '2026-12');
    const leave = await request.post('/api/v1/leaves', {
      data: {
        employeeId: 'emp-003',
        startDate: '2026-12-10',
        endDate: '2026-12-10',
        status: 'APPROVED',
        reason: null,
      },
    });
    expect(leave.status(), await leave.text()).toBe(201);

    await page.goto('/rosters/2026-12/conflicts');
    await expect(page.getByRole('heading', { name: 'Conflicts — 2026-12' })).toBeVisible();
    await expect(page.getByText('Error 7 · Warning 5 · Info 12')).toBeVisible();
    await expect(page.getByText('Cross-brand effects (1, not counted)')).toBeVisible();
    await page.getByText('Cross-brand effects (1, not counted)').click();
    await expect(page.getByText(/Rohan Patel is not working on 2026-12-10/)).toBeVisible();

    await page.getByLabel('Severity').selectOption('ERROR');
    await expect(page.locator('article')).toHaveCount(7);
    await page.getByLabel('Severity').selectOption('ALL');

    await page.getByLabel('Brand').selectOption({ label: 'Kaya Care' });
    await expect(
      page.getByRole('article', {
        name: /No one is available for Kaya Care Abandoned Cart on 2026-12-10/,
      }),
    ).toBeVisible();
    await expect(page.getByRole('article', { name: /Bloom & Co/ })).toHaveCount(0);

    await page.getByLabel('Brand').selectOption('');
    await page.getByLabel('Date').selectOption('2026-12-10');
    await expect(
      page.getByRole('article', {
        name: /No one is available for Kaya Care Abandoned Cart on 2026-12-10/,
      }),
    ).toBeVisible();
    await expect(page.getByRole('article', { name: /on 2026-12-18/ })).toHaveCount(0);

    await page.goto('/rosters/2026-12?view=brand');
    await page.getByLabel('Brand').selectOption('brand-kaya-care');
    await page.getByRole('link', { name: /Kaya Care NDR, 18 Dec 2026, 0 of 1, gap/ }).click();
    await expect(page).toHaveURL(/view=process/);
    const inspector = page.getByRole('dialog', { name: 'Kaya Care NDR · 18 Dec 2026' });
    await expect(inspector).toBeVisible();
    await expect(inspector.getByText('Causes')).toBeVisible();
    const causes = inspector.getByText('Causes').locator('..');
    await expect(causes.getByText(/Sana Khan — Unavailable/)).toBeVisible();

    await page.goto('/rosters/2026-12');
    await page.getByRole('button', { name: 'History' }).click();
    const history = page.getByRole('dialog', { name: 'History' });
    await expect(history).toBeVisible();
    await expect(history.getByText(/Generate 2026-12 \(FULL\)/)).toBeVisible();
    await expect(history.getByText(/Create leave/)).toBeVisible();
  });

  test('E2E-07 exports, formula neutralisation, invalid month and history pagination', async ({
    page,
    request,
  }) => {
    await generateMonth(request, '2026-12');

    const rosterCsvResponse = await request.get(
      '/api/v1/rosters/2026-12/export?type=roster&format=csv',
    );
    expect(rosterCsvResponse.status()).toBe(200);
    const rosterCsv = await rosterCsvResponse.text();
    const rosterLines = rosterCsv.split('\r\n').filter((line) => line.length > 0);
    expect(rosterLines[0]).toBe('employee_code,employee_name,pod,date,day_status,origin');
    const rosterJson = (await (await request.get('/api/v1/rosters/2026-12')).json()) as {
      roster: { id: string };
      entries: unknown[];
      conflicts: unknown[];
    };
    expect(rosterLines).toHaveLength(rosterJson.entries.length + 1);

    const conflictCsvResponse = await request.get(
      '/api/v1/rosters/2026-12/export?type=conflicts&format=csv',
    );
    expect(conflictCsvResponse.status()).toBe(200);
    const conflictCsv = await conflictCsvResponse.text();
    const conflictLines = conflictCsv.split('\r\n').filter((line) => line.length > 0);
    expect(conflictLines[0]).toBe(
      'severity,code,is_rollup,date,brand,process,employee,causes,explanation',
    );
    expect(conflictLines).toHaveLength(rosterJson.conflicts.length + 1);

    await page.goto('/rosters/2026-12');
    await expect(page.getByRole('heading', { name: 'Roster — 2026-12' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Export CSV' })).toHaveAttribute(
      'href',
      '/api/v1/rosters/2026-12/export?type=roster&format=csv',
    );
    await expect(page.locator('button[aria-haspopup="dialog"]')).toHaveCount(
      rosterJson.entries.length,
    );
    await page.goto('/rosters/2026-12/conflicts');
    await expect(page.getByRole('link', { name: 'Export CSV' })).toHaveAttribute(
      'href',
      '/api/v1/rosters/2026-12/export?type=conflicts&format=csv',
    );

    expect(
      (await request.patch('/api/v1/brands/brand-bloom-co', { data: { name: '=Bloom' } })).status(),
    ).toBe(200);
    expect(
      (
        await request.patch('/api/v1/employees/emp-008', { data: { fullName: '=Nisha Kulkarni' } })
      ).status(),
    ).toBe(200);
    expect(
      (await request.patch('/api/v1/pods/pod-bravo', { data: { name: '=Bravo' } })).status(),
    ).toBe(200);

    const rosterCsv2 = await (
      await request.get('/api/v1/rosters/2026-12/export?type=roster&format=csv')
    ).text();
    expect(rosterCsv2).toContain("'=Nisha Kulkarni");
    expect(rosterCsv2).toContain("'=Bravo");
    expect(rosterCsv2.split('\r\n').some((line) => line.startsWith('='))).toBe(false);
    const conflictCsv2 = await (
      await request.get('/api/v1/rosters/2026-12/export?type=conflicts&format=csv')
    ).text();
    expect(conflictCsv2).toContain("'=Bloom");
    expect(conflictCsv2.split('\r\n').some((line) => line.startsWith('='))).toBe(false);

    const invalid = await page.goto('/rosters/2026-13');
    expect(invalid?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

    await addAuditEntries(rosterJson.roster.id, 55, 'loadmore');
    await page.goto('/rosters/2026-12');
    await page.getByRole('button', { name: 'History' }).click();
    const history = page.getByRole('dialog', { name: 'History' });
    await expect(history).toBeVisible();
    await expect(history.locator('ol > li')).toHaveCount(50);
    await history.getByRole('button', { name: 'Load more' }).click();
    await expect(history.locator('ol > li')).toHaveCount(56);
  });
});
