import { afterAll, beforeEach, expect, it } from 'vitest';
import * as collectionRoute from '@/app/api/v1/[resource]/route';
import * as itemRoute from '@/app/api/v1/[resource]/[id]/route';
import * as auditRoute from '@/app/api/v1/rosters/[month]/audit/route';
import * as suggestionsRoute from '@/app/api/v1/rosters/[month]/conflicts/[conflictId]/suggestions/route';
import * as coverItemRoute from '@/app/api/v1/rosters/[month]/covers/[coverId]/route';
import * as coversRoute from '@/app/api/v1/rosters/[month]/covers/route';
import * as entriesRoute from '@/app/api/v1/rosters/[month]/entries/route';
import * as exportRoute from '@/app/api/v1/rosters/[month]/export/route';
import * as monthRoute from '@/app/api/v1/rosters/[month]/route';
import * as publishRoute from '@/app/api/v1/rosters/[month]/publish/route';
import * as unpublishRoute from '@/app/api/v1/rosters/[month]/unpublish/route';
import * as generateRoute from '@/app/api/v1/rosters/generate/route';
import * as rostersRoute from '@/app/api/v1/rosters/route';
import {
  dbTestsEnabled,
  describeDb,
  expectApiError,
  jsonRequest,
  params,
  readJson,
  seedMinimalConfig,
  seedSeedDataset,
  testPrisma,
} from '../setup/integration';

interface EntryDto {
  id: string;
  employeeId: string;
  date: string;
  status: string;
  origin: string;
}

interface CoverDto {
  id: string;
  processId: string;
  employeeId: string;
  date: string;
  allocationPercent: number;
  origin: string;
}

interface SuggestionDto {
  type: string;
  summaryParams: Record<string, string | number>;
  delta?: {
    added: { errors: number; warnings: number };
    removed: { errors: number; warnings: number };
    unchanged: number;
  };
}

interface ConflictDto {
  id: string;
  code: string;
  severity: string;
  isRollup: boolean;
  scope: {
    processId?: string;
    date?: string;
    employeeId?: string;
    brandId?: string;
    brandIds?: string[];
  };
  causes: Array<{ type: string; employeeId?: string }>;
  explanation: string;
  explanationParams: Record<string, string | number>;
  suggestions: SuggestionDto[];
}

interface RosterDto {
  id: string;
  month: string;
  status: string;
  revision: number;
  publishedAt: string | null;
}

interface RosterBody {
  roster: RosterDto;
  entries: EntryDto[];
  covers: CoverDto[];
  coverage: unknown;
  conflicts: ConflictDto[];
}

interface GenerateBody {
  roster: RosterDto;
  entries: EntryDto[];
  covers: CoverDto[];
  conflicts: ConflictDto[];
  summary: unknown;
}

interface DeltaDto {
  added: ConflictDto[];
  removed: ConflictDto[];
  unchangedCount: number;
}

interface EntriesPatchBody {
  revision: number;
  entries: EntryDto[];
  delta: DeltaDto;
  conflicts: ConflictDto[];
}

interface CoverMutationBody {
  revision: number;
  cover?: CoverDto;
  entries: EntryDto[];
  delta: DeltaDto;
  conflicts: ConflictDto[];
}

interface AuditItem {
  id: string;
  rosterId: string | null;
  kind: string;
  summary: string;
  payload: Record<string, unknown>;
  actor: string;
  createdAt: string;
}

interface AuditBody {
  items: AuditItem[];
  nextCursor: string | null;
}

interface ItemBody<T> {
  item: T;
  impact?: Array<{ month: string; impact: unknown }>;
}

function entryOf(body: { entries: EntryDto[] }, employeeId: string, date: string): EntryDto {
  const entry = body.entries.find((item) => item.employeeId === employeeId && item.date === date);
  if (!entry) throw new Error(`Missing entry ${employeeId} ${date}`);
  return entry;
}

function conflictOf(
  conflicts: ConflictDto[],
  predicate: (conflict: ConflictDto) => boolean,
): ConflictDto {
  const conflict = conflicts.find(predicate);
  if (!conflict) throw new Error('Missing expected conflict');
  return conflict;
}

async function generateMonth(
  month: string,
  extra: Record<string, unknown> = {},
): Promise<GenerateBody> {
  const response = await generateRoute.POST(
    jsonRequest('/api/v1/rosters/generate', {
      method: 'POST',
      body: { month, mode: 'FULL', ...extra },
    }),
  );
  expect(response.status).toBe(201);
  return readJson<GenerateBody>(response);
}

async function getRosterBody(month: string, query = ''): Promise<RosterBody> {
  const response = await monthRoute.GET(
    jsonRequest(`/api/v1/rosters/${month}${query}`),
    params({ month }),
  );
  expect(response.status).toBe(200);
  return readJson<RosterBody>(response);
}

async function getAudit(month: string, query = ''): Promise<AuditBody> {
  const response = await auditRoute.GET(
    jsonRequest(`/api/v1/rosters/${month}/audit${query}`),
    params({ month }),
  );
  expect(response.status).toBe(200);
  return readJson<AuditBody>(response);
}

async function createApprovedLeave(
  employeeId: string,
  startDate: string,
  endDate: string,
): Promise<{ item: { id: string; status: string }; impact: Array<{ month: string }> }> {
  const response = await collectionRoute.POST(
    jsonRequest('/api/v1/leaves', {
      method: 'POST',
      body: { employeeId, startDate, endDate, status: 'APPROVED' },
    }),
    params({ resource: 'leaves' }),
  );
  expect(response.status).toBe(201);
  return readJson<{ item: { id: string; status: string }; impact: Array<{ month: string }> }>(
    response,
  );
}

afterAll(async () => {
  if (dbTestsEnabled) await testPrisma().$disconnect();
});

describeDb('TC-31 seed dataset checks through the API', () => {
  beforeEach(async () => {
    await seedSeedDataset();
  });

  it('TC-31 checks seeded counts and generates the December 2026 baseline', async () => {
    const prisma = testPrisma();
    expect(await prisma.employee.count()).toBe(34);
    const pods = await prisma.pod.findMany();
    expect(pods).toHaveLength(5);
    expect(pods.every((pod) => pod.isActive && pod.leadEmployee !== null)).toBe(true);
    expect(await prisma.brand.count()).toBe(15);
    expect(await prisma.processType.count()).toBe(4);
    expect(await prisma.calendarProfile.count()).toBe(3);
    expect(await prisma.calendarProfileDay.count()).toBe(21);
    expect(await prisma.process.count()).toBe(32);
    expect(await prisma.assignment.count()).toBe(57);
    const overrides = await prisma.requirementOverride.findMany();
    expect(overrides).toHaveLength(4);
    expect(overrides.filter((override) => override.scope === 'DATE')).toHaveLength(3);
    expect(overrides.filter((override) => override.scope === 'WEEKDAY')).toHaveLength(1);
    const holidays = await prisma.holiday.findMany();
    expect(holidays.map((holiday) => holiday.date).sort()).toEqual([
      '2026-12-25',
      '2027-01-01',
      '2027-01-26',
    ]);
    const leaves = await prisma.leave.findMany();
    const leavesWithStatus = (status: string) =>
      leaves.filter((leave) => leave.status === status).length;
    expect(leaves).toHaveLength(10);
    expect(leavesWithStatus('APPROVED')).toBe(5);
    expect(leavesWithStatus('REQUESTED')).toBe(3);
    expect(leavesWithStatus('REJECTED')).toBe(1);
    expect(leavesWithStatus('CANCELLED')).toBe(1);
    const compOffs = await prisma.compOff.findMany();
    expect(compOffs).toHaveLength(3);
    expect(compOffs.filter((item) => item.status === 'APPROVED')).toHaveLength(2);
    expect(await prisma.unavailability.count()).toBe(2);
    expect(await prisma.setting.count()).toBe(9);

    const generated = await generateMonth('2026-12');
    expect(generated.roster).toMatchObject({ month: '2026-12', status: 'DRAFT', revision: 1 });
    expect(generated.roster.publishedAt).toBeNull();
    expect(generated.entries).toHaveLength(34 * 31);
    expect(generated.covers.every((cover) => cover.origin === 'GENERATED')).toBe(true);

    const errors = generated.conflicts.filter(
      (conflict) => conflict.severity === 'ERROR' && !conflict.isRollup,
    );
    expect(errors).toHaveLength(5);
    expect(new Set(errors.map((conflict) => conflict.code))).toEqual(
      new Set(['NO_COVERAGE', 'BELOW_MINIMUM', 'INFEASIBLE_REQUIREMENT']),
    );

    const bloomCs = conflictOf(
      errors,
      (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.processId === 'proc-bloom-cs',
    );
    expect(bloomCs.scope.date).toBe('2026-12-10');
    expect(bloomCs.causes).toContainEqual({ type: 'LEAVE', employeeId: 'emp-008' });
    expect(bloomCs.suggestions[0]?.type).toBe('BACKUP_COVER');
    expect(bloomCs.suggestions[0]?.summaryParams.employeeName).toBe('Priya Sen');

    const bloomAcc = conflictOf(
      errors,
      (conflict) =>
        conflict.code === 'NO_COVERAGE' && conflict.scope.processId === 'proc-bloom-acc',
    );
    expect(bloomAcc.scope.date).toBe('2026-12-10');
    expect(bloomAcc.suggestions[0]?.summaryParams.employeeName).toBe('Nikhil Jain');

    const nova = conflictOf(
      errors,
      (conflict) =>
        conflict.code === 'BELOW_MINIMUM' && conflict.scope.processId === 'proc-novaskin-cs',
    );
    expect(nova.scope.date).toBe('2026-12-15');
    expect(nova.explanationParams).toMatchObject({ available: 1, required: 2 });
    expect(nova.causes).toContainEqual({ type: 'LEAVE', employeeId: 'emp-001' });
    expect(nova.suggestions[0]?.summaryParams.employeeName).toBe('Sneha Reddy');

    const kayaNdr = conflictOf(
      errors,
      (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.processId === 'proc-kaya-ndr',
    );
    expect(kayaNdr.scope.date).toBe('2026-12-18');
    expect(kayaNdr.causes).toContainEqual({ type: 'UNAVAILABLE', employeeId: 'emp-005' });
    expect(kayaNdr.suggestions[0]?.summaryParams.employeeName).toBe('Sameer Ali');

    const glow = conflictOf(
      errors,
      (conflict) =>
        conflict.code === 'INFEASIBLE_REQUIREMENT' &&
        conflict.scope.processId === 'proc-glowmint-cs',
    );
    expect(glow.scope.date).toBe('2026-12-31');
    expect(glow.explanationParams).toMatchObject({ required: 2, assigned: 1 });
    expect(
      glow.suggestions.some(
        (suggestion) =>
          suggestion.type === 'ADD_ASSIGNMENT' || suggestion.type === 'MANUAL_ESCALATION',
      ),
    ).toBe(true);

    expect(generated.conflicts.some((conflict) => conflict.code === 'CROSS_BRAND_GAP')).toBe(false);
    expect(
      generated.conflicts.some(
        (conflict) =>
          conflict.code === 'WEEKLY_OFF_QUOTA_VIOLATION' ||
          conflict.code === 'UNSTAFFED_PROCESS' ||
          conflict.code === 'OVERLAPPING_ASSIGNMENT',
      ),
    ).toBe(false);

    const infos = generated.conflicts.filter(
      (conflict) => conflict.code === 'SINGLE_POINT_OF_FAILURE',
    );
    expect(infos).toHaveLength(12);
    expect(infos.every((conflict) => conflict.severity === 'INFO')).toBe(true);
    const warnings = generated.conflicts.filter((conflict) => conflict.severity === 'WARNING');
    expect(warnings.length).toBeLessThanOrEqual(5);

    expect(entryOf(generated, 'emp-003', '2026-12-25').status).toBe('WORKING');
    expect(entryOf(generated, 'emp-013', '2026-12-13')).toMatchObject({
      status: 'NON_OPERATING',
      origin: 'INPUT_LOCKED',
    });
    expect(entryOf(generated, 'emp-007', '2026-12-06').status).not.toBe('WORKING');

    const roster = await getRosterBody('2026-12');
    expect(roster.roster).toMatchObject({ status: 'DRAFT', revision: 1 });
    expect(roster.entries).toHaveLength(1054);
    expect(roster.conflicts).toHaveLength(generated.conflicts.length);

    const filtered = await getRosterBody('2026-12', '?severity=ERROR');
    expect(filtered.conflicts).toHaveLength(5);
    expect(filtered.conflicts.every((conflict) => conflict.severity === 'ERROR')).toBe(true);

    const list = await rostersRoute.GET(jsonRequest('/api/v1/rosters'));
    expect(list.status).toBe(200);
    const listBody = await readJson<{ items: Array<{ month: string; revision: number }> }>(list);
    expect(listBody.items.some((item) => item.month === '2026-12')).toBe(true);
  });
});

describeDb('TC-19 publish gate and unpublish', () => {
  it('TC-19 blocks publish with non-rollup errors, then publishes and unpublishes a clean roster', async () => {
    await seedSeedDataset();
    await generateMonth('2026-12');
    const blocked = await publishRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/publish', {
        method: 'POST',
        body: { expectedRevision: 1 },
      }),
      params({ month: '2026-12' }),
    );
    const blockedError = await expectApiError(blocked, 422, 'ROSTER_NOT_PUBLISHABLE');
    const details = blockedError.details as { conflicts: ConflictDto[] };
    expect(details.conflicts).toHaveLength(5);
    expect(
      details.conflicts.every((conflict) => conflict.severity === 'ERROR' && !conflict.isRollup),
    ).toBe(true);
    const afterBlocked = await getRosterBody('2026-12');
    expect(afterBlocked.roster).toMatchObject({
      status: 'DRAFT',
      revision: 1,
      publishedAt: null,
    });
    const blockedAudit = await getAudit('2026-12');
    expect(blockedAudit.items.map((item) => item.kind)).toEqual(['GENERATE']);

    await seedMinimalConfig();
    await generateMonth('2026-12');
    const publish = await publishRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/publish', {
        method: 'POST',
        body: { expectedRevision: 1 },
      }),
      params({ month: '2026-12' }),
    );
    expect(publish.status).toBe(200);
    const published = await readJson<{ roster: RosterDto }>(publish);
    expect(published.roster.status).toBe('PUBLISHED');
    expect(published.roster.revision).toBe(2);
    expect(published.roster.publishedAt).toBeTruthy();

    const publishAudit = await getAudit('2026-12');
    expect(publishAudit.items[0]?.kind).toBe('PUBLISH');

    const unpublish = await unpublishRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/unpublish', {
        method: 'POST',
        body: { expectedRevision: 2 },
      }),
      params({ month: '2026-12' }),
    );
    expect(unpublish.status).toBe(200);
    const unpublished = await readJson<{ roster: RosterDto }>(unpublish);
    expect(unpublished.roster.status).toBe('DRAFT');
    expect(unpublished.roster.publishedAt).toBeNull();
    expect(unpublished.roster.revision).toBe(3);

    const unpublishAudit = await getAudit('2026-12');
    expect(unpublishAudit.items[0]?.kind).toBe('UNPUBLISH');

    const again = await unpublishRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/unpublish', {
        method: 'POST',
        body: { expectedRevision: 3 },
      }),
      params({ month: '2026-12' }),
    );
    await expectApiError(again, 409, 'CONFLICT');
  });
});

describeDb('TC-18 manual edit and covers', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-18 toggles an editable day with delta, audit and rejects a locked edit', async () => {
    await generateMonth('2026-12');
    const initial = await getRosterBody('2026-12');
    expect(entryOf(initial, 'emp-a', '2026-12-05')).toMatchObject({
      status: 'WORKING',
      origin: 'GENERATED',
    });

    const off = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: {
          expectedRevision: 1,
          changes: [{ employeeId: 'emp-a', date: '2026-12-05', status: 'WEEKLY_OFF' }],
        },
      }),
      params({ month: '2026-12' }),
    );
    expect(off.status).toBe(200);
    const offBody = await readJson<EntriesPatchBody>(off);
    expect(offBody.revision).toBe(2);
    expect(offBody.entries).toEqual([
      expect.objectContaining({
        employeeId: 'emp-a',
        date: '2026-12-05',
        status: 'WEEKLY_OFF',
        origin: 'MANUAL',
      }),
    ]);
    expect(
      offBody.delta.added.some(
        (conflict) =>
          conflict.code === 'NO_COVERAGE' &&
          conflict.scope.processId === 'proc-min' &&
          conflict.scope.date === '2026-12-05' &&
          !conflict.isRollup,
      ),
    ).toBe(true);
    expect(offBody.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'NO_COVERAGE',
          scope: expect.objectContaining({ processId: 'proc-min', date: '2026-12-05' }),
        }),
      ]),
    );

    const afterOff = await getRosterBody('2026-12');
    expect(afterOff.roster).toMatchObject({ status: 'DRAFT', revision: 2 });
    expect(entryOf(afterOff, 'emp-a', '2026-12-05')).toMatchObject({
      status: 'WEEKLY_OFF',
      origin: 'MANUAL',
    });
    const offAudit = await getAudit('2026-12');
    expect(offAudit.items[0]?.kind).toBe('MANUAL_EDIT');
    expect(offAudit.items[0]?.actor).toBe('demo');
    expect(offAudit.items[0]?.rosterId).toBe(afterOff.roster.id);

    const back = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: {
          expectedRevision: 2,
          changes: [{ employeeId: 'emp-a', date: '2026-12-05', status: 'WORKING' }],
        },
      }),
      params({ month: '2026-12' }),
    );
    expect(back.status).toBe(200);
    const backBody = await readJson<EntriesPatchBody>(back);
    expect(backBody.revision).toBe(3);
    expect(
      backBody.delta.removed.some(
        (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.date === '2026-12-05',
      ),
    ).toBe(true);

    await createApprovedLeave('emp-a', '2026-12-10', '2026-12-10');
    const withLeave = await getRosterBody('2026-12');
    expect(withLeave.roster.revision).toBe(3);
    expect(entryOf(withLeave, 'emp-a', '2026-12-10')).toMatchObject({
      status: 'LEAVE',
      origin: 'INPUT_LOCKED',
    });
    const beforeLockedAttempt = await getAudit('2026-12');
    expect(beforeLockedAttempt.items).toHaveLength(4);

    const locked = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: {
          expectedRevision: 3,
          changes: [
            { employeeId: 'emp-a', date: '2026-12-11', status: 'WEEKLY_OFF' },
            { employeeId: 'emp-a', date: '2026-12-10', status: 'WEEKLY_OFF' },
          ],
        },
      }),
      params({ month: '2026-12' }),
    );
    const lockedError = await expectApiError(locked, 422, 'LOCKED_ENTRY');
    expect(lockedError.details).toMatchObject({ employeeId: 'emp-a', date: '2026-12-10' });
    const afterLocked = await getRosterBody('2026-12');
    expect(afterLocked.roster.revision).toBe(3);
    expect(entryOf(afterLocked, 'emp-a', '2026-12-11')).toMatchObject({
      status: 'WORKING',
      origin: 'GENERATED',
    });
    expect((await getAudit('2026-12')).items).toHaveLength(4);
  });

  it('TC-18 adds and removes a cover for a backup-only employee', async () => {
    await generateMonth('2026-12');
    const initial = await getRosterBody('2026-12');
    const initialEntry = entryOf(initial, 'emp-b', '2026-12-07');

    const add = await coversRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/covers', {
        method: 'POST',
        body: {
          expectedRevision: 1,
          processId: 'proc-min',
          employeeId: 'emp-b',
          date: '2026-12-07',
        },
      }),
      params({ month: '2026-12' }),
    );
    expect(add.status).toBe(201);
    const added = await readJson<CoverMutationBody>(add);
    expect(added.revision).toBe(2);
    expect(added.cover).toMatchObject({
      processId: 'proc-min',
      employeeId: 'emp-b',
      date: '2026-12-07',
      allocationPercent: 50,
      origin: 'MANUAL',
    });
    if (!added.cover) throw new Error('Missing cover');
    expect(added.entries).toEqual([
      expect.objectContaining({
        employeeId: 'emp-b',
        date: '2026-12-07',
        status: 'WORKING',
        origin: 'MANUAL',
      }),
    ]);

    const withCover = await getRosterBody('2026-12');
    expect(withCover.roster).toMatchObject({ status: 'DRAFT', revision: 2 });
    expect(withCover.covers).toHaveLength(1);
    expect(entryOf(withCover, 'emp-b', '2026-12-07')).toMatchObject({
      status: 'WORKING',
      origin: 'MANUAL',
    });

    const remove = await coverItemRoute.DELETE(
      jsonRequest(`/api/v1/rosters/2026-12/covers/${added.cover.id}?expectedRevision=2`, {
        method: 'DELETE',
      }),
      params({ month: '2026-12', coverId: added.cover.id }),
    );
    expect(remove.status).toBe(200);
    const removed = await readJson<CoverMutationBody>(remove);
    expect(removed.revision).toBe(3);
    expect(removed.entries).toEqual([
      expect.objectContaining({
        employeeId: 'emp-b',
        date: '2026-12-07',
        status: initialEntry.status,
        origin: initialEntry.origin,
      }),
    ]);

    const afterRemove = await getRosterBody('2026-12');
    expect(afterRemove.covers).toHaveLength(0);
    expect(entryOf(afterRemove, 'emp-b', '2026-12-07')).toMatchObject({
      status: initialEntry.status,
      origin: initialEntry.origin,
    });
    const audit = await getAudit('2026-12');
    expect(audit.items.slice(0, 2).map((item) => item.kind)).toEqual(['COVER_REMOVE', 'COVER_ADD']);
  });
});

describeDb('TC-25 availability and config changes recompute rosters', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-25 approves, rejects and deletes a leave and recomputes locked entries', async () => {
    await generateMonth('2026-12');
    const initial = await getRosterBody('2026-12');
    const initialEntry = entryOf(initial, 'emp-a', '2026-12-15');

    const created = await collectionRoute.POST(
      jsonRequest('/api/v1/leaves', {
        method: 'POST',
        body: { employeeId: 'emp-a', startDate: '2026-12-15', endDate: '2026-12-16' },
      }),
      params({ resource: 'leaves' }),
    );
    expect(created.status).toBe(201);
    const createdBody = await readJson<{
      item: { id: string; status: string };
      impact: Array<{ month: string }>;
    }>(created);
    expect(createdBody.item.status).toBe('REQUESTED');
    expect(createdBody.impact).toEqual([]);
    const leaveId = createdBody.item.id;
    expect((await getRosterBody('2026-12')).roster.revision).toBe(1);
    expect((await getAudit('2026-12')).items).toHaveLength(1);

    const approved = await itemRoute.PATCH(
      jsonRequest(`/api/v1/leaves/${leaveId}`, {
        method: 'PATCH',
        body: { status: 'APPROVED' },
      }),
      params({ resource: 'leaves', id: leaveId }),
    );
    expect(approved.status).toBe(200);
    const approvedBody = await readJson<{
      item: { status: string };
      impact: Array<{ month: string }>;
    }>(approved);
    expect(approvedBody.item.status).toBe('APPROVED');
    expect(approvedBody.impact.map((entry) => entry.month)).toEqual(['2026-12']);

    const withLeave = await getRosterBody('2026-12');
    expect(withLeave.roster).toMatchObject({ status: 'DRAFT', revision: 1 });
    expect(entryOf(withLeave, 'emp-a', '2026-12-15')).toMatchObject({
      status: 'LEAVE',
      origin: 'INPUT_LOCKED',
    });
    expect(entryOf(withLeave, 'emp-a', '2026-12-16')).toMatchObject({
      status: 'LEAVE',
      origin: 'INPUT_LOCKED',
    });
    expect(
      withLeave.conflicts.some(
        (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.date === '2026-12-15',
      ),
    ).toBe(true);
    expect((await getAudit('2026-12')).items[0]?.kind).toBe('AVAILABILITY_CHANGE');

    const rejected = await itemRoute.PATCH(
      jsonRequest(`/api/v1/leaves/${leaveId}`, {
        method: 'PATCH',
        body: { status: 'REJECTED' },
      }),
      params({ resource: 'leaves', id: leaveId }),
    );
    expect(rejected.status).toBe(200);
    const rejectedBody = await readJson<{
      item: { status: string };
      impact: Array<{ month: string }>;
    }>(rejected);
    expect(rejectedBody.item.status).toBe('REJECTED');
    expect(rejectedBody.impact.map((entry) => entry.month)).toEqual(['2026-12']);

    const afterReject = await getRosterBody('2026-12');
    expect(entryOf(afterReject, 'emp-a', '2026-12-15')).toMatchObject({
      status: initialEntry.status,
      origin: initialEntry.origin,
    });
    expect(
      afterReject.conflicts.some(
        (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.date === '2026-12-15',
      ),
    ).toBe(false);

    const deleted = await itemRoute.DELETE(
      jsonRequest(`/api/v1/leaves/${leaveId}`, { method: 'DELETE' }),
      params({ resource: 'leaves', id: leaveId }),
    );
    expect(deleted.status).toBe(204);
    const missing = await itemRoute.GET(
      jsonRequest(`/api/v1/leaves/${leaveId}`),
      params({ resource: 'leaves', id: leaveId }),
    );
    await expectApiError(missing, 404, 'NOT_FOUND');
    expect((await getAudit('2026-12')).items).toHaveLength(3);
  });

  it('TC-25 applies a multi-month leave and a saved process change to both rosters', async () => {
    await generateMonth('2026-12');
    await generateMonth('2027-01');

    const created = await collectionRoute.POST(
      jsonRequest('/api/v1/leaves', {
        method: 'POST',
        body: {
          employeeId: 'emp-c',
          startDate: '2026-12-30',
          endDate: '2027-01-02',
          status: 'APPROVED',
        },
      }),
      params({ resource: 'leaves' }),
    );
    expect(created.status).toBe(201);
    const createdBody = await readJson<{
      item: { id: string; status: string };
      impact: Array<{ month: string }>;
    }>(created);
    expect(createdBody.item.status).toBe('APPROVED');
    expect(createdBody.impact.map((entry) => entry.month)).toEqual(['2026-12', '2027-01']);

    const december = await getRosterBody('2026-12');
    expect(entryOf(december, 'emp-c', '2026-12-30')).toMatchObject({
      status: 'LEAVE',
      origin: 'INPUT_LOCKED',
    });
    expect(entryOf(december, 'emp-c', '2026-12-31')).toMatchObject({
      status: 'LEAVE',
      origin: 'INPUT_LOCKED',
    });
    expect(
      december.conflicts.some(
        (conflict) =>
          conflict.code === 'NO_COVERAGE' &&
          conflict.scope.processId === 'proc-other' &&
          conflict.scope.date === '2026-12-30',
      ),
    ).toBe(true);
    const january = await getRosterBody('2027-01');
    expect(entryOf(january, 'emp-c', '2027-01-01')).toMatchObject({
      status: 'LEAVE',
      origin: 'INPUT_LOCKED',
    });
    expect(entryOf(january, 'emp-c', '2027-01-02')).toMatchObject({
      status: 'LEAVE',
      origin: 'INPUT_LOCKED',
    });
    expect(
      january.conflicts.some(
        (conflict) =>
          conflict.code === 'NO_COVERAGE' &&
          conflict.scope.processId === 'proc-other' &&
          conflict.scope.date === '2027-01-02',
      ),
    ).toBe(true);
    expect((await getAudit('2026-12')).items[0]?.kind).toBe('AVAILABILITY_CHANGE');
    expect((await getAudit('2027-01')).items[0]?.kind).toBe('AVAILABILITY_CHANGE');

    const processUpdate = await itemRoute.PATCH(
      jsonRequest('/api/v1/processes/proc-min', {
        method: 'PATCH',
        body: { minStaffDefault: 2 },
      }),
      params({ resource: 'processes', id: 'proc-min' }),
    );
    expect(processUpdate.status).toBe(200);
    const processBody = await readJson<{
      item: { minStaffDefault: number };
      impact: Array<{ month: string }>;
    }>(processUpdate);
    expect(processBody.item.minStaffDefault).toBe(2);
    expect(processBody.impact.map((entry) => entry.month)).toEqual(['2026-12', '2027-01']);

    const decemberAfter = await getRosterBody('2026-12');
    expect(
      decemberAfter.conflicts.some(
        (conflict) =>
          conflict.code === 'INFEASIBLE_REQUIREMENT' && conflict.scope.processId === 'proc-min',
      ),
    ).toBe(true);
    const januaryAfter = await getRosterBody('2027-01');
    expect(
      januaryAfter.conflicts.some(
        (conflict) =>
          conflict.code === 'INFEASIBLE_REQUIREMENT' && conflict.scope.processId === 'proc-min',
      ),
    ).toBe(true);
    expect((await getAudit('2026-12')).items[0]?.kind).toBe('CONFIG_CHANGE');
    expect((await getAudit('2027-01')).items[0]?.kind).toBe('CONFIG_CHANGE');
  });
});

describeDb('TC-44 revert scope and impact', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-44 reverts only the affected month on leave, recomputes on cancel and ignores no-date changes', async () => {
    await generateMonth('2026-12');
    await generateMonth('2027-01');

    for (const month of ['2026-12', '2027-01'] as const) {
      const publish = await publishRoute.POST(
        jsonRequest(`/api/v1/rosters/${month}/publish`, {
          method: 'POST',
          body: { expectedRevision: 1 },
        }),
        params({ month }),
      );
      expect(publish.status).toBe(200);
    }
    expect((await getRosterBody('2026-12')).roster).toMatchObject({
      status: 'PUBLISHED',
      revision: 2,
    });
    expect((await getRosterBody('2027-01')).roster).toMatchObject({
      status: 'PUBLISHED',
      revision: 2,
    });
    expect((await getAudit('2026-12')).items).toHaveLength(2);
    expect((await getAudit('2027-01')).items).toHaveLength(2);
    const initialEntry = entryOf(await getRosterBody('2026-12'), 'emp-a', '2026-12-15');

    const leave = await createApprovedLeave('emp-a', '2026-12-15', '2026-12-15');
    expect(leave.impact.map((entry) => entry.month)).toEqual(['2026-12']);

    const december = await getRosterBody('2026-12');
    expect(december.roster).toMatchObject({ status: 'DRAFT', revision: 3, publishedAt: null });
    expect(entryOf(december, 'emp-a', '2026-12-15')).toMatchObject({
      status: 'LEAVE',
      origin: 'INPUT_LOCKED',
    });
    expect(
      december.conflicts.some(
        (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.date === '2026-12-15',
      ),
    ).toBe(true);

    const january = await getRosterBody('2027-01');
    expect(january.roster).toMatchObject({ status: 'PUBLISHED', revision: 2 });
    expect(january.roster.publishedAt).toBeTruthy();
    expect(january.conflicts.some((conflict) => conflict.scope.date === '2026-12-15')).toBe(false);
    expect((await getAudit('2026-12')).items).toHaveLength(3);
    expect((await getAudit('2027-01')).items).toHaveLength(2);

    const cancelled = await itemRoute.PATCH(
      jsonRequest(`/api/v1/leaves/${leave.item.id}`, {
        method: 'PATCH',
        body: { status: 'CANCELLED' },
      }),
      params({ resource: 'leaves', id: leave.item.id }),
    );
    expect(cancelled.status).toBe(200);
    const cancelledBody = await readJson<{
      item: { status: string };
      impact: Array<{ month: string }>;
    }>(cancelled);
    expect(cancelledBody.item.status).toBe('CANCELLED');
    expect(cancelledBody.impact.map((entry) => entry.month)).toEqual(['2026-12']);

    const afterCancel = await getRosterBody('2026-12');
    expect(afterCancel.roster).toMatchObject({ status: 'DRAFT', revision: 3 });
    expect(entryOf(afterCancel, 'emp-a', '2026-12-15')).toMatchObject({
      status: initialEntry.status,
      origin: initialEntry.origin,
    });
    expect(
      afterCancel.conflicts.some(
        (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.date === '2026-12-15',
      ),
    ).toBe(false);
    expect((await getAudit('2026-12')).items).toHaveLength(4);

    const requested = await collectionRoute.POST(
      jsonRequest('/api/v1/leaves', {
        method: 'POST',
        body: { employeeId: 'emp-a', startDate: '2026-12-20', endDate: '2026-12-20' },
      }),
      params({ resource: 'leaves' }),
    );
    expect(requested.status).toBe(201);
    const requestedBody = await readJson<{
      item: { status: string };
      impact: Array<{ month: string }>;
    }>(requested);
    expect(requestedBody.item.status).toBe('REQUESTED');
    expect(requestedBody.impact).toEqual([]);
    expect((await getRosterBody('2026-12')).roster.revision).toBe(3);
    expect((await getRosterBody('2027-01')).roster.revision).toBe(2);
    expect((await getAudit('2026-12')).items).toHaveLength(4);
    expect((await getAudit('2027-01')).items).toHaveLength(2);
  });
});

describeDb('TC-40 revision lock', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-40 rejects stale or missing expectedRevision without saving and accepts the current one', async () => {
    await generateMonth('2026-12');
    const firstEditBody = {
      expectedRevision: 1,
      changes: [{ employeeId: 'emp-a', date: '2026-12-05', status: 'WEEKLY_OFF' }],
    };

    const staleEdit = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: { ...firstEditBody, expectedRevision: 5 },
      }),
      params({ month: '2026-12' }),
    );
    const staleEditError = await expectApiError(staleEdit, 409, 'CONFLICT');
    expect(staleEditError.details).toEqual({ currentRevision: 1 });
    const unchanged = await getRosterBody('2026-12');
    expect(unchanged.roster.revision).toBe(1);
    expect(entryOf(unchanged, 'emp-a', '2026-12-05')).toMatchObject({
      status: 'WORKING',
      origin: 'GENERATED',
    });
    expect((await getAudit('2026-12')).items).toHaveLength(1);

    const missingEditRevision = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: { changes: firstEditBody.changes },
      }),
      params({ month: '2026-12' }),
    );
    await expectApiError(missingEditRevision, 400, 'VALIDATION_ERROR');

    const staleCover = await coversRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/covers', {
        method: 'POST',
        body: {
          expectedRevision: 7,
          processId: 'proc-min',
          employeeId: 'emp-b',
          date: '2026-12-07',
        },
      }),
      params({ month: '2026-12' }),
    );
    const staleCoverError = await expectApiError(staleCover, 409, 'CONFLICT');
    expect(staleCoverError.details).toEqual({ currentRevision: 1 });
    expect((await getRosterBody('2026-12')).covers).toHaveLength(0);

    const generateNoRevision = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2026-12', mode: 'FULL' },
      }),
    );
    await expectApiError(generateNoRevision, 400, 'VALIDATION_ERROR');

    const generateUnexpectedRevision = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2027-01', mode: 'FULL', expectedRevision: 1 },
      }),
    );
    await expectApiError(generateUnexpectedRevision, 400, 'VALIDATION_ERROR');

    const generateStale = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2026-12', mode: 'FULL', expectedRevision: 5 },
      }),
    );
    const generateStaleError = await expectApiError(generateStale, 409, 'CONFLICT');
    expect(generateStaleError.details).toEqual({ currentRevision: 1 });

    const edit = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: firstEditBody,
      }),
      params({ month: '2026-12' }),
    );
    expect(edit.status).toBe(200);
    expect((await readJson<EntriesPatchBody>(edit)).revision).toBe(2);

    const staleAfterEdit = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: firstEditBody,
      }),
      params({ month: '2026-12' }),
    );
    const staleAfterEditError = await expectApiError(staleAfterEdit, 409, 'CONFLICT');
    expect(staleAfterEditError.details).toEqual({ currentRevision: 2 });
    expect((await getRosterBody('2026-12')).roster.revision).toBe(2);
    expect((await getAudit('2026-12')).items).toHaveLength(2);

    const cover = await coversRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/covers', {
        method: 'POST',
        body: {
          expectedRevision: 2,
          processId: 'proc-min',
          employeeId: 'emp-b',
          date: '2026-12-07',
        },
      }),
      params({ month: '2026-12' }),
    );
    expect(cover.status).toBe(201);
    const coverBody = await readJson<CoverMutationBody>(cover);
    expect(coverBody.revision).toBe(3);
    if (!coverBody.cover) throw new Error('Missing cover');
    const coverId = coverBody.cover.id;

    const removeMissingRevision = await coverItemRoute.DELETE(
      jsonRequest(`/api/v1/rosters/2026-12/covers/${coverId}`, { method: 'DELETE' }),
      params({ month: '2026-12', coverId }),
    );
    await expectApiError(removeMissingRevision, 400, 'VALIDATION_ERROR');

    const removeStale = await coverItemRoute.DELETE(
      jsonRequest(`/api/v1/rosters/2026-12/covers/${coverId}?expectedRevision=2`, {
        method: 'DELETE',
      }),
      params({ month: '2026-12', coverId }),
    );
    const removeStaleError = await expectApiError(removeStale, 409, 'CONFLICT');
    expect(removeStaleError.details).toEqual({ currentRevision: 3 });
    expect((await getRosterBody('2026-12')).covers).toHaveLength(1);

    const remove = await coverItemRoute.DELETE(
      jsonRequest(`/api/v1/rosters/2026-12/covers/${coverId}?expectedRevision=3`, {
        method: 'DELETE',
      }),
      params({ month: '2026-12', coverId }),
    );
    expect(remove.status).toBe(200);
    expect((await readJson<CoverMutationBody>(remove)).revision).toBe(4);

    const regenerateStale = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2026-12', mode: 'FULL', expectedRevision: 2 },
      }),
    );
    const regenerateStaleError = await expectApiError(regenerateStale, 409, 'CONFLICT');
    expect(regenerateStaleError.details).toEqual({ currentRevision: 4 });

    const regenerate = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2026-12', mode: 'FULL', expectedRevision: 4 },
      }),
    );
    expect(regenerate.status).toBe(201);
    expect((await readJson<GenerateBody>(regenerate)).roster.revision).toBe(5);

    await generateMonth('2027-01');
    const publishMissing = await publishRoute.POST(
      jsonRequest('/api/v1/rosters/2027-01/publish', { method: 'POST', body: {} }),
      params({ month: '2027-01' }),
    );
    await expectApiError(publishMissing, 400, 'VALIDATION_ERROR');

    const publishStale = await publishRoute.POST(
      jsonRequest('/api/v1/rosters/2027-01/publish', {
        method: 'POST',
        body: { expectedRevision: 9 },
      }),
      params({ month: '2027-01' }),
    );
    const publishStaleError = await expectApiError(publishStale, 409, 'CONFLICT');
    expect(publishStaleError.details).toEqual({ currentRevision: 1 });

    const publish = await publishRoute.POST(
      jsonRequest('/api/v1/rosters/2027-01/publish', {
        method: 'POST',
        body: { expectedRevision: 1 },
      }),
      params({ month: '2027-01' }),
    );
    expect(publish.status).toBe(200);
    expect((await readJson<{ roster: RosterDto }>(publish)).roster.revision).toBe(2);

    const publishAgain = await publishRoute.POST(
      jsonRequest('/api/v1/rosters/2027-01/publish', {
        method: 'POST',
        body: { expectedRevision: 1 },
      }),
      params({ month: '2027-01' }),
    );
    const publishAgainError = await expectApiError(publishAgain, 409, 'CONFLICT');
    expect(publishAgainError.details).toEqual({ currentRevision: 2 });

    const unpublishStale = await unpublishRoute.POST(
      jsonRequest('/api/v1/rosters/2027-01/unpublish', {
        method: 'POST',
        body: { expectedRevision: 1 },
      }),
      params({ month: '2027-01' }),
    );
    const unpublishStaleError = await expectApiError(unpublishStale, 409, 'CONFLICT');
    expect(unpublishStaleError.details).toEqual({ currentRevision: 2 });

    const unpublish = await unpublishRoute.POST(
      jsonRequest('/api/v1/rosters/2027-01/unpublish', {
        method: 'POST',
        body: { expectedRevision: 2 },
      }),
      params({ month: '2027-01' }),
    );
    expect(unpublish.status).toBe(200);
    expect((await readJson<{ roster: RosterDto }>(unpublish)).roster.revision).toBe(3);
  });
});

describeDb('TC-46 audit trail', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-46 lists audit entries newest first with a cursor and rejects updates or deletes', async () => {
    const generated = await generateMonth('2026-12');
    const rosterId = generated.roster.id;
    const edit = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: {
          expectedRevision: 1,
          changes: [{ employeeId: 'emp-a', date: '2026-12-05', status: 'WEEKLY_OFF' }],
        },
      }),
      params({ month: '2026-12' }),
    );
    expect(edit.status).toBe(200);
    const cover = await coversRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/covers', {
        method: 'POST',
        body: {
          expectedRevision: 2,
          processId: 'proc-min',
          employeeId: 'emp-b',
          date: '2026-12-07',
        },
      }),
      params({ month: '2026-12' }),
    );
    expect(cover.status).toBe(201);

    const all = await getAudit('2026-12');
    expect(all.items.map((item) => item.kind)).toEqual(['COVER_ADD', 'MANUAL_EDIT', 'GENERATE']);
    for (const item of all.items) {
      expect(item.actor).toBe('demo');
      expect(item.rosterId).toBe(rosterId);
      expect(typeof item.summary).toBe('string');
      expect(typeof item.createdAt).toBe('string');
      expect(item.payload).toBeTypeOf('object');
    }
    expect(all.nextCursor).toBeNull();

    const first = await getAudit('2026-12', '?limit=1');
    expect(first.items).toHaveLength(1);
    expect(first.items[0]?.kind).toBe('COVER_ADD');
    expect(first.nextCursor).toBeTruthy();

    const second = await getAudit(
      '2026-12',
      `?limit=1&cursor=${encodeURIComponent(first.nextCursor ?? '')}`,
    );
    expect(second.items.map((item) => item.kind)).toEqual(['MANUAL_EDIT']);
    expect(second.nextCursor).toBeTruthy();

    const third = await getAudit(
      '2026-12',
      `?limit=1&cursor=${encodeURIComponent(second.nextCursor ?? '')}`,
    );
    expect(third.items.map((item) => item.kind)).toEqual(['GENERATE']);
    expect(third.nextCursor).toBeNull();

    const patch = await auditRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/audit', { method: 'PATCH', body: {} }),
    );
    await expectApiError(patch, 405, 'METHOD_NOT_ALLOWED');
    const remove = await auditRoute.DELETE(
      jsonRequest('/api/v1/rosters/2026-12/audit', { method: 'DELETE' }),
    );
    await expectApiError(remove, 405, 'METHOD_NOT_ALLOWED');
  });
});

describeDb('TC-27 conflict suggestions', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-27 returns a dry-run backup cover suggestion and applying it removes the conflict', async () => {
    await generateMonth('2026-12');
    await createApprovedLeave('emp-a', '2026-12-05', '2026-12-05');
    const roster = await getRosterBody('2026-12');
    const conflict = conflictOf(
      roster.conflicts,
      (item) =>
        item.code === 'NO_COVERAGE' &&
        item.scope.processId === 'proc-min' &&
        item.scope.date === '2026-12-05' &&
        !item.isRollup,
    );

    const suggestionsRes = await suggestionsRoute.GET(
      jsonRequest(
        `/api/v1/rosters/2026-12/conflicts/${encodeURIComponent(conflict.id)}/suggestions`,
      ),
      params({ month: '2026-12', conflictId: conflict.id }),
    );
    expect(suggestionsRes.status).toBe(200);
    const suggestionsBody = await readJson<{
      conflict: ConflictDto;
      suggestions: SuggestionDto[];
    }>(suggestionsRes);
    expect(suggestionsBody.conflict.id).toBe(conflict.id);
    expect(suggestionsBody.suggestions.length).toBeGreaterThan(0);
    const first = suggestionsBody.suggestions[0];
    if (!first) throw new Error('Missing suggestion');
    expect(first.type).toBe('BACKUP_COVER');
    expect(first.summaryParams.employeeName).toBe('Blair Two');
    expect(first.delta).toBeDefined();
    expect(first.delta?.removed.errors).toBe(1);
    expect(first.delta?.added.errors).toBe(0);

    const apply = await coversRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/covers', {
        method: 'POST',
        body: {
          expectedRevision: roster.roster.revision,
          processId: 'proc-min',
          employeeId: 'emp-b',
          date: '2026-12-05',
          allocationPercent: 50,
        },
      }),
      params({ month: '2026-12' }),
    );
    expect(apply.status).toBe(201);
    const applied = await readJson<CoverMutationBody>(apply);
    expect(applied.delta.removed.some((item) => item.id === conflict.id)).toBe(true);
    expect(
      applied.conflicts.some(
        (item) =>
          item.code === 'NO_COVERAGE' &&
          item.scope.processId === 'proc-min' &&
          item.scope.date === '2026-12-05',
      ),
    ).toBe(false);

    const afterApply = await getRosterBody('2026-12');
    expect(
      afterApply.conflicts.some(
        (item) =>
          item.code === 'NO_COVERAGE' &&
          item.scope.processId === 'proc-min' &&
          item.scope.date === '2026-12-05',
      ),
    ).toBe(false);

    const unknownConflict = await suggestionsRoute.GET(
      jsonRequest('/api/v1/rosters/2026-12/conflicts/no-such-conflict/suggestions'),
      params({ month: '2026-12', conflictId: 'no-such-conflict' }),
    );
    await expectApiError(unknownConflict, 404, 'NOT_FOUND');
  });
});

describeDb('SEC-06 CSV export', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('SEC-06 exports safe CSV headers, neutralises formula cells and rejects bad queries', async () => {
    const created = await collectionRoute.POST(
      jsonRequest('/api/v1/employees', {
        method: 'POST',
        body: {
          fullName: '=HYPERLINK("http://x","bad"), "q"',
          employeeCode: '=CODE',
          podId: 'pod-min',
          weeklyOffPolicy: 'FLEXIBLE',
          fixedWeeklyOffWeekdays: [],
          preferredWeeklyOffWeekdays: [],
        },
      }),
      params({ resource: 'employees' }),
    );
    expect(created.status).toBe(201);
    const employeeId = (await readJson<ItemBody<{ id: string }>>(created)).item.id;
    const assignment = await collectionRoute.POST(
      jsonRequest('/api/v1/assignments', {
        method: 'POST',
        body: { employeeId, processId: 'proc-min', allocationPercent: 100 },
      }),
      params({ resource: 'assignments' }),
    );
    expect(assignment.status).toBe(201);
    await generateMonth('2026-12');

    const rosterCsv = await exportRoute.GET(
      jsonRequest('/api/v1/rosters/2026-12/export?type=roster&format=csv'),
      params({ month: '2026-12' }),
    );
    expect(rosterCsv.status).toBe(200);
    expect(rosterCsv.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(rosterCsv.headers.get('content-disposition')).toBe(
      'attachment; filename="roster-2026-12.csv"',
    );
    expect(rosterCsv.headers.get('cache-control')).toBe('no-store');
    expect(rosterCsv.headers.get('x-content-type-options')).toBe('nosniff');
    const rosterText = await rosterCsv.text();
    const lines = rosterText.split('\r\n');
    expect(lines[0]).toBe('employee_code,employee_name,pod,date,day_status,origin');
    expect(rosterText).toContain(
      `'=CODE,"'=HYPERLINK(""http://x"",""bad""), ""q""",Minimal Pod,2026-12-01,`,
    );
    expect(lines.some((line) => line.startsWith('='))).toBe(false);
    expect(rosterText.endsWith('\r\n')).toBe(true);

    const conflictCsv = await exportRoute.GET(
      jsonRequest('/api/v1/rosters/2026-12/export?type=conflicts&format=csv'),
      params({ month: '2026-12' }),
    );
    expect(conflictCsv.status).toBe(200);
    expect(conflictCsv.headers.get('content-disposition')).toBe(
      'attachment; filename="conflicts-2026-12.csv"',
    );
    expect(conflictCsv.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(conflictCsv.headers.get('cache-control')).toBe('no-store');
    expect(conflictCsv.headers.get('x-content-type-options')).toBe('nosniff');
    const conflictText = await conflictCsv.text();
    expect(conflictText.split('\r\n')[0]).toBe(
      'severity,code,is_rollup,date,brand,process,employee,causes,explanation',
    );

    for (const query of ['?type=roster&format=json', '?type=other&format=csv', '']) {
      const bad = await exportRoute.GET(
        jsonRequest(`/api/v1/rosters/2026-12/export${query}`),
        params({ month: '2026-12' }),
      );
      await expectApiError(bad, 400, 'VALIDATION_ERROR');
    }

    const missingRoster = await exportRoute.GET(
      jsonRequest('/api/v1/rosters/2027-05/export?type=roster&format=csv'),
      params({ month: '2027-05' }),
    );
    await expectApiError(missingRoster, 404, 'NOT_FOUND');
  });
});

describeDb('TC-20 generate mode and window validation through the API', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-20 rejects missing, reversed or out-of-month repair windows with 400', async () => {
    await generateMonth('2026-12');
    const invalidBodies = [
      { month: '2026-12', mode: 'REPAIR_WINDOW', expectedRevision: 1 },
      {
        month: '2026-12',
        mode: 'REPAIR_WINDOW',
        expectedRevision: 1,
        window: { from: '2026-12-16', to: '2026-12-15' },
      },
      {
        month: '2026-12',
        mode: 'REPAIR_WINDOW',
        expectedRevision: 1,
        window: { from: '2026-11-30', to: '2026-12-02' },
      },
      {
        month: '2026-12',
        mode: 'FULL',
        expectedRevision: 1,
        window: { from: '2026-12-01', to: '2026-12-02' },
      },
    ];
    for (const body of invalidBodies) {
      const response = await generateRoute.POST(
        jsonRequest('/api/v1/rosters/generate', { method: 'POST', body }),
      );
      await expectApiError(response, 400, 'VALIDATION_ERROR');
    }
    expect((await getRosterBody('2026-12')).roster.revision).toBe(1);

    const valid = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: {
          month: '2026-12',
          mode: 'REPAIR_WINDOW',
          expectedRevision: 1,
          window: { from: '2026-12-10', to: '2026-12-12', employeeIds: ['emp-a'] },
        },
      }),
    );
    expect(valid.status).toBe(201);
    expect((await readJson<GenerateBody>(valid)).roster.revision).toBe(2);
  });
});

describeDb('TC-25 comp-off and unavailability changes recompute rosters', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-25 recomputes locked entries and conflicts when comp-off and unavailability records change', async () => {
    await generateMonth('2026-12');
    const initial = await getRosterBody('2026-12');
    const initialEntry = entryOf(initial, 'emp-a', '2026-12-17');

    const compOff = await collectionRoute.POST(
      jsonRequest('/api/v1/comp-offs', {
        method: 'POST',
        body: { employeeId: 'emp-a', date: '2026-12-17', status: 'APPROVED' },
      }),
      params({ resource: 'comp-offs' }),
    );
    expect(compOff.status).toBe(201);
    const compOffBody = await readJson<{
      item: { id: string; status: string };
      impact: Array<{ month: string }>;
    }>(compOff);
    expect(compOffBody.item.status).toBe('APPROVED');
    expect(compOffBody.impact.map((entry) => entry.month)).toEqual(['2026-12']);

    const withCompOff = await getRosterBody('2026-12');
    expect(entryOf(withCompOff, 'emp-a', '2026-12-17')).toMatchObject({
      status: 'COMP_OFF',
      origin: 'INPUT_LOCKED',
    });
    expect(
      withCompOff.conflicts.some(
        (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.date === '2026-12-17',
      ),
    ).toBe(true);
    expect((await getAudit('2026-12')).items[0]?.kind).toBe('AVAILABILITY_CHANGE');

    const cancelCompOff = await itemRoute.PATCH(
      jsonRequest(`/api/v1/comp-offs/${compOffBody.item.id}`, {
        method: 'PATCH',
        body: { status: 'CANCELLED' },
      }),
      params({ resource: 'comp-offs', id: compOffBody.item.id }),
    );
    expect(cancelCompOff.status).toBe(200);
    const afterCancel = await getRosterBody('2026-12');
    expect(entryOf(afterCancel, 'emp-a', '2026-12-17')).toMatchObject({
      status: initialEntry.status,
      origin: initialEntry.origin,
    });
    expect(
      afterCancel.conflicts.some(
        (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.date === '2026-12-17',
      ),
    ).toBe(false);

    const unavail = await collectionRoute.POST(
      jsonRequest('/api/v1/unavailability', {
        method: 'POST',
        body: { employeeId: 'emp-a', date: '2026-12-18' },
      }),
      params({ resource: 'unavailability' }),
    );
    expect(unavail.status).toBe(201);
    const unavailBody = await readJson<{
      item: { id: string };
      impact: Array<{ month: string }>;
    }>(unavail);
    expect(unavailBody.impact.map((entry) => entry.month)).toEqual(['2026-12']);
    const withUnavail = await getRosterBody('2026-12');
    expect(entryOf(withUnavail, 'emp-a', '2026-12-18')).toMatchObject({
      status: 'UNAVAILABLE',
      origin: 'INPUT_LOCKED',
    });
    expect(
      withUnavail.conflicts.some(
        (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.date === '2026-12-18',
      ),
    ).toBe(true);

    const removeUnavail = await itemRoute.DELETE(
      jsonRequest(`/api/v1/unavailability/${unavailBody.item.id}`, { method: 'DELETE' }),
      params({ resource: 'unavailability', id: unavailBody.item.id }),
    );
    expect(removeUnavail.status).toBe(204);
    const afterRemove = await getRosterBody('2026-12');
    expect(entryOf(afterRemove, 'emp-a', '2026-12-18')).toMatchObject({
      status: initialEntry.status,
      origin: initialEntry.origin,
    });
    expect(
      afterRemove.conflicts.some(
        (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.date === '2026-12-18',
      ),
    ).toBe(false);
  });
});

describeDb('TC-28 CSV content matches the roster read model', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-28 exports roster rows and conflict rows that match the on-screen data', async () => {
    const generated = await generateMonth('2026-12');
    const roster = await getRosterBody('2026-12');

    const rosterCsv = await exportRoute.GET(
      jsonRequest('/api/v1/rosters/2026-12/export?type=roster&format=csv'),
      params({ month: '2026-12' }),
    );
    expect(rosterCsv.status).toBe(200);
    const rosterText = await rosterCsv.text();
    const rosterLines = rosterText.split('\r\n').filter((line) => line.length > 0);
    expect(rosterLines[0]).toBe('employee_code,employee_name,pod,date,day_status,origin');
    expect(rosterLines).toHaveLength(roster.entries.length + 1);
    expect(rosterLines[1]).toBe('EMP-A,Alex One,Minimal Pod,2026-12-01,WORKING,GENERATED');
    expect(rosterLines[2]).toBe(
      'EMP-B,Blair Two,Minimal Pod,2026-12-01,NON_OPERATING,INPUT_LOCKED',
    );
    expect(rosterLines[3]).toBe('EMP-C,Casey Three,Minimal Pod,2026-12-01,WORKING,GENERATED');
    for (const line of rosterLines.slice(1)) {
      expect(line.split(',')).toHaveLength(6);
    }

    const conflictCsv = await exportRoute.GET(
      jsonRequest('/api/v1/rosters/2026-12/export?type=conflicts&format=csv'),
      params({ month: '2026-12' }),
    );
    expect(conflictCsv.status).toBe(200);
    const conflictText = await conflictCsv.text();
    const conflictLines = conflictText.split('\r\n').filter((line) => line.length > 0);
    expect(conflictLines[0]).toBe(
      'severity,code,is_rollup,date,brand,process,employee,causes,explanation',
    );
    expect(conflictLines).toHaveLength(generated.conflicts.length + 1);
    expect(roster.conflicts).toHaveLength(generated.conflicts.length);
    if (generated.conflicts.length > 0) {
      expect(conflictLines.slice(1).some((line) => line.includes('SINGLE_POINT_OF_FAILURE'))).toBe(
        true,
      );
    }
  });
});
