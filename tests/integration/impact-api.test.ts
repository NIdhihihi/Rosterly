import { afterAll, beforeEach, expect, it } from 'vitest';
import * as collectionRoute from '@/app/api/v1/[resource]/route';
import * as impactRoute from '@/app/api/v1/impact-preview/route';
import * as generateRoute from '@/app/api/v1/rosters/generate/route';
import {
  MINIMAL_IDS,
  dbTestsEnabled,
  describeDb,
  expectApiError,
  jsonRequest,
  params,
  readJson,
  seedMinimalConfig,
  testPrisma,
} from '../setup/integration';

interface ConflictDto {
  id: string;
  code: string;
  severity: string;
  isRollup: boolean;
  scope: { processId?: string; date?: string; employeeId?: string };
  causes: Array<{ type: string; employeeId?: string }>;
  suggestions: Array<{ type: string; summaryParams?: Record<string, string | number> }>;
}

interface VerdictDto {
  brandId: string;
  brandName: string;
  verdict: string;
  reasons: Array<{ processId: string; date: string; before: string; after: string }>;
}

interface ImpactReportDto {
  added: ConflictDto[];
  removed: ConflictDto[];
  unchangedCount: number;
  perBrandVerdicts: VerdictDto[];
  crossBrand: unknown[];
}

interface PreviewBody {
  month: string;
  impact: ImpactReportDto;
}

interface ItemBody<T> {
  item: T;
  impact?: unknown;
}

async function generateMonth(month: string): Promise<void> {
  const response = await generateRoute.POST(
    jsonRequest('/api/v1/rosters/generate', {
      method: 'POST',
      body: { month, mode: 'FULL' },
    }),
  );
  expect(response.status).toBe(201);
}

async function createRegularEmployee(code: string, fullName: string): Promise<string> {
  const employeeRes = await collectionRoute.POST(
    jsonRequest('/api/v1/employees', {
      method: 'POST',
      body: {
        fullName,
        employeeCode: code,
        podId: MINIMAL_IDS.pod,
        weeklyOffPolicy: 'FLEXIBLE',
        fixedWeeklyOffWeekdays: [],
        preferredWeeklyOffWeekdays: [],
      },
    }),
    params({ resource: 'employees' }),
  );
  expect(employeeRes.status).toBe(201);
  const employeeId = (await readJson<ItemBody<{ id: string }>>(employeeRes)).item.id;
  const assignmentRes = await collectionRoute.POST(
    jsonRequest('/api/v1/assignments', {
      method: 'POST',
      body: { employeeId, processId: MINIMAL_IDS.processMin, allocationPercent: 100 },
    }),
    params({ resource: 'assignments' }),
  );
  expect(assignmentRes.status).toBe(201);
  return employeeId;
}

async function preview(
  month: string,
  type: string,
  payload: Record<string, unknown>,
): Promise<Response> {
  return impactRoute.POST(
    jsonRequest('/api/v1/impact-preview', {
      method: 'POST',
      body: { month, change: { type, payload } },
    }),
  );
}

function verdictOf(report: ImpactReportDto, brandId: string): VerdictDto {
  const verdict = report.perBrandVerdicts.find((item) => item.brandId === brandId);
  if (!verdict) throw new Error(`Missing verdict for ${brandId}`);
  return verdict;
}

function approvedLeave(employeeId: string, date: string): Record<string, unknown> {
  return { employeeId, startDate: date, endDate: date, status: 'APPROVED' };
}

afterAll(async () => {
  if (dbTestsEnabled) await testPrisma().$disconnect();
});

describeDb('TC-24 impact preview', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-24 previews a BREACHED leave with a backup suggestion and writes nothing', async () => {
    await generateMonth('2026-12');
    const prisma = testPrisma();
    const beforeRoster = await prisma.roster.findUniqueOrThrow({ where: { month: '2026-12' } });
    const beforeEntries = await prisma.rosterEntry.count();
    const beforeAudit = await prisma.auditEntry.count();
    const beforeLeaves = await prisma.leave.count();

    const response = await preview(
      '2026-12',
      'LEAVE_ADD',
      approvedLeave(MINIMAL_IDS.employeeA, '2026-12-10'),
    );
    expect(response.status).toBe(200);
    const body = await readJson<PreviewBody>(response);
    expect(body.month).toBe('2026-12');

    const brandMin = verdictOf(body.impact, MINIMAL_IDS.brandMin);
    expect(brandMin.verdict).toBe('BREACHED');
    expect(brandMin.reasons).toContainEqual({
      processId: MINIMAL_IDS.processMin,
      date: '2026-12-10',
      before: 'AT_MINIMUM',
      after: 'GAP',
    });
    const brandOther = verdictOf(body.impact, MINIMAL_IDS.brandOther);
    expect(brandOther.verdict).toBe('MAINTAINED');
    expect(brandOther.reasons).toEqual([]);

    expect(body.impact.removed).toEqual([]);
    const added = body.impact.added.find(
      (conflict) =>
        conflict.code === 'NO_COVERAGE' &&
        conflict.scope.processId === MINIMAL_IDS.processMin &&
        conflict.scope.date === '2026-12-10',
    );
    if (!added) throw new Error('Missing added NO_COVERAGE conflict');
    expect(added.causes).toContainEqual({ type: 'LEAVE', employeeId: MINIMAL_IDS.employeeA });
    expect(added.suggestions.some((suggestion) => suggestion.type === 'BACKUP_COVER')).toBe(true);

    const afterRoster = await prisma.roster.findUniqueOrThrow({ where: { month: '2026-12' } });
    expect(afterRoster.revision).toBe(beforeRoster.revision);
    expect(afterRoster.status).toBe(beforeRoster.status);
    expect(await prisma.rosterEntry.count()).toBe(beforeEntries);
    expect(await prisma.auditEntry.count()).toBe(beforeAudit);
    expect(await prisma.leave.count()).toBe(beforeLeaves);

    const unknownMonth = await preview(
      '2027-01',
      'LEAVE_ADD',
      approvedLeave(MINIMAL_IDS.employeeA, '2027-01-10'),
    );
    await expectApiError(unknownMonth, 404, 'NOT_FOUND');

    const badPayload = await preview('2026-12', 'LEAVE_ADD', {
      employeeId: MINIMAL_IDS.employeeA,
    });
    await expectApiError(badPayload, 400, 'VALIDATION_ERROR');
  });
});

describeDb('TC-26 impact preview verdicts', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-26 returns BREACHED for a single regular employee and keeps unaffected brands MAINTAINED', async () => {
    await generateMonth('2026-12');
    const response = await preview(
      '2026-12',
      'LEAVE_ADD',
      approvedLeave(MINIMAL_IDS.employeeA, '2026-12-10'),
    );
    expect(response.status).toBe(200);
    const body = await readJson<PreviewBody>(response);
    expect(verdictOf(body.impact, MINIMAL_IDS.brandMin).verdict).toBe('BREACHED');
    const unaffected = verdictOf(body.impact, MINIMAL_IDS.brandOther);
    expect(unaffected).toMatchObject({ verdict: 'MAINTAINED', reasons: [] });
  });

  it('TC-26 returns MAINTAINED when three regular employees share the process', async () => {
    await createRegularEmployee('EMP-D', 'Drew Four');
    await createRegularEmployee('EMP-E', 'Ellis Five');
    await generateMonth('2026-12');
    const response = await preview(
      '2026-12',
      'LEAVE_ADD',
      approvedLeave(MINIMAL_IDS.employeeA, '2026-12-10'),
    );
    expect(response.status).toBe(200);
    const body = await readJson<PreviewBody>(response);
    const brandMin = verdictOf(body.impact, MINIMAL_IDS.brandMin);
    expect(brandMin.verdict).toBe('MAINTAINED');
    expect(brandMin.reasons).toEqual([]);
    expect(verdictOf(body.impact, MINIMAL_IDS.brandOther)).toMatchObject({
      verdict: 'MAINTAINED',
      reasons: [],
    });
    expect(body.impact.added).toEqual([]);
  });

  it('TC-26 returns DEGRADED when surplus staff drops to the minimum', async () => {
    await createRegularEmployee('EMP-D', 'Drew Four');
    await generateMonth('2026-12');
    const response = await preview(
      '2026-12',
      'LEAVE_ADD',
      approvedLeave(MINIMAL_IDS.employeeA, '2026-12-10'),
    );
    expect(response.status).toBe(200);
    const body = await readJson<PreviewBody>(response);
    const brandMin = verdictOf(body.impact, MINIMAL_IDS.brandMin);
    expect(brandMin.verdict).toBe('DEGRADED');
    expect(brandMin.reasons).toContainEqual({
      processId: MINIMAL_IDS.processMin,
      date: '2026-12-10',
      before: 'COVERED',
      after: 'AT_MINIMUM',
    });
    expect(body.impact.added).toEqual([]);
    expect(verdictOf(body.impact, MINIMAL_IDS.brandOther)).toMatchObject({
      verdict: 'MAINTAINED',
      reasons: [],
    });
  });

  it('TC-26 returns MAINTAINED when a process is already AT_MINIMUM and stays there', async () => {
    await generateMonth('2026-12');
    const response = await preview(
      '2026-12',
      'LEAVE_ADD',
      approvedLeave(MINIMAL_IDS.employeeB, '2026-12-10'),
    );
    expect(response.status).toBe(200);
    const body = await readJson<PreviewBody>(response);
    const brandMin = verdictOf(body.impact, MINIMAL_IDS.brandMin);
    expect(brandMin.verdict).toBe('MAINTAINED');
    expect(brandMin.reasons).toEqual([]);
    expect(body.impact.added).toEqual([]);
  });
});
