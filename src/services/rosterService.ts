import { randomUUID } from 'node:crypto';
import { AppError } from '@/lib/errors';
import { parseInput, parseIdParam } from '@/lib/validation';
import { decodeCursor, encodeCursor, parseCursorParams } from '@/lib/pagination';
import { datesInMonth } from '@/domain/dates';
import { resolveLockedEntries, resolveDayStatus, ownRegularProcessIds } from '@/domain/dayStatus';
import { generate } from '@/domain/generate';
import { validate } from '@/domain/validate';
import { computeCoverage } from '@/domain/coverage';
import { suggest } from '@/domain/suggest';
import type { Conflict, GenerationSummary, MonthStr, RosterState } from '@/domain/types';
import {
  CoverCreateSchema,
  EmptyObjectSchema,
  EntriesPatchSchema,
  ExpectedRevisionSchema,
  ExportQuerySchema,
  GenerateSchema,
  SeveritySchema,
} from '@/types/roster';
import { DateSchema, MonthSchema } from '@/types/common';
import { buildEngineConfig, buildEngineInputs, loadConfigBundle } from './configLoader';
import {
  createRoster,
  findAllRosters,
  findRosterByMonth,
  updateRoster,
} from '@/repositories/rosterRepository';
import {
  createManyRosterEntries,
  deleteRosterEntriesByRosterId,
  findRosterEntriesByRosterId,
  updateRosterEntry,
} from '@/repositories/rosterEntryRepository';
import {
  createCoverAssignment,
  createManyCoverAssignments,
  deleteCoverAssignment,
  deleteCoverAssignmentsByRosterId,
  findCoverAssignmentById,
  findCoverAssignmentsByRosterId,
} from '@/repositories/coverAssignmentRepository';
import { findAuditEntriesByRosterId, createAuditEntry } from '@/repositories/auditEntryRepository';
import { withAdvisoryLock } from '@/repositories/transaction';
import type { RepoClient } from '@/repositories/transaction';

type RosterRow = NonNullable<Awaited<ReturnType<typeof findRosterByMonth>>>;
type EntryRow = NonNullable<Awaited<ReturnType<typeof findRosterEntriesByRosterId>>>[number];
type CoverRow = NonNullable<Awaited<ReturnType<typeof findCoverAssignmentsByRosterId>>>[number];
type AuditRow = NonNullable<Awaited<ReturnType<typeof findAuditEntriesByRosterId>>>[number];

function iso(value: Date | string): string {
  return typeof value === 'string' ? value : value.toISOString();
}

function rosterDto(row: RosterRow) {
  return {
    id: row.id,
    month: row.month,
    status: row.status,
    revision: row.revision,
    generatedAt: row.generatedAt ?? null,
    publishedAt: row.publishedAt ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function entryDto(row: {
  id: string;
  employeeId: string;
  date: string;
  status: string;
  origin: string;
}) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    date: row.date,
    status: row.status,
    origin: row.origin,
  };
}

function coverDto(row: {
  id: string;
  processId: string;
  employeeId: string;
  date: string;
  allocationPercent: number;
  origin: string;
}) {
  return {
    id: row.id,
    processId: row.processId,
    employeeId: row.employeeId,
    date: row.date,
    allocationPercent: row.allocationPercent,
    origin: row.origin,
  };
}

function auditDto(row: AuditRow) {
  let payload: unknown = {};
  try {
    payload = JSON.parse(row.payload) as unknown;
  } catch {
    payload = {};
  }
  return {
    id: row.id,
    rosterId: row.rosterId ?? null,
    kind: row.kind,
    summary: row.summary,
    payload,
    actor: row.actor,
    createdAt: iso(row.createdAt),
  };
}

function parseMonth(month: string): MonthStr {
  return parseInput(MonthSchema, month);
}

function notFound(message: string): never {
  throw new AppError('NOT_FOUND', message);
}

function invalid(message: string): never {
  throw new AppError('VALIDATION_ERROR', message);
}

function keyOf(employeeId: string, date: string): string {
  return `${employeeId}|${date}`;
}

function assertRevision(roster: RosterRow, expectedRevision: number): void {
  if (roster.revision !== expectedRevision) {
    throw new AppError('CONFLICT', 'The roster was changed by another request. Reload it.', {
      details: { currentRevision: roster.revision },
    });
  }
}

function conflictDelta(before: Conflict[], after: Conflict[]) {
  const beforeIds = new Set(before.map((conflict) => conflict.id));
  const afterIds = new Set(after.map((conflict) => conflict.id));
  return {
    added: after.filter((conflict) => !beforeIds.has(conflict.id)),
    removed: before.filter((conflict) => !afterIds.has(conflict.id)),
    unchangedCount: after.filter((conflict) => beforeIds.has(conflict.id)).length,
  };
}

async function loadStored(
  client: RepoClient | undefined,
  rosterId: string,
  month: MonthStr,
): Promise<{
  entryRows: EntryRow[];
  coverRows: CoverRow[];
  state: RosterState;
}> {
  const entryRows = await findRosterEntriesByRosterId(rosterId, client);
  const coverRows = await findCoverAssignmentsByRosterId(rosterId, client);
  const state: RosterState = {
    month,
    entries: entryRows.map((row) => ({
      employeeId: row.employeeId,
      date: row.date,
      status: row.status as RosterState['entries'][number]['status'],
      origin: row.origin as RosterState['entries'][number]['origin'],
    })),
    covers: coverRows.map((row) => ({
      processId: row.processId,
      employeeId: row.employeeId,
      date: row.date,
      allocationPercent: row.allocationPercent,
      origin: row.origin as RosterState['covers'][number]['origin'],
    })),
  };
  return { entryRows, coverRows, state };
}

// ---------------------------------------------------------------------------
// List and get
// ---------------------------------------------------------------------------

export async function listRosters(
  url: URL,
): Promise<{ items: unknown[]; nextCursor: string | null }> {
  const params = parseCursorParams({
    limit: url.searchParams.get('limit'),
    cursor: url.searchParams.get('cursor'),
    sort: url.searchParams.get('sort'),
    sortAllowlist: ['month'],
  });
  const rows = await findAllRosters();
  let items = rows
    .map((row) => ({
      id: row.id,
      month: row.month,
      status: row.status,
      revision: row.revision,
      generatedAt: row.generatedAt ?? null,
      publishedAt: row.publishedAt ?? null,
    }))
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
  if (params.cursor) {
    const decoded = decodeCursor(params.cursor);
    const sortValue = String(decoded.sortValue);
    items = items.filter(
      (item) => item.month > sortValue || (item.month === sortValue && item.id > decoded.id),
    );
  }
  const page = items.slice(0, params.limit);
  const last = page[page.length - 1];
  const hasMore = page.length < items.length;
  return {
    items: page,
    nextCursor: hasMore && last ? encodeCursor({ sortValue: last.month, id: last.id }) : null,
  };
}

export async function getRoster(monthRaw: string, url: URL): Promise<unknown> {
  const month = parseMonth(monthRaw);
  const roster = await findRosterByMonth(month);
  if (!roster) notFound('Roster not found.');
  const bundle = await loadConfigBundle();
  const config = buildEngineConfig(bundle);
  const { entryRows, coverRows, state } = await loadStored(undefined, roster.id, month);
  const entryIdByKey = new Map(entryRows.map((row) => [keyOf(row.employeeId, row.date), row.id]));
  const coverIdByKey = new Map(
    coverRows.map((row) => [`${row.processId}|${row.employeeId}|${row.date}`, row.id]),
  );
  const conflicts = validate(state, config);
  const coverage = computeCoverage(state, config);

  const podIdRaw = url.searchParams.get('podId');
  const brandIdRaw = url.searchParams.get('brandId');
  const processIdRaw = url.searchParams.get('processId');
  const employeeIdRaw = url.searchParams.get('employeeId');
  const dateRaw = url.searchParams.get('date');
  const severityRaw = url.searchParams.get('severity');

  const podId = podIdRaw ? parseIdParam(podIdRaw, 'podId') : null;
  const brandId = brandIdRaw ? parseIdParam(brandIdRaw, 'brandId') : null;
  const processId = processIdRaw ? parseIdParam(processIdRaw, 'processId') : null;
  const employeeId = employeeIdRaw ? parseIdParam(employeeIdRaw, 'employeeId') : null;
  const dateFilter = dateRaw ? parseInput(DateSchema, dateRaw) : null;
  const severity = severityRaw ? parseInput(SeveritySchema, severityRaw) : null;

  const hasEmployeeFilter = podId !== null || employeeId !== null;
  const hasProcessFilter = brandId !== null || processId !== null;

  const employeeIds = new Set(
    bundle.employees
      .filter((employee) => (podId === null ? true : employee.podId === podId))
      .filter((employee) => (employeeId === null ? true : employee.id === employeeId))
      .map((employee) => employee.id),
  );
  const processIds = new Set(
    bundle.processes
      .filter((process) => (brandId === null ? true : process.brandId === brandId))
      .filter((process) => (processId === null ? true : process.id === processId))
      .map((process) => process.id),
  );

  const entries =
    hasEmployeeFilter || dateFilter
      ? state.entries
          .filter(
            (entry) =>
              (!hasEmployeeFilter || employeeIds.has(entry.employeeId)) &&
              (dateFilter === null || entry.date === dateFilter),
          )
          .map((entry) => ({
            id: entryIdByKey.get(keyOf(entry.employeeId, entry.date)) ?? '',
            employeeId: entry.employeeId,
            date: entry.date,
            status: entry.status,
            origin: entry.origin,
          }))
      : state.entries.map((entry) => ({
          id: entryIdByKey.get(keyOf(entry.employeeId, entry.date)) ?? '',
          employeeId: entry.employeeId,
          date: entry.date,
          status: entry.status,
          origin: entry.origin,
        }));

  const covers = state.covers
    .filter(
      (cover) =>
        (!hasEmployeeFilter || employeeIds.has(cover.employeeId)) &&
        (!hasProcessFilter || processIds.has(cover.processId)) &&
        (dateFilter === null || cover.date === dateFilter),
    )
    .map((cover) => ({
      id: coverIdByKey.get(`${cover.processId}|${cover.employeeId}|${cover.date}`) ?? '',
      ...cover,
    }));

  const filteredConflicts = conflicts.filter((conflict) => {
    if (severity && conflict.severity !== severity) return false;
    if (dateFilter && conflict.scope.date !== dateFilter) return false;
    if (hasEmployeeFilter) {
      const employeeOk =
        (conflict.scope.employeeId !== undefined && employeeIds.has(conflict.scope.employeeId)) ||
        conflict.causes.some(
          (cause) => cause.employeeId !== undefined && employeeIds.has(cause.employeeId),
        );
      if (!employeeOk) return false;
    }
    if (hasProcessFilter) {
      let processOk = false;
      if (conflict.scope.processId && processIds.has(conflict.scope.processId)) processOk = true;
      if (brandId && conflict.scope.brandId === brandId) processOk = true;
      if (brandId && (conflict.scope.brandIds ?? []).includes(brandId)) processOk = true;
      if (!processOk) return false;
    }
    return true;
  });

  const cells = coverage.cells.filter(
    (cell) =>
      (!hasProcessFilter || processIds.has(cell.processId)) &&
      (dateFilter === null || cell.date === dateFilter),
  );
  const brandDays = coverage.brandDays.filter(
    (day) =>
      (brandId === null || day.brandId === brandId) &&
      (dateFilter === null || day.date === dateFilter),
  );

  return {
    roster: rosterDto(roster),
    entries,
    covers,
    coverage: { cells, brandDays },
    conflicts: filteredConflicts,
  };
}

// ---------------------------------------------------------------------------
// Generate
// ---------------------------------------------------------------------------

export async function generateRoster(body: unknown): Promise<{
  roster: unknown;
  entries: unknown[];
  covers: unknown[];
  coverage: unknown;
  conflicts: Conflict[];
  summary: GenerationSummary;
}> {
  const input = parseInput(GenerateSchema, body);

  return withAdvisoryLock(async (client) => {
    const bundle = await loadConfigBundle(client);
    const config = buildEngineConfig(bundle);
    const inputs = buildEngineInputs(bundle);

    if (!config.employees.some((employee) => employee.isActive)) {
      invalid('At least one active employee is required to generate a roster.');
    }

    if (input.mode === 'REPAIR_WINDOW' && !input.window) {
      invalid('REPAIR_WINDOW requires a window.');
    }
    if (input.window && input.mode !== 'REPAIR_WINDOW') {
      invalid('window is only allowed with REPAIR_WINDOW.');
    }
    if (input.window) {
      const dates = datesInMonth(input.month);
      if (input.window.from > input.window.to)
        invalid('window.from must be on or before window.to.');
      if (input.window.from < dates[0]! || input.window.to > dates[dates.length - 1]!) {
        invalid('window must stay inside the roster month.');
      }
      if (input.window.employeeIds) {
        const known = new Set(config.employees.map((employee) => employee.id));
        if (input.window.employeeIds.some((id) => !known.has(id))) {
          invalid('window.employeeIds contains an unknown employee.');
        }
      }
    }

    const existingRow = await findRosterByMonth(input.month, client);
    if (existingRow) {
      if (input.expectedRevision === undefined) {
        invalid('expectedRevision is required when a roster exists for the month.');
      }
      assertRevision(existingRow, input.expectedRevision);
    } else if (input.expectedRevision !== undefined) {
      invalid('expectedRevision must be omitted when no roster exists for the month.');
    }

    const existing = existingRow
      ? (await loadStored(client, existingRow.id, input.month)).state
      : undefined;

    let result;
    try {
      result = generate(config, inputs, {
        month: input.month,
        mode: input.mode,
        ...(input.window ? { window: input.window } : {}),
        ...(existing ? { existing } : {}),
      });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === 'INVALID_MONTH' || error.message === 'INVALID_WINDOW')
      ) {
        invalid('Invalid month or window.');
      }
      throw error;
    }

    const now = new Date().toISOString();
    let rosterRow: RosterRow;
    if (existingRow) {
      await deleteRosterEntriesByRosterId(existingRow.id, client);
      await deleteCoverAssignmentsByRosterId(existingRow.id, client);
      rosterRow = await updateRoster(
        existingRow.id,
        {
          status: 'DRAFT',
          revision: existingRow.revision + 1,
          generatedAt: now,
          publishedAt: null,
        },
        client,
      );
    } else {
      rosterRow = await createRoster(
        {
          month: input.month,
          status: 'DRAFT',
          revision: 1,
          generatedAt: now,
          publishedAt: null,
        },
        client,
      );
    }

    const entryRows = result.roster.entries.map((entry) => ({
      id: randomUUID(),
      roster: rosterRow.id,
      rosterId: rosterRow.id,
      employee: entry.employeeId,
      employeeId: entry.employeeId,
      date: entry.date,
      status: entry.status,
      origin: entry.origin,
    }));
    const coverRows = result.roster.covers.map((cover) => ({
      id: randomUUID(),
      roster: rosterRow.id,
      rosterId: rosterRow.id,
      process: cover.processId,
      processId: cover.processId,
      employee: cover.employeeId,
      employeeId: cover.employeeId,
      date: cover.date,
      allocationPercent: cover.allocationPercent,
      origin: cover.origin,
    }));
    await createManyRosterEntries(entryRows, client);
    await createManyCoverAssignments(coverRows, client);

    await createAuditEntry(
      {
        roster: rosterRow.id,
        rosterId: rosterRow.id,
        kind: 'GENERATE',
        summary: `Generate ${input.month} (${input.mode})`,
        payload: JSON.stringify({
          month: input.month,
          mode: input.mode,
          revision: rosterRow.revision,
          window: input.window ?? null,
          summary: result.summary,
        }),
        actor: 'demo',
      },
      client,
    );

    return {
      roster: rosterDto(rosterRow),
      entries: entryRows.map(entryDto),
      covers: coverRows.map(coverDto),
      coverage: result.coverage,
      conflicts: result.conflicts,
      summary: result.summary,
    };
  });
}

// ---------------------------------------------------------------------------
// Validate
// ---------------------------------------------------------------------------

export async function validateRoster(monthRaw: string, body: unknown): Promise<unknown> {
  const month = parseMonth(monthRaw);
  parseInput(EmptyObjectSchema, body);
  const roster = await findRosterByMonth(month);
  if (!roster) notFound('Roster not found.');
  const bundle = await loadConfigBundle();
  const config = buildEngineConfig(bundle);
  const { state } = await loadStored(undefined, roster.id, month);
  return { conflicts: validate(state, config), coverage: computeCoverage(state, config) };
}

// ---------------------------------------------------------------------------
// Manual entry edits
// ---------------------------------------------------------------------------

export async function patchEntries(monthRaw: string, body: unknown): Promise<unknown> {
  const month = parseMonth(monthRaw);
  const input = parseInput(EntriesPatchSchema, body);

  return withAdvisoryLock(async (client) => {
    const roster = await findRosterByMonth(month, client);
    if (!roster) notFound('Roster not found.');
    assertRevision(roster, input.expectedRevision);

    const bundle = await loadConfigBundle(client);
    const config = buildEngineConfig(bundle);
    const inputs = buildEngineInputs(bundle);
    const { entryRows, state } = await loadStored(client, roster.id, month);

    const entryRowByKey = new Map(entryRows.map((row) => [keyOf(row.employeeId, row.date), row]));
    const lockedKeys = new Set(
      resolveLockedEntries(config, inputs, datesInMonth(month)).map((entry) =>
        keyOf(entry.employeeId, entry.date),
      ),
    );
    const editableStatuses = new Set(['WORKING', 'WEEKLY_OFF']);

    for (const change of input.changes) {
      if (change.date.slice(0, 7) !== month) {
        invalid(`date ${change.date} is not inside ${month}.`);
      }
      const employee = bundle.employees.find((item) => item.id === change.employeeId);
      if (!employee) invalid('employeeId does not match an employee.');
      if (!employee.isActive) invalid('employeeId must be an active employee.');
      const key = keyOf(change.employeeId, change.date);
      const row = entryRowByKey.get(key);
      if (!row) invalid(`No roster entry exists for ${change.employeeId} on ${change.date}.`);
      if (
        row.origin === 'INPUT_LOCKED' ||
        !editableStatuses.has(row.status) ||
        lockedKeys.has(key)
      ) {
        throw new AppError('LOCKED_ENTRY', 'This day is locked and cannot be edited.', {
          details: {
            employeeId: change.employeeId,
            date: change.date,
            status: row.status,
            origin: row.origin,
          },
        });
      }
    }

    const baselineConflicts = validate(state, config);
    const entryByKey = new Map(
      state.entries.map((entry) => [keyOf(entry.employeeId, entry.date), entry]),
    );
    const finalChangeByKey = new Map<
      string,
      { employeeId: string; date: string; status: 'WORKING' | 'WEEKLY_OFF' }
    >();
    for (const change of input.changes) {
      finalChangeByKey.set(keyOf(change.employeeId, change.date), change);
    }

    const updatedDtos: unknown[] = [];
    for (const change of finalChangeByKey.values()) {
      const key = keyOf(change.employeeId, change.date);
      const row = entryRowByKey.get(key);
      if (!row) continue;
      await updateRosterEntry(row.id, { status: change.status, origin: 'MANUAL' }, client);
      const stateEntry = entryByKey.get(key);
      if (stateEntry) {
        stateEntry.status = change.status;
        stateEntry.origin = 'MANUAL';
      }
      updatedDtos.push(
        entryDto({
          id: row.id,
          employeeId: row.employeeId,
          date: row.date,
          status: change.status,
          origin: 'MANUAL',
        }),
      );
    }
    const afterConflicts = validate(state, config);
    const delta = conflictDelta(baselineConflicts, afterConflicts);
    const updated = await updateRoster(
      roster.id,
      {
        status: 'DRAFT',
        revision: roster.revision + 1,
        publishedAt: null,
      },
      client,
    );
    await createAuditEntry(
      {
        roster: roster.id,
        rosterId: roster.id,
        kind: 'MANUAL_EDIT',
        summary: `Edit entries ${month}`,
        payload: JSON.stringify({ changes: input.changes, revision: updated.revision }),
        actor: 'demo',
      },
      client,
    );
    return {
      revision: updated.revision,
      entries: updatedDtos,
      delta,
      conflicts: afterConflicts,
    };
  });
}

// ---------------------------------------------------------------------------
// Covers
// ---------------------------------------------------------------------------

export async function addCover(monthRaw: string, body: unknown): Promise<unknown> {
  const month = parseMonth(monthRaw);
  const input = parseInput(CoverCreateSchema, body);

  return withAdvisoryLock(async (client) => {
    const roster = await findRosterByMonth(month, client);
    if (!roster) notFound('Roster not found.');
    assertRevision(roster, input.expectedRevision);

    const bundle = await loadConfigBundle(client);
    const config = buildEngineConfig(bundle);
    const inputs = buildEngineInputs(bundle);
    const { entryRows, state } = await loadStored(client, roster.id, month);

    if (input.date.slice(0, 7) !== month) invalid(`date ${input.date} is not inside ${month}.`);
    const employee = bundle.employees.find((item) => item.id === input.employeeId);
    if (!employee) invalid('employeeId does not match an employee.');
    if (!employee.isActive) invalid('employeeId must be an active employee.');
    const process = bundle.processes.find((item) => item.id === input.processId);
    if (!process) invalid('processId does not match a process.');
    if (!process.isActive) invalid('processId must be an active process.');
    const hasTypeAssignment = bundle.assignments.some((assignment) => {
      if (assignment.employeeId !== input.employeeId) return false;
      const assignedProcess = bundle.processes.find((item) => item.id === assignment.processId);
      return assignedProcess?.processTypeId === process.processTypeId;
    });
    if (!hasTypeAssignment) {
      invalid('The employee needs an assignment to a process of the same process type.');
    }
    if (
      state.covers.some(
        (cover) =>
          cover.processId === input.processId &&
          cover.employeeId === input.employeeId &&
          cover.date === input.date,
      )
    ) {
      throw new AppError('CONFLICT', 'This cover already exists.');
    }

    const allocationPercent =
      input.allocationPercent ?? config.settings.defaultCoverAllocationPercent;
    const baselineConflicts = validate(state, config);

    const coverRow = await createCoverAssignment(
      {
        roster: roster.id,
        rosterId: roster.id,
        process: process.id,
        processId: process.id,
        employee: employee.id,
        employeeId: employee.id,
        date: input.date,
        allocationPercent,
        origin: 'MANUAL',
      },
      client,
    );
    state.covers.push({
      processId: process.id,
      employeeId: employee.id,
      date: input.date,
      allocationPercent,
      origin: 'MANUAL',
    });

    const changedEntries: unknown[] = [];
    if (ownRegularProcessIds(config, employee.id).length === 0) {
      const resolved = resolveDayStatus(config, inputs, employee.id, input.date, state.covers);
      const row = entryRows.find(
        (item) => item.employeeId === employee.id && item.date === input.date,
      );
      if (row && (row.status !== resolved.status || row.origin !== resolved.origin)) {
        await updateRosterEntry(
          row.id,
          { status: resolved.status, origin: resolved.origin },
          client,
        );
        const stateEntry = state.entries.find(
          (entry) => entry.employeeId === employee.id && entry.date === input.date,
        );
        if (stateEntry) {
          stateEntry.status = resolved.status;
          stateEntry.origin = resolved.origin;
        }
        changedEntries.push(
          entryDto({
            id: row.id,
            employeeId: row.employeeId,
            date: row.date,
            status: resolved.status,
            origin: resolved.origin,
          }),
        );
      } else if (row) {
        changedEntries.push(
          entryDto({
            id: row.id,
            employeeId: row.employeeId,
            date: row.date,
            status: row.status,
            origin: row.origin,
          }),
        );
      }
    } else {
      const row = entryRows.find(
        (item) => item.employeeId === employee.id && item.date === input.date,
      );
      if (row) {
        changedEntries.push(
          entryDto({
            id: row.id,
            employeeId: row.employeeId,
            date: row.date,
            status: row.status,
            origin: row.origin,
          }),
        );
      }
    }

    const afterConflicts = validate(state, config);
    const delta = conflictDelta(baselineConflicts, afterConflicts);
    const updated = await updateRoster(
      roster.id,
      { status: 'DRAFT', revision: roster.revision + 1, publishedAt: null },
      client,
    );
    await createAuditEntry(
      {
        roster: roster.id,
        rosterId: roster.id,
        kind: 'COVER_ADD',
        summary: `Add cover ${process.id} for ${employee.id} on ${input.date}`,
        payload: JSON.stringify({
          coverId: coverRow.id,
          processId: process.id,
          employeeId: employee.id,
          date: input.date,
          allocationPercent,
          revision: updated.revision,
        }),
        actor: 'demo',
      },
      client,
    );
    return {
      revision: updated.revision,
      cover: coverDto(coverRow),
      entries: changedEntries,
      delta,
      conflicts: afterConflicts,
    };
  });
}

export async function removeCover(
  monthRaw: string,
  coverIdRaw: string,
  expectedRevisionRaw: string | null,
): Promise<unknown> {
  const month = parseMonth(monthRaw);
  const coverId = parseIdParam(coverIdRaw, 'coverId');
  if (!expectedRevisionRaw || !/^\d+$/.test(expectedRevisionRaw)) {
    invalid('expectedRevision must be a positive integer.');
  }
  const expectedRevision = Number(expectedRevisionRaw);
  if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
    invalid('expectedRevision must be a positive integer.');
  }

  return withAdvisoryLock(async (client) => {
    const roster = await findRosterByMonth(month, client);
    if (!roster) notFound('Roster not found.');
    assertRevision(roster, expectedRevision);

    const cover = await findCoverAssignmentById(coverId, client);
    if (!cover || cover.rosterId !== roster.id) notFound('Cover not found.');

    const bundle = await loadConfigBundle(client);
    const config = buildEngineConfig(bundle);
    const inputs = buildEngineInputs(bundle);
    const { entryRows, state } = await loadStored(client, roster.id, month);
    const baselineConflicts = validate(state, config);

    await deleteCoverAssignment(cover.id, client);
    state.covers = state.covers.filter(
      (item) =>
        !(
          item.processId === cover.processId &&
          item.employeeId === cover.employeeId &&
          item.date === cover.date
        ),
    );

    const changedEntries: unknown[] = [];
    if (ownRegularProcessIds(config, cover.employeeId).length === 0) {
      const resolved = resolveDayStatus(config, inputs, cover.employeeId, cover.date, state.covers);
      const row = entryRows.find(
        (item) => item.employeeId === cover.employeeId && item.date === cover.date,
      );
      if (row && (row.status !== resolved.status || row.origin !== resolved.origin)) {
        await updateRosterEntry(
          row.id,
          { status: resolved.status, origin: resolved.origin },
          client,
        );
        const stateEntry = state.entries.find(
          (entry) => entry.employeeId === cover.employeeId && entry.date === cover.date,
        );
        if (stateEntry) {
          stateEntry.status = resolved.status;
          stateEntry.origin = resolved.origin;
        }
        changedEntries.push(
          entryDto({
            id: row.id,
            employeeId: row.employeeId,
            date: row.date,
            status: resolved.status,
            origin: resolved.origin,
          }),
        );
      } else if (row) {
        changedEntries.push(
          entryDto({
            id: row.id,
            employeeId: row.employeeId,
            date: row.date,
            status: row.status,
            origin: row.origin,
          }),
        );
      }
    }

    const afterConflicts = validate(state, config);
    const delta = conflictDelta(baselineConflicts, afterConflicts);
    const updated = await updateRoster(
      roster.id,
      { status: 'DRAFT', revision: roster.revision + 1, publishedAt: null },
      client,
    );
    await createAuditEntry(
      {
        roster: roster.id,
        rosterId: roster.id,
        kind: 'COVER_REMOVE',
        summary: `Remove cover ${coverId}`,
        payload: JSON.stringify({
          coverId,
          processId: cover.processId,
          employeeId: cover.employeeId,
          date: cover.date,
          revision: updated.revision,
        }),
        actor: 'demo',
      },
      client,
    );
    return {
      revision: updated.revision,
      entries: changedEntries,
      delta,
      conflicts: afterConflicts,
    };
  });
}

// ---------------------------------------------------------------------------
// Publish / unpublish
// ---------------------------------------------------------------------------

export async function publishRoster(monthRaw: string, body: unknown): Promise<unknown> {
  const month = parseMonth(monthRaw);
  const input = parseInput(ExpectedRevisionSchema, body);
  return withAdvisoryLock(async (client) => {
    const roster = await findRosterByMonth(month, client);
    if (!roster) notFound('Roster not found.');
    assertRevision(roster, input.expectedRevision);

    const bundle = await loadConfigBundle(client);
    const config = buildEngineConfig(bundle);
    const { state } = await loadStored(client, roster.id, month);
    const conflicts = validate(state, config);
    const blocking = conflicts.filter(
      (conflict) => !conflict.isRollup && conflict.severity === 'ERROR',
    );
    if (blocking.length > 0) {
      throw new AppError('ROSTER_NOT_PUBLISHABLE', 'Roster has blocking conflicts.', {
        details: { conflicts: blocking },
      });
    }
    const now = new Date().toISOString();
    const updated = await updateRoster(
      roster.id,
      { status: 'PUBLISHED', publishedAt: now, revision: roster.revision + 1 },
      client,
    );
    await createAuditEntry(
      {
        roster: roster.id,
        rosterId: roster.id,
        kind: 'PUBLISH',
        summary: `Publish ${month}`,
        payload: JSON.stringify({ month, revision: updated.revision, publishedAt: now }),
        actor: 'demo',
      },
      client,
    );
    return { roster: rosterDto(updated) };
  });
}

export async function unpublishRoster(monthRaw: string, body: unknown): Promise<unknown> {
  const month = parseMonth(monthRaw);
  const input = parseInput(ExpectedRevisionSchema, body);
  return withAdvisoryLock(async (client) => {
    const roster = await findRosterByMonth(month, client);
    if (!roster) notFound('Roster not found.');
    assertRevision(roster, input.expectedRevision);
    if (roster.status !== 'PUBLISHED') {
      throw new AppError('CONFLICT', 'Only a published roster can be unpublished.');
    }
    const updated = await updateRoster(
      roster.id,
      { status: 'DRAFT', publishedAt: null, revision: roster.revision + 1 },
      client,
    );
    await createAuditEntry(
      {
        roster: roster.id,
        rosterId: roster.id,
        kind: 'UNPUBLISH',
        summary: `Unpublish ${month}`,
        payload: JSON.stringify({ month, revision: updated.revision }),
        actor: 'demo',
      },
      client,
    );
    return { roster: rosterDto(updated) };
  });
}

// ---------------------------------------------------------------------------
// Suggestions for one conflict
// ---------------------------------------------------------------------------

export async function getConflictSuggestions(
  monthRaw: string,
  conflictIdRaw: string,
): Promise<unknown> {
  const month = parseMonth(monthRaw);
  let conflictId = conflictIdRaw;
  try {
    conflictId = decodeURIComponent(conflictIdRaw);
  } catch {
    conflictId = conflictIdRaw;
  }
  const roster = await findRosterByMonth(month);
  if (!roster) notFound('Roster not found.');
  const bundle = await loadConfigBundle();
  const config = buildEngineConfig(bundle);
  const { state } = await loadStored(undefined, roster.id, month);
  const conflicts = validate(state, config);
  const conflict = conflicts.find((item) => item.id === conflictId);
  if (!conflict) notFound('Conflict not found.');
  const suggestions = suggest(conflict, state, config);
  const enriched: Conflict = { ...conflict, suggestions };
  return { conflict: enriched, suggestions };
}

// ---------------------------------------------------------------------------
// Audit list
// ---------------------------------------------------------------------------

export async function listAudit(monthRaw: string, url: URL): Promise<unknown> {
  const month = parseMonth(monthRaw);
  const roster = await findRosterByMonth(month);
  if (!roster) notFound('Roster not found.');
  const params = parseCursorParams({
    limit: url.searchParams.get('limit'),
    cursor: url.searchParams.get('cursor'),
    sort: url.searchParams.get('sort'),
    sortAllowlist: ['createdAt'],
  });
  const rows = await findAuditEntriesByRosterId(roster.id);
  let items = rows
    .map(auditDto)
    .sort((a, b) =>
      a.createdAt > b.createdAt
        ? -1
        : a.createdAt < b.createdAt
          ? 1
          : a.id > b.id
            ? -1
            : a.id < b.id
              ? 1
              : 0,
    );
  if (params.cursor) {
    const decoded = decodeCursor(params.cursor);
    const sortValue = String(decoded.sortValue);
    items = items.filter(
      (item) =>
        item.createdAt < sortValue || (item.createdAt === sortValue && item.id < decoded.id),
    );
  }
  const page = items.slice(0, params.limit);
  const last = page[page.length - 1];
  const hasMore = page.length < items.length;
  return {
    items: page,
    nextCursor: hasMore && last ? encodeCursor({ sortValue: last.createdAt, id: last.id }) : null,
  };
}

// ---------------------------------------------------------------------------
// CSV export
// ---------------------------------------------------------------------------

function csvCell(value: string): string {
  let cell = value;
  if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`;
  cell = cell.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');
  if (/[",\r\n]/.test(cell)) cell = `"${cell.replace(/"/g, '""')}"`;
  return cell;
}

function csvBody(rows: string[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export async function exportCsv(
  monthRaw: string,
  url: URL,
): Promise<{ csv: string; filename: string }> {
  const month = parseMonth(monthRaw);
  const query = parseInput(ExportQuerySchema, {
    type: url.searchParams.get('type'),
    format: url.searchParams.get('format'),
  });
  const roster = await findRosterByMonth(month);
  if (!roster) notFound('Roster not found.');
  const bundle = await loadConfigBundle();
  const config = buildEngineConfig(bundle);
  const { state } = await loadStored(undefined, roster.id, month);

  if (query.type === 'roster') {
    const employeeById = new Map(bundle.employees.map((employee) => [employee.id, employee]));
    const podNameById = new Map(bundle.pods.map((pod) => [pod.id, pod.name]));
    const entries = [...state.entries].sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      const ea = employeeById.get(a.employeeId);
      const eb = employeeById.get(b.employeeId);
      const codeA = ea?.employeeCode ?? '';
      const codeB = eb?.employeeCode ?? '';
      if (codeA !== codeB) return codeA < codeB ? -1 : 1;
      return a.employeeId < b.employeeId ? -1 : a.employeeId > b.employeeId ? 1 : 0;
    });
    const rows: string[][] = [
      ['employee_code', 'employee_name', 'pod', 'date', 'day_status', 'origin'],
    ];
    for (const entry of entries) {
      const employee = employeeById.get(entry.employeeId);
      rows.push([
        employee?.employeeCode ?? entry.employeeId,
        employee?.fullName ?? entry.employeeId,
        employee?.podId ? (podNameById.get(employee.podId) ?? '') : '',
        entry.date,
        entry.status,
        entry.origin,
      ]);
    }
    return { csv: csvBody(rows), filename: `roster-${month}.csv` };
  }

  const conflicts = validate(state, config);
  const processById = new Map(bundle.processes.map((process) => [process.id, process]));
  const brandNameById = new Map(bundle.brands.map((brand) => [brand.id, brand.name]));
  const employeeById = new Map(bundle.employees.map((employee) => [employee.id, employee]));
  const rows: string[][] = [
    [
      'severity',
      'code',
      'is_rollup',
      'date',
      'brand',
      'process',
      'employee',
      'causes',
      'explanation',
    ],
  ];
  for (const conflict of conflicts) {
    const process = conflict.scope.processId
      ? processById.get(conflict.scope.processId)
      : undefined;
    let brand = '';
    if (conflict.scope.brandIds && conflict.scope.brandIds.length > 0) {
      brand = conflict.scope.brandIds
        .map((brandId) => brandNameById.get(brandId) ?? brandId)
        .join('; ');
    } else {
      const brandId = conflict.scope.brandId ?? process?.brandId;
      brand = brandId ? (brandNameById.get(brandId) ?? brandId) : '';
    }
    const employee = conflict.scope.employeeId
      ? employeeById.get(conflict.scope.employeeId)
      : undefined;
    const causes = [...conflict.causes]
      .map((cause) => {
        if (!cause.employeeId) return cause.type;
        const item = employeeById.get(cause.employeeId);
        return `${cause.type}:${item?.employeeCode ?? cause.employeeId}`;
      })
      .sort()
      .join('; ');
    rows.push([
      conflict.severity,
      conflict.code,
      conflict.isRollup ? 'true' : 'false',
      conflict.scope.date ?? '',
      brand,
      process?.name ?? '',
      employee?.fullName ?? '',
      causes,
      conflict.explanation,
    ]);
  }
  return { csv: csvBody(rows), filename: `conflicts-${month}.csv` };
}
