import { AppError } from '@/lib/errors';
import { parseInput, parseIdParam } from '@/lib/validation';
import { decodeCursor, encodeCursor, parseCursorParams } from '@/lib/pagination';
import { addDays } from '@/domain/dates';
import type { CompOff, Leave, Unavailability } from '@/domain/types';
import {
  CompOffCreateSchema,
  CompOffUpdateSchema,
  LeaveCreateSchema,
  LeaveUpdateSchema,
  UnavailabilityCreateSchema,
  UnavailabilityUpdateSchema,
  isAvailabilityResource,
  type AvailabilityResource,
} from '@/types/availability';
import { loadConfigBundle, type ConfigBundle } from './configLoader';
import { applyChange, type ChangeImpact, type TouchScope } from './changeApplier';
import {
  createLeave,
  deleteLeave,
  findAllLeaves,
  findLeaveById,
  updateLeave,
} from '@/repositories/leaveRepository';
import {
  createCompOff,
  deleteCompOff,
  findAllCompOffs,
  findCompOffById,
  updateCompOff,
} from '@/repositories/compOffRepository';
import {
  createUnavailability,
  deleteUnavailability,
  findAllUnavailability,
  findUnavailabilityById,
  updateUnavailability,
} from '@/repositories/unavailabilityRepository';
import { withAdvisoryLock } from '@/repositories/transaction';

type LeaveRow = NonNullable<Awaited<ReturnType<typeof findLeaveById>>>;
type CompOffRow = NonNullable<Awaited<ReturnType<typeof findCompOffById>>>;
type UnavailabilityRow = NonNullable<Awaited<ReturnType<typeof findUnavailabilityById>>>;

function iso(value: Date | string): string {
  return typeof value === 'string' ? value : value.toISOString();
}

function leaveDto(row: LeaveRow) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    startDate: row.startDate,
    endDate: row.endDate,
    status: row.status,
    reason: row.reason ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function compOffDto(row: CompOffRow) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    date: row.date,
    status: row.status,
    reason: row.reason ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function unavailabilityDto(row: UnavailabilityRow) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    date: row.date,
    reason: row.reason ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function notFound(label: string): never {
  throw new AppError('NOT_FOUND', `${label} not found.`);
}

function conflict(message: string): never {
  throw new AppError('CONFLICT', message);
}

function invalid(message: string): never {
  throw new AppError('VALIDATION_ERROR', message);
}

function assertEmployeeExists(bundle: ConfigBundle, employeeId: string): void {
  if (!bundle.employees.some((employee) => employee.id === employeeId)) {
    invalid('employeeId does not match an employee.');
  }
}

function mapDbError(error: unknown): never {
  if (error instanceof AppError) throw error;
  const code = (error as { code?: string } | null)?.code;
  if (code === 'P2002' || code === '23505') {
    conflict('A duplicate availability record exists.');
  }
  if (code === 'P2003' || code === '23503') {
    conflict('This record references a missing record.');
  }
  if (code === 'P2010' || code === '23514') invalid('Input breaks a data rule.');
  throw error;
}

function pageOf<T extends { id: string }>(
  items: T[],
  cursor: string | undefined,
  limit: number,
): { items: T[]; nextCursor: string | null } {
  const sorted = [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let start = 0;
  if (cursor) {
    const decoded = decodeCursor(cursor);
    const index = sorted.findIndex((item) => item.id > decoded.id);
    start = index === -1 ? sorted.length : index;
  }
  const page = sorted.slice(start, start + limit);
  const last = page[page.length - 1];
  const hasMore = start + page.length < sorted.length;
  return {
    items: page,
    nextCursor: hasMore && last ? encodeCursor({ sortValue: last.id, id: last.id }) : null,
  };
}

function parseListParams(url: URL): { limit: number; cursor?: string } {
  const params = parseCursorParams({
    limit: url.searchParams.get('limit'),
    cursor: url.searchParams.get('cursor'),
    sort: url.searchParams.get('sort'),
    sortAllowlist: ['id'],
  });
  return { limit: params.limit, cursor: params.cursor };
}

function requireAvailability(value: string): AvailabilityResource {
  if (!isAvailabilityResource(value)) throw new AppError('NOT_FOUND', 'Not found.');
  return value;
}

function datesBetween(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  let current = startDate;
  let guard = 0;
  while (current <= endDate && guard < 4000) {
    dates.push(current);
    current = addDays(current, 1);
    guard += 1;
  }
  return dates;
}

function leaveFingerprint(leave: Pick<Leave, 'employeeId' | 'startDate' | 'endDate' | 'status'>) {
  return leave.status === 'APPROVED'
    ? `${leave.employeeId}|${leave.startDate}|${leave.endDate}|APPROVED`
    : `${leave.employeeId}|NOT_APPROVED`;
}

function leaveScope(before: Leave | undefined, after: Leave | undefined): TouchScope {
  if (before && after && leaveFingerprint(before) === leaveFingerprint(after)) return 'none';
  if (before && !after && before.status !== 'APPROVED') return 'none';
  if (after && !before && after.status !== 'APPROVED') return 'none';
  const dates = new Set<string>();
  if (before?.status === 'APPROVED') {
    for (const date of datesBetween(before.startDate, before.endDate)) dates.add(date);
  }
  if (after?.status === 'APPROVED') {
    for (const date of datesBetween(after.startDate, after.endDate)) dates.add(date);
  }
  if (dates.size === 0) return 'none';
  return { dates: [...dates] };
}

function compOffFingerprint(compOff: Pick<CompOff, 'employeeId' | 'date' | 'status'>): string {
  return compOff.status === 'APPROVED'
    ? `${compOff.employeeId}|${compOff.date}|APPROVED`
    : `${compOff.employeeId}|NOT_APPROVED`;
}

function compOffScope(before: CompOff | undefined, after: CompOff | undefined): TouchScope {
  if (before && after && compOffFingerprint(before) === compOffFingerprint(after)) return 'none';
  if (before && !after && before.status !== 'APPROVED') return 'none';
  if (after && !before && after.status !== 'APPROVED') return 'none';
  const dates = new Set<string>();
  if (before?.status === 'APPROVED') dates.add(before.date);
  if (after?.status === 'APPROVED') dates.add(after.date);
  if (dates.size === 0) return 'none';
  return { dates: [...dates] };
}

function unavailabilityFingerprint(record: Pick<Unavailability, 'employeeId' | 'date'>): string {
  return `${record.employeeId}|${record.date}`;
}

function unavailabilityScope(
  before: Unavailability | undefined,
  after: Unavailability | undefined,
): TouchScope {
  if (before && after && unavailabilityFingerprint(before) === unavailabilityFingerprint(after)) {
    return 'none';
  }
  const dates = new Set<string>();
  if (before) dates.add(before.date);
  if (after) dates.add(after.date);
  if (dates.size === 0) return 'none';
  return { dates: [...dates] };
}

function assertNotDuplicateCompOff(
  bundle: ConfigBundle,
  employeeId: string,
  date: string,
  status: string,
  excludeId?: string,
): void {
  if (status === 'CANCELLED') return;
  const duplicate = bundle.compOffs.some(
    (item) =>
      item.id !== excludeId &&
      item.employeeId === employeeId &&
      item.date === date &&
      item.status !== 'CANCELLED',
  );
  if (duplicate) conflict('This employee already has a comp-off on this date.');
}

function assertNotDuplicateUnavailability(
  bundle: ConfigBundle,
  employeeId: string,
  date: string,
  excludeId?: string,
): void {
  const duplicate = bundle.unavailability.some(
    (item) => item.id !== excludeId && item.employeeId === employeeId && item.date === date,
  );
  if (duplicate) conflict('This employee already has an unavailability record on this date.');
}

// ---------------------------------------------------------------------------
// Read operations
// ---------------------------------------------------------------------------

export async function getAvailabilityCollection(
  resourceRaw: string,
  url: URL,
): Promise<{ items: unknown[]; nextCursor: string | null }> {
  const resource = requireAvailability(resourceRaw);
  const { limit, cursor } = parseListParams(url);
  switch (resource) {
    case 'leaves': {
      const rows = await findAllLeaves();
      return pageOf(rows.map(leaveDto), cursor, limit);
    }
    case 'comp-offs': {
      const rows = await findAllCompOffs();
      return pageOf(rows.map(compOffDto), cursor, limit);
    }
    case 'unavailability': {
      const rows = await findAllUnavailability();
      return pageOf(rows.map(unavailabilityDto), cursor, limit);
    }
  }
}

export async function getAvailabilityItem(
  resourceRaw: string,
  idRaw: string,
): Promise<{ item: unknown }> {
  const resource = requireAvailability(resourceRaw);
  const id = parseIdParam(idRaw);
  switch (resource) {
    case 'leaves': {
      const row = await findLeaveById(id);
      if (!row) notFound('Leave');
      return { item: leaveDto(row) };
    }
    case 'comp-offs': {
      const row = await findCompOffById(id);
      if (!row) notFound('Comp-off');
      return { item: compOffDto(row) };
    }
    case 'unavailability': {
      const row = await findUnavailabilityById(id);
      if (!row) notFound('Unavailability');
      return { item: unavailabilityDto(row) };
    }
  }
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export interface AvailabilityMutationResult {
  item: unknown;
  impact: ChangeImpact[];
}

export async function createAvailabilityItem(
  resourceRaw: string,
  body: unknown,
): Promise<AvailabilityMutationResult> {
  const resource = requireAvailability(resourceRaw);
  return withAdvisoryLock(async (client) => {
    const baseline = await loadConfigBundle(client);
    try {
      switch (resource) {
        case 'leaves': {
          const input = parseInput(LeaveCreateSchema, body);
          assertEmployeeExists(baseline, input.employeeId);
          const status = input.status ?? 'REQUESTED';
          const row = await createLeave(
            {
              employee: input.employeeId,
              employeeId: input.employeeId,
              startDate: input.startDate,
              endDate: input.endDate,
              status,
              reason: input.reason ?? null,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const created: Leave = {
            id: row.id,
            employeeId: row.employeeId,
            startDate: row.startDate,
            endDate: row.endDate,
            status: row.status as Leave['status'],
            reason: row.reason ?? null,
          };
          const impact = await applyChange({
            label: `Create leave ${row.id}`,
            kind: 'AVAILABILITY_CHANGE',
            payload: { resource, action: 'create', id: row.id, change: input },
            baseline,
            after,
            scope: leaveScope(undefined, created),
            client,
          });
          return { item: leaveDto(row), impact };
        }
        case 'comp-offs': {
          const input = parseInput(CompOffCreateSchema, body);
          assertEmployeeExists(baseline, input.employeeId);
          const status = input.status ?? 'REQUESTED';
          assertNotDuplicateCompOff(baseline, input.employeeId, input.date, status);
          const row = await createCompOff(
            {
              employee: input.employeeId,
              employeeId: input.employeeId,
              date: input.date,
              status,
              reason: input.reason ?? null,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const created: CompOff = {
            id: row.id,
            employeeId: row.employeeId,
            date: row.date,
            status: row.status as CompOff['status'],
            reason: row.reason ?? null,
          };
          const impact = await applyChange({
            label: `Create comp-off ${row.id}`,
            kind: 'AVAILABILITY_CHANGE',
            payload: { resource, action: 'create', id: row.id, change: input },
            baseline,
            after,
            scope: compOffScope(undefined, created),
            client,
          });
          return { item: compOffDto(row), impact };
        }
        case 'unavailability': {
          const input = parseInput(UnavailabilityCreateSchema, body);
          assertEmployeeExists(baseline, input.employeeId);
          assertNotDuplicateUnavailability(baseline, input.employeeId, input.date);
          const row = await createUnavailability(
            {
              employee: input.employeeId,
              employeeId: input.employeeId,
              date: input.date,
              reason: input.reason ?? null,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const created: Unavailability = {
            id: row.id,
            employeeId: row.employeeId,
            date: row.date,
            reason: row.reason ?? null,
          };
          const impact = await applyChange({
            label: `Create unavailability ${row.id}`,
            kind: 'AVAILABILITY_CHANGE',
            payload: { resource, action: 'create', id: row.id, change: input },
            baseline,
            after,
            scope: unavailabilityScope(undefined, created),
            client,
          });
          return { item: unavailabilityDto(row), impact };
        }
      }
    } catch (error) {
      mapDbError(error);
    }
  });
}

export async function updateAvailabilityItem(
  resourceRaw: string,
  idRaw: string,
  body: unknown,
): Promise<AvailabilityMutationResult> {
  const resource = requireAvailability(resourceRaw);
  const id = parseIdParam(idRaw);

  return withAdvisoryLock(async (client) => {
    const baseline = await loadConfigBundle(client);
    try {
      switch (resource) {
        case 'leaves': {
          const existing = await findLeaveById(id, client);
          if (!existing) notFound('Leave');
          const before = baseline.leaves.find((leave) => leave.id === id);
          if (!before) notFound('Leave');
          const patch = parseInput(LeaveUpdateSchema, body);
          const merged = parseInput(LeaveCreateSchema, {
            employeeId: existing.employeeId,
            startDate: existing.startDate,
            endDate: existing.endDate,
            status: existing.status,
            reason: existing.reason ?? null,
            ...patch,
          });
          assertEmployeeExists(baseline, merged.employeeId);
          const row = await updateLeave(
            id,
            {
              employee: merged.employeeId,
              employeeId: merged.employeeId,
              startDate: merged.startDate,
              endDate: merged.endDate,
              status: merged.status ?? existing.status,
              reason: merged.reason ?? null,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const afterLeave = after.leaves.find((leave) => leave.id === id);
          const impact = await applyChange({
            label: `Update leave ${id}`,
            kind: 'AVAILABILITY_CHANGE',
            payload: { resource, action: 'update', id, change: patch },
            baseline,
            after,
            scope: leaveScope(before, afterLeave),
            client,
          });
          return { item: leaveDto(row), impact };
        }
        case 'comp-offs': {
          const existing = await findCompOffById(id, client);
          if (!existing) notFound('Comp-off');
          const before = baseline.compOffs.find((item) => item.id === id);
          if (!before) notFound('Comp-off');
          const patch = parseInput(CompOffUpdateSchema, body);
          const merged = parseInput(CompOffCreateSchema, {
            employeeId: existing.employeeId,
            date: existing.date,
            status: existing.status,
            reason: existing.reason ?? null,
            ...patch,
          });
          assertEmployeeExists(baseline, merged.employeeId);
          const status = merged.status ?? existing.status;
          assertNotDuplicateCompOff(baseline, merged.employeeId, merged.date, status, id);
          const row = await updateCompOff(
            id,
            {
              employee: merged.employeeId,
              employeeId: merged.employeeId,
              date: merged.date,
              status,
              reason: merged.reason ?? null,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const afterRecord = after.compOffs.find((item) => item.id === id);
          const impact = await applyChange({
            label: `Update comp-off ${id}`,
            kind: 'AVAILABILITY_CHANGE',
            payload: { resource, action: 'update', id, change: patch },
            baseline,
            after,
            scope: compOffScope(before, afterRecord),
            client,
          });
          return { item: compOffDto(row), impact };
        }
        case 'unavailability': {
          const existing = await findUnavailabilityById(id, client);
          if (!existing) notFound('Unavailability');
          const before = baseline.unavailability.find((item) => item.id === id);
          if (!before) notFound('Unavailability');
          const patch = parseInput(UnavailabilityUpdateSchema, body);
          const merged = parseInput(UnavailabilityCreateSchema, {
            employeeId: existing.employeeId,
            date: existing.date,
            reason: existing.reason ?? null,
            ...patch,
          });
          assertEmployeeExists(baseline, merged.employeeId);
          assertNotDuplicateUnavailability(baseline, merged.employeeId, merged.date, id);
          const row = await updateUnavailability(
            id,
            {
              employee: merged.employeeId,
              employeeId: merged.employeeId,
              date: merged.date,
              reason: merged.reason ?? null,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const afterRecord = after.unavailability.find((item) => item.id === id);
          const impact = await applyChange({
            label: `Update unavailability ${id}`,
            kind: 'AVAILABILITY_CHANGE',
            payload: { resource, action: 'update', id, change: patch },
            baseline,
            after,
            scope: unavailabilityScope(before, afterRecord),
            client,
          });
          return { item: unavailabilityDto(row), impact };
        }
      }
    } catch (error) {
      mapDbError(error);
    }
  });
}

export async function deleteAvailabilityItem(resourceRaw: string, idRaw: string): Promise<void> {
  const resource = requireAvailability(resourceRaw);
  const id = parseIdParam(idRaw);

  await withAdvisoryLock(async (client) => {
    const baseline = await loadConfigBundle(client);
    try {
      switch (resource) {
        case 'leaves': {
          const existing = await findLeaveById(id, client);
          if (!existing) notFound('Leave');
          const before = baseline.leaves.find((leave) => leave.id === id);
          await deleteLeave(id, client);
          const after = await loadConfigBundle(client);
          await applyChange({
            label: `Delete leave ${id}`,
            kind: 'AVAILABILITY_CHANGE',
            payload: { resource, action: 'delete', id },
            baseline,
            after,
            scope: leaveScope(before, undefined),
            client,
          });
          return;
        }
        case 'comp-offs': {
          const existing = await findCompOffById(id, client);
          if (!existing) notFound('Comp-off');
          const before = baseline.compOffs.find((item) => item.id === id);
          await deleteCompOff(id, client);
          const after = await loadConfigBundle(client);
          await applyChange({
            label: `Delete comp-off ${id}`,
            kind: 'AVAILABILITY_CHANGE',
            payload: { resource, action: 'delete', id },
            baseline,
            after,
            scope: compOffScope(before, undefined),
            client,
          });
          return;
        }
        case 'unavailability': {
          const existing = await findUnavailabilityById(id, client);
          if (!existing) notFound('Unavailability');
          const before = baseline.unavailability.find((item) => item.id === id);
          await deleteUnavailability(id, client);
          const after = await loadConfigBundle(client);
          await applyChange({
            label: `Delete unavailability ${id}`,
            kind: 'AVAILABILITY_CHANGE',
            payload: { resource, action: 'delete', id },
            baseline,
            after,
            scope: unavailabilityScope(before, undefined),
            client,
          });
          return;
        }
      }
    } catch (error) {
      mapDbError(error);
    }
  });
}
