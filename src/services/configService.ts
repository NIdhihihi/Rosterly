import { AppError } from '@/lib/errors';
import { parseInput, parseIdParam } from '@/lib/validation';
import { decodeCursor, encodeCursor, parseCursorParams } from '@/lib/pagination';
import {
  AssignmentCreateSchema,
  AssignmentUpdateSchema,
  BrandCreateSchema,
  BrandUpdateSchema,
  CalendarCreateSchema,
  CalendarUpdateSchema,
  EmployeeCreateSchema,
  EmployeeUpdateSchema,
  HolidayCreateSchema,
  HolidayUpdateSchema,
  NON_SCHEDULING_SETTINGS,
  PodCreateSchema,
  PodUpdateSchema,
  ProcessCreateSchema,
  ProcessTypeCreateSchema,
  ProcessTypeUpdateSchema,
  ProcessUpdateSchema,
  RequirementOverrideCreateSchema,
  RequirementOverrideUpdateSchema,
  SettingsPutSchema,
  isConfigResource,
  type ConfigResource,
} from '@/types/config';
import { loadConfigBundle, loadSettings, type ConfigBundle } from './configLoader';
import { applyChange, type ChangeImpact, type TouchScope } from './changeApplier';
import {
  createPod as createPodRepo,
  deletePod as deletePodRepo,
  findAllPods,
  findPodById,
  updatePod as updatePodRepo,
} from '@/repositories/podRepository';
import {
  createEmployee as createEmployeeRepo,
  deleteEmployee as deleteEmployeeRepo,
  findAllEmployees,
  findEmployeeById,
  updateEmployee as updateEmployeeRepo,
} from '@/repositories/employeeRepository';
import {
  createBrand as createBrandRepo,
  deleteBrand as deleteBrandRepo,
  findAllBrands,
  findBrandById,
  updateBrand as updateBrandRepo,
} from '@/repositories/brandRepository';
import {
  createProcessType as createProcessTypeRepo,
  deleteProcessType as deleteProcessTypeRepo,
  findAllProcessTypes,
  findProcessTypeById,
  updateProcessType as updateProcessTypeRepo,
} from '@/repositories/processTypeRepository';
import {
  createProcess as createProcessRepo,
  deleteProcess as deleteProcessRepo,
  findAllProcesses,
  findProcessById,
  updateProcess as updateProcessRepo,
} from '@/repositories/processRepository';
import {
  createCalendarProfile as createCalendarProfileRepo,
  deleteCalendarProfile as deleteCalendarProfileRepo,
  deleteCalendarProfileDays,
  findAllCalendarProfiles,
  findCalendarProfileById,
  findCalendarProfileDays,
  replaceCalendarProfileDays,
  updateCalendarProfile as updateCalendarProfileRepo,
} from '@/repositories/calendarProfileRepository';
import {
  createRequirementOverride as createOverrideRepo,
  deleteRequirementOverride as deleteOverrideRepo,
  findAllRequirementOverrides,
  findRequirementOverrideById,
  updateRequirementOverride as updateOverrideRepo,
} from '@/repositories/requirementOverrideRepository';
import {
  createAssignment as createAssignmentRepo,
  deleteAssignment as deleteAssignmentRepo,
  findAllAssignments,
  findAssignmentById,
  updateAssignment as updateAssignmentRepo,
} from '@/repositories/assignmentRepository';
import {
  createHoliday as createHolidayRepo,
  deleteHoliday as deleteHolidayRepo,
  findAllHolidays,
  findHolidayByDate,
  updateHoliday as updateHolidayRepo,
} from '@/repositories/holidayRepository';
import { updateSetting } from '@/repositories/settingRepository';
import { withAdvisoryLock } from '@/repositories/transaction';
import type {
  Assignment,
  CalendarProfileDay,
  Employee,
  Process,
  RequirementOverride,
  Settings,
} from '@/domain/types';

// ---------------------------------------------------------------------------
// Row / DTO types and mappers
// ---------------------------------------------------------------------------

type PodRow = NonNullable<Awaited<ReturnType<typeof findPodById>>>;
type EmployeeRow = NonNullable<Awaited<ReturnType<typeof findEmployeeById>>>;
type BrandRow = NonNullable<Awaited<ReturnType<typeof findBrandById>>>;
type ProcessTypeRow = NonNullable<Awaited<ReturnType<typeof findProcessTypeById>>>;
type ProcessRow = NonNullable<Awaited<ReturnType<typeof findProcessById>>>;
type CalendarRow = NonNullable<Awaited<ReturnType<typeof findCalendarProfileById>>>;
type OverrideRow = NonNullable<Awaited<ReturnType<typeof findRequirementOverrideById>>>;
type AssignmentRow = NonNullable<Awaited<ReturnType<typeof findAssignmentById>>>;
type HolidayRow = NonNullable<Awaited<ReturnType<typeof findHolidayByDate>>>;

function iso(value: Date | string): string {
  return typeof value === 'string' ? value : value.toISOString();
}

function parseJsonArray(value: string | null | undefined): number[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is number => typeof item === 'number');
  } catch {
    return [];
  }
}

function podDto(row: PodRow) {
  return {
    id: row.id,
    name: row.name,
    leadEmployeeId: row.leadEmployee ?? null,
    isActive: row.isActive,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function employeeDto(row: EmployeeRow) {
  return {
    id: row.id,
    fullName: row.fullName,
    employeeCode: row.employeeCode,
    podId: row.podId ?? null,
    isActive: row.isActive,
    weeklyOffPolicy: row.weeklyOffPolicy === 'FIXED_DAYS' ? 'FIXED_DAYS' : 'FLEXIBLE',
    fixedWeeklyOffWeekdays: parseJsonArray(row.fixedWeeklyOffWeekdays),
    weeklyOffsPerWeek: row.weeklyOffsPerWeek ?? null,
    preferredWeeklyOffWeekdays: parseJsonArray(row.preferredWeeklyOffWeekdays),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function brandDto(row: BrandRow) {
  return {
    id: row.id,
    name: row.name,
    isActive: row.isActive,
    notes: row.notes ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function processTypeDto(row: ProcessTypeRow) {
  return {
    id: row.id,
    name: row.name,
    isActive: row.isActive,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function processDto(row: ProcessRow) {
  return {
    id: row.id,
    brandId: row.brandId,
    processTypeId: row.processTypeId,
    name: row.name,
    calendarProfileId: row.calendarProfileId,
    minStaffDefault: row.minStaffDefault,
    shiftStart: row.shiftStart ?? null,
    shiftEnd: row.shiftEnd ?? null,
    isActive: row.isActive,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function calendarDto(row: CalendarRow, days: CalendarProfileDay[]) {
  return {
    id: row.id,
    name: row.name,
    holidayBehaviour: row.holidayBehaviour === 'CLOSED' ? 'CLOSED' : 'OPERATES',
    days: [...days]
      .map((day) => ({ weekday: day.weekday, operates: day.operates }))
      .sort((a, b) => a.weekday - b.weekday),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function overrideDto(row: OverrideRow) {
  return {
    id: row.id,
    processId: row.processId,
    scope: row.scope === 'WEEKDAY' ? 'WEEKDAY' : 'DATE',
    date: row.date ?? null,
    weekday: row.weekday ?? null,
    operates: row.operates ?? null,
    minStaff: row.minStaff ?? null,
    reason: row.reason ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function assignmentDto(row: AssignmentRow) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    processId: row.processId,
    allocationPercent: row.allocationPercent,
    isBackupOnly: row.isBackupOnly,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function holidayDto(row: HolidayRow) {
  return {
    id: row.date,
    date: row.date,
    name: row.name,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export interface ConfigMutationResult<T = unknown> {
  item: T;
  impact?: ChangeImpact[];
}

// ---------------------------------------------------------------------------
// Validation and small helpers
// ---------------------------------------------------------------------------

const RESOURCE_SINGULAR: Record<ConfigResource, string> = {
  pods: 'pod',
  employees: 'employee',
  brands: 'brand',
  'process-types': 'process type',
  processes: 'process',
  calendars: 'calendar',
  'requirement-overrides': 'requirement override',
  assignments: 'assignment',
  holidays: 'holiday',
  settings: 'settings',
};

function requireResource(value: string): ConfigResource {
  if (!isConfigResource(value)) throw new AppError('NOT_FOUND', 'Not found.');
  return value;
}

function conflict(message: string): never {
  throw new AppError('CONFLICT', message);
}

function invalid(message: string): never {
  throw new AppError('VALIDATION_ERROR', message);
}

function notFound(label: string): never {
  throw new AppError('NOT_FOUND', `${label} not found.`);
}

function errorCode(error: unknown): string | undefined {
  return (error as { code?: string } | null)?.code;
}

/** Map database errors to the standard API errors. Re-throws AppError unchanged. */
function mapDbError(error: unknown, uniqueMessage: string): never {
  if (error instanceof AppError) throw error;
  const code = errorCode(error);
  if (code === 'P2002' || code === '23505') conflict(uniqueMessage);
  if (code === 'P2003' || code === '23503') {
    conflict('This record is referenced and cannot be deleted. Deactivate it instead.');
  }
  if (code === 'P2010' || code === '23514') invalid('Input breaks a data rule.');
  throw error;
}

function assertPodLeadExists(bundle: ConfigBundle, leadEmployeeId: string): void {
  const lead = bundle.employees.find((employee) => employee.id === leadEmployeeId);
  if (!lead) invalid('leadEmployeeId does not match an employee.');
  if (!lead.isActive) invalid('The pod lead must be an active employee.');
}

function assertPodExists(bundle: ConfigBundle, podId: string): void {
  if (!bundle.pods.some((pod) => pod.id === podId)) invalid('podId does not match a pod.');
}

function assertProcessExists(bundle: ConfigBundle, processId: string): void {
  if (!bundle.processes.some((process) => process.id === processId)) {
    invalid('processId does not match a process.');
  }
}

function assertEmployeeExists(bundle: ConfigBundle, employeeId: string): void {
  if (!bundle.employees.some((employee) => employee.id === employeeId)) {
    invalid('employeeId does not match an employee.');
  }
}

function assertOverrideScope(
  bundle: ConfigBundle,
  input: {
    processId: string;
    scope: 'DATE' | 'WEEKDAY';
    date?: string | null;
    weekday?: number | null;
  },
  excludeId?: string,
): void {
  assertProcessExists(bundle, input.processId);
  const duplicate = bundle.overrides.some((override) => {
    if (override.id === excludeId) return false;
    if (override.processId !== input.processId || override.scope !== input.scope) return false;
    if (input.scope === 'DATE') return override.date === (input.date ?? null);
    return override.weekday === (input.weekday ?? null);
  });
  if (duplicate) conflict('An override for this process and scope already exists.');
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

// ---------------------------------------------------------------------------
// Scheduling fingerprints and touch scopes
// ---------------------------------------------------------------------------

function employeeScheduling(employee: Employee): string {
  return [
    employee.weeklyOffPolicy,
    [...employee.fixedWeeklyOffWeekdays].sort().join(','),
    employee.weeklyOffsPerWeek ?? 'default',
    [...employee.preferredWeeklyOffWeekdays].sort().join(','),
  ].join('|');
}

function processScheduling(process: Process): string {
  return [
    process.isActive,
    process.brandId,
    process.calendarProfileId,
    process.minStaffDefault,
    process.shiftStart ?? '',
    process.shiftEnd ?? '',
  ].join('|');
}

function calendarScheduling(profile: {
  holidayBehaviour: string;
  days: CalendarProfileDay[];
}): string {
  return [
    profile.holidayBehaviour,
    [...profile.days]
      .sort((a, b) => a.weekday - b.weekday)
      .map((day) => `${day.weekday}:${day.operates}`)
      .join(','),
  ].join('|');
}

function overrideScheduling(override: RequirementOverride): string {
  return [
    override.processId,
    override.scope,
    override.date ?? '',
    override.weekday ?? '',
    override.operates ?? '',
    override.minStaff ?? '',
  ].join('|');
}

function overrideScope(
  before: RequirementOverride | undefined,
  after: RequirementOverride | undefined,
): TouchScope {
  const beforeKey = before ? overrideScheduling(before) : null;
  const afterKey = after ? overrideScheduling(after) : null;
  if (beforeKey === afterKey) return 'none';
  const items = [before, after].filter((item): item is RequirementOverride => Boolean(item));
  if (items.some((item) => item.scope === 'WEEKDAY')) return 'all';
  const dates = new Set<string>();
  for (const item of items) if (item.date) dates.add(item.date);
  if (dates.size === 0) return 'all';
  return { dates: [...dates] };
}

function assignmentScheduling(assignment: Assignment): string {
  return [
    assignment.employeeId,
    assignment.processId,
    assignment.allocationPercent,
    assignment.isBackupOnly,
  ].join('|');
}

function labelOf(action: string, resource: ConfigResource, id: string): string {
  return `${action} ${RESOURCE_SINGULAR[resource]} ${id}`;
}

// ---------------------------------------------------------------------------
// Read operations
// ---------------------------------------------------------------------------

export async function getCollection(
  resourceRaw: string,
  url: URL,
): Promise<{ item: Settings } | { items: unknown[]; nextCursor: string | null }> {
  const resource = requireResource(resourceRaw);
  if (resource === 'settings') return { item: await loadSettings() };
  const { limit, cursor } = parseListParams(url);

  switch (resource) {
    case 'pods': {
      const rows = await findAllPods();
      return pageOf(rows.map(podDto), cursor, limit);
    }
    case 'employees': {
      const rows = await findAllEmployees();
      return pageOf(rows.map(employeeDto), cursor, limit);
    }
    case 'brands': {
      const rows = await findAllBrands();
      return pageOf(rows.map(brandDto), cursor, limit);
    }
    case 'process-types': {
      const rows = await findAllProcessTypes();
      return pageOf(rows.map(processTypeDto), cursor, limit);
    }
    case 'processes': {
      const brandIdRaw = url.searchParams.get('brandId');
      const brandId = brandIdRaw ? parseIdParam(brandIdRaw, 'brandId') : null;
      let rows = await findAllProcesses();
      if (brandId) rows = rows.filter((row) => row.brandId === brandId);
      return pageOf(rows.map(processDto), cursor, limit);
    }
    case 'calendars': {
      const rows = await findAllCalendarProfiles();
      const items = [];
      for (const row of rows) {
        const days = await findCalendarProfileDays(row.id);
        items.push(calendarDto(row, days));
      }
      return pageOf(items, cursor, limit);
    }
    case 'requirement-overrides': {
      const rows = await findAllRequirementOverrides();
      return pageOf(rows.map(overrideDto), cursor, limit);
    }
    case 'assignments': {
      const rows = await findAllAssignments();
      return pageOf(rows.map(assignmentDto), cursor, limit);
    }
    case 'holidays': {
      const rows = await findAllHolidays();
      return pageOf(rows.map(holidayDto), cursor, limit);
    }
  }
}

export async function getConfigItem(
  resourceRaw: string,
  idRaw: string,
): Promise<{ item: unknown }> {
  const resource = requireResource(resourceRaw);
  if (resource === 'settings') throw new AppError('NOT_FOUND', 'Not found.');
  const id = parseIdParam(idRaw);

  switch (resource) {
    case 'pods': {
      const row = await findPodById(id);
      if (!row) notFound('Pod');
      return { item: podDto(row) };
    }
    case 'employees': {
      const row = await findEmployeeById(id);
      if (!row) notFound('Employee');
      return { item: employeeDto(row) };
    }
    case 'brands': {
      const row = await findBrandById(id);
      if (!row) notFound('Brand');
      return { item: brandDto(row) };
    }
    case 'process-types': {
      const row = await findProcessTypeById(id);
      if (!row) notFound('Process type');
      return { item: processTypeDto(row) };
    }
    case 'processes': {
      const row = await findProcessById(id);
      if (!row) notFound('Process');
      return { item: processDto(row) };
    }
    case 'calendars': {
      const row = await findCalendarProfileById(id);
      if (!row) notFound('Calendar');
      const days = await findCalendarProfileDays(id);
      return { item: calendarDto(row, days) };
    }
    case 'requirement-overrides': {
      const row = await findRequirementOverrideById(id);
      if (!row) notFound('Requirement override');
      return { item: overrideDto(row) };
    }
    case 'assignments': {
      const row = await findAssignmentById(id);
      if (!row) notFound('Assignment');
      return { item: assignmentDto(row) };
    }
    case 'holidays': {
      const row = await findHolidayByDate(id);
      if (!row) notFound('Holiday');
      return { item: holidayDto(row) };
    }
  }
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export async function createConfigItem(
  resourceRaw: string,
  body: unknown,
): Promise<ConfigMutationResult> {
  const resource = requireResource(resourceRaw);
  if (resource === 'settings') throw new AppError('METHOD_NOT_ALLOWED', 'Method not allowed.');

  return withAdvisoryLock(async (client) => {
    const baseline = await loadConfigBundle(client);
    try {
      switch (resource) {
        case 'pods': {
          const input = parseInput(PodCreateSchema, body);
          if (baseline.pods.some((pod) => pod.name === input.name)) {
            conflict('A pod with this name already exists.');
          }
          if (input.leadEmployeeId) assertPodLeadExists(baseline, input.leadEmployeeId);
          const row = await createPodRepo(
            {
              name: input.name,
              leadEmployee: input.leadEmployeeId ?? null,
              isActive: input.isActive ?? true,
            },
            client,
          );
          return { item: podDto(row) };
        }
        case 'employees': {
          const input = parseInput(EmployeeCreateSchema, body);
          if (baseline.employees.some((e) => e.employeeCode === input.employeeCode)) {
            conflict('An employee with this employeeCode already exists.');
          }
          if (input.podId) assertPodExists(baseline, input.podId);
          const row = await createEmployeeRepo(
            {
              fullName: input.fullName,
              employeeCode: input.employeeCode,
              podId: input.podId ?? null,
              isActive: input.isActive ?? true,
              weeklyOffPolicy: input.weeklyOffPolicy,
              fixedWeeklyOffWeekdays: JSON.stringify(input.fixedWeeklyOffWeekdays),
              weeklyOffsPerWeek: input.weeklyOffsPerWeek ?? null,
              preferredWeeklyOffWeekdays: JSON.stringify(input.preferredWeeklyOffWeekdays),
            },
            client,
          );
          return { item: employeeDto(row), impact: [] };
        }
        case 'brands': {
          const input = parseInput(BrandCreateSchema, body);
          if (baseline.brands.some((brand) => brand.name === input.name)) {
            conflict('A brand with this name already exists.');
          }
          const row = await createBrandRepo(
            { name: input.name, isActive: input.isActive ?? true, notes: input.notes ?? null },
            client,
          );
          return { item: brandDto(row), impact: [] };
        }
        case 'process-types': {
          const input = parseInput(ProcessTypeCreateSchema, body);
          if (baseline.processTypes.some((item) => item.name === input.name)) {
            conflict('A process type with this name already exists.');
          }
          const row = await createProcessTypeRepo(
            { name: input.name, isActive: input.isActive ?? true },
            client,
          );
          return { item: processTypeDto(row) };
        }
        case 'processes': {
          const input = parseInput(ProcessCreateSchema, body);
          if (!baseline.brands.some((brand) => brand.id === input.brandId)) {
            invalid('brandId does not match a brand.');
          }
          if (!baseline.processTypes.some((item) => item.id === input.processTypeId)) {
            invalid('processTypeId does not match a process type.');
          }
          if (!baseline.calendarProfiles.some((item) => item.id === input.calendarProfileId)) {
            invalid('calendarProfileId does not match a calendar profile.');
          }
          if (
            baseline.processes.some(
              (process) => process.brandId === input.brandId && process.name === input.name,
            )
          ) {
            conflict('A process with this name already exists in this brand.');
          }
          const row = await createProcessRepo(
            {
              brand: input.brandId,
              brandId: input.brandId,
              processType: input.processTypeId,
              processTypeId: input.processTypeId,
              calendarProfile: input.calendarProfileId,
              calendarProfileId: input.calendarProfileId,
              name: input.name,
              minStaffDefault: input.minStaffDefault,
              shiftStart: input.shiftStart ?? null,
              shiftEnd: input.shiftEnd ?? null,
              isActive: input.isActive ?? true,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const brand = after.brands.find((item) => item.id === row.brandId);
          const scope: TouchScope = row.isActive && brand?.isActive ? 'all' : 'none';
          const impact = await applyChange({
            label: labelOf('Create', resource, row.id),
            payload: { resource, action: 'create', id: row.id, change: input },
            baseline,
            after,
            scope,
            client,
          });
          return { item: processDto(row), impact };
        }
        case 'calendars': {
          const input = parseInput(CalendarCreateSchema, body);
          if (baseline.calendarProfiles.some((item) => item.name === input.name)) {
            conflict('A calendar with this name already exists.');
          }
          const row = await createCalendarProfileRepo(
            { name: input.name, holidayBehaviour: input.holidayBehaviour },
            client,
          );
          await replaceCalendarProfileDays(row.id, input.days, client);
          const days = await findCalendarProfileDays(row.id, client);
          return { item: calendarDto(row, days), impact: [] };
        }
        case 'requirement-overrides': {
          const input = parseInput(RequirementOverrideCreateSchema, body);
          assertOverrideScope(baseline, input);
          const row = await createOverrideRepo(
            {
              process: input.processId,
              processId: input.processId,
              scope: input.scope,
              date: input.scope === 'DATE' ? (input.date ?? null) : null,
              weekday: input.scope === 'WEEKDAY' ? (input.weekday ?? null) : null,
              operates: input.operates ?? null,
              minStaff: input.minStaff ?? null,
              reason: input.reason ?? null,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const created = after.overrides.find((item) => item.id === row.id);
          const scope = overrideScope(undefined, created);
          const impact = await applyChange({
            label: labelOf('Create', resource, row.id),
            payload: { resource, action: 'create', id: row.id, change: input },
            baseline,
            after,
            scope,
            client,
          });
          return { item: overrideDto(row), impact };
        }
        case 'assignments': {
          const input = parseInput(AssignmentCreateSchema, body);
          assertEmployeeExists(baseline, input.employeeId);
          assertProcessExists(baseline, input.processId);
          if (
            baseline.assignments.some(
              (item) => item.employeeId === input.employeeId && item.processId === input.processId,
            )
          ) {
            conflict('This employee already has an assignment to this process.');
          }
          const row = await createAssignmentRepo(
            {
              employee: input.employeeId,
              employeeId: input.employeeId,
              process: input.processId,
              processId: input.processId,
              allocationPercent: input.allocationPercent,
              isBackupOnly: input.isBackupOnly ?? false,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const impact = await applyChange({
            label: labelOf('Create', resource, row.id),
            payload: { resource, action: 'create', id: row.id, change: input },
            baseline,
            after,
            scope: 'all',
            client,
          });
          return { item: assignmentDto(row), impact };
        }
        case 'holidays': {
          const input = parseInput(HolidayCreateSchema, body);
          if (baseline.holidays.some((item) => item.date === input.date)) {
            conflict('A holiday on this date already exists.');
          }
          const row = await createHolidayRepo(input, client);
          const after = await loadConfigBundle(client);
          const impact = await applyChange({
            label: labelOf('Create', resource, row.date),
            payload: { resource, action: 'create', id: row.date, change: input },
            baseline,
            after,
            scope: { dates: [input.date] },
            client,
          });
          return { item: holidayDto(row), impact };
        }
      }
    } catch (error) {
      mapDbError(error, 'Duplicate value.');
    }
  });
}

export async function updateConfigItem(
  resourceRaw: string,
  idRaw: string,
  body: unknown,
): Promise<ConfigMutationResult> {
  const resource = requireResource(resourceRaw);
  if (resource === 'settings') throw new AppError('METHOD_NOT_ALLOWED', 'Method not allowed.');
  const id = parseIdParam(idRaw);

  return withAdvisoryLock(async (client) => {
    const baseline = await loadConfigBundle(client);
    try {
      switch (resource) {
        case 'pods': {
          const existing = await findPodById(id, client);
          if (!existing) notFound('Pod');
          const patch = parseInput(PodUpdateSchema, body);
          const merged = parseInput(PodCreateSchema, {
            name: existing.name,
            leadEmployeeId: existing.leadEmployee ?? null,
            isActive: existing.isActive,
            ...patch,
          });
          if (baseline.pods.some((pod) => pod.id !== id && pod.name === merged.name)) {
            conflict('A pod with this name already exists.');
          }
          if (merged.leadEmployeeId) assertPodLeadExists(baseline, merged.leadEmployeeId);
          const row = await updatePodRepo(
            id,
            {
              name: merged.name,
              leadEmployee: merged.leadEmployeeId ?? null,
              isActive: merged.isActive ?? existing.isActive,
            },
            client,
          );
          return { item: podDto(row) };
        }
        case 'employees': {
          const existingRow = await findEmployeeById(id, client);
          if (!existingRow) notFound('Employee');
          const before = baseline.employees.find((employee) => employee.id === id);
          if (!before) notFound('Employee');
          const patch = parseInput(EmployeeUpdateSchema, body);
          const merged = parseInput(EmployeeCreateSchema, {
            fullName: existingRow.fullName,
            employeeCode: existingRow.employeeCode,
            podId: existingRow.podId ?? null,
            isActive: existingRow.isActive,
            weeklyOffPolicy: before.weeklyOffPolicy,
            fixedWeeklyOffWeekdays: before.fixedWeeklyOffWeekdays,
            weeklyOffsPerWeek: before.weeklyOffsPerWeek,
            preferredWeeklyOffWeekdays: before.preferredWeeklyOffWeekdays,
            ...patch,
          });
          if (
            baseline.employees.some(
              (employee) => employee.id !== id && employee.employeeCode === merged.employeeCode,
            )
          ) {
            conflict('An employee with this employeeCode already exists.');
          }
          if (merged.podId) assertPodExists(baseline, merged.podId);

          const deactivating = before.isActive && merged.isActive === false;
          if (deactivating) {
            const ledPod = baseline.pods.find((pod) => pod.isActive && pod.leadEmployeeId === id);
            if (ledPod) {
              conflict(
                `This employee is the lead of active pod ${ledPod.name}. Set another lead first.`,
              );
            }
          }

          const row = await updateEmployeeRepo(
            id,
            {
              fullName: merged.fullName,
              employeeCode: merged.employeeCode,
              podId: merged.podId ?? null,
              isActive: merged.isActive ?? existingRow.isActive,
              weeklyOffPolicy: merged.weeklyOffPolicy,
              fixedWeeklyOffWeekdays: JSON.stringify(merged.fixedWeeklyOffWeekdays),
              weeklyOffsPerWeek: merged.weeklyOffsPerWeek ?? null,
              preferredWeeklyOffWeekdays: JSON.stringify(merged.preferredWeeklyOffWeekdays),
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const afterEmployee = after.employees.find((employee) => employee.id === id);
          let scope: TouchScope = 'none';
          if (deactivating) scope = 'all';
          else if (
            afterEmployee &&
            employeeScheduling(before) !== employeeScheduling(afterEmployee)
          ) {
            scope = 'all';
          }
          const impact = await applyChange({
            label: labelOf('Update', resource, id),
            payload: {
              resource,
              action: 'update',
              id,
              change: patch,
              deactivated: deactivating || undefined,
            },
            baseline,
            after,
            scope,
            deactivatedEmployeeId: deactivating ? id : undefined,
            client,
          });
          return { item: employeeDto(row), impact };
        }
        case 'brands': {
          const existing = await findBrandById(id, client);
          if (!existing) notFound('Brand');
          const patch = parseInput(BrandUpdateSchema, body);
          const merged = parseInput(BrandCreateSchema, {
            name: existing.name,
            isActive: existing.isActive,
            notes: existing.notes ?? null,
            ...patch,
          });
          if (baseline.brands.some((brand) => brand.id !== id && brand.name === merged.name)) {
            conflict('A brand with this name already exists.');
          }
          const row = await updateBrandRepo(
            id,
            {
              name: merged.name,
              isActive: merged.isActive ?? existing.isActive,
              notes: merged.notes ?? null,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const before = baseline.brands.find((brand) => brand.id === id);
          const afterBrand = after.brands.find((brand) => brand.id === id);
          const scope: TouchScope =
            before && afterBrand && before.isActive !== afterBrand.isActive ? 'all' : 'none';
          const impact = await applyChange({
            label: labelOf('Update', resource, id),
            payload: { resource, action: 'update', id, change: patch },
            baseline,
            after,
            scope,
            client,
          });
          return { item: brandDto(row), impact };
        }
        case 'process-types': {
          const existing = await findProcessTypeById(id, client);
          if (!existing) notFound('Process type');
          const patch = parseInput(ProcessTypeUpdateSchema, body);
          const merged = parseInput(ProcessTypeCreateSchema, {
            name: existing.name,
            isActive: existing.isActive,
            ...patch,
          });
          if (baseline.processTypes.some((item) => item.id !== id && item.name === merged.name)) {
            conflict('A process type with this name already exists.');
          }
          const row = await updateProcessTypeRepo(
            id,
            { name: merged.name, isActive: merged.isActive ?? existing.isActive },
            client,
          );
          return { item: processTypeDto(row) };
        }
        case 'processes': {
          const existingRow = await findProcessById(id, client);
          if (!existingRow) notFound('Process');
          const before = baseline.processes.find((process) => process.id === id);
          if (!before) notFound('Process');
          const patch = parseInput(ProcessUpdateSchema, body);
          const merged = parseInput(ProcessCreateSchema, {
            brandId: existingRow.brandId,
            processTypeId: existingRow.processTypeId,
            name: existingRow.name,
            calendarProfileId: existingRow.calendarProfileId,
            minStaffDefault: existingRow.minStaffDefault,
            shiftStart: existingRow.shiftStart ?? null,
            shiftEnd: existingRow.shiftEnd ?? null,
            isActive: existingRow.isActive,
            ...patch,
          });
          if (!baseline.brands.some((brand) => brand.id === merged.brandId)) {
            invalid('brandId does not match a brand.');
          }
          if (!baseline.processTypes.some((item) => item.id === merged.processTypeId)) {
            invalid('processTypeId does not match a process type.');
          }
          if (!baseline.calendarProfiles.some((item) => item.id === merged.calendarProfileId)) {
            invalid('calendarProfileId does not match a calendar profile.');
          }
          if (
            baseline.processes.some(
              (process) =>
                process.id !== id &&
                process.brandId === merged.brandId &&
                process.name === merged.name,
            )
          ) {
            conflict('A process with this name already exists in this brand.');
          }
          const row = await updateProcessRepo(
            id,
            {
              brand: merged.brandId,
              brandId: merged.brandId,
              processType: merged.processTypeId,
              processTypeId: merged.processTypeId,
              calendarProfile: merged.calendarProfileId,
              calendarProfileId: merged.calendarProfileId,
              name: merged.name,
              minStaffDefault: merged.minStaffDefault,
              shiftStart: merged.shiftStart ?? null,
              shiftEnd: merged.shiftEnd ?? null,
              isActive: merged.isActive ?? existingRow.isActive,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const afterProcess = after.processes.find((process) => process.id === id);
          const scope: TouchScope =
            afterProcess && processScheduling(before) !== processScheduling(afterProcess)
              ? 'all'
              : 'none';
          const impact = await applyChange({
            label: labelOf('Update', resource, id),
            payload: { resource, action: 'update', id, change: patch },
            baseline,
            after,
            scope,
            client,
          });
          return { item: processDto(row), impact };
        }
        case 'calendars': {
          const existing = await findCalendarProfileById(id, client);
          if (!existing) notFound('Calendar');
          const before = baseline.calendarProfiles.find((item) => item.id === id);
          if (!before) notFound('Calendar');
          const patch = parseInput(CalendarUpdateSchema, body);
          const merged = parseInput(CalendarCreateSchema, {
            name: existing.name,
            holidayBehaviour: existing.holidayBehaviour,
            days: before.days,
            ...patch,
          });
          if (
            baseline.calendarProfiles.some((item) => item.id !== id && item.name === merged.name)
          ) {
            conflict('A calendar with this name already exists.');
          }
          const row = await updateCalendarProfileRepo(
            id,
            {
              name: merged.name,
              holidayBehaviour: merged.holidayBehaviour,
            },
            client,
          );
          if (patch.days) {
            await replaceCalendarProfileDays(id, merged.days, client);
          }
          const after = await loadConfigBundle(client);
          const afterProfile = after.calendarProfiles.find((item) => item.id === id);
          const scope: TouchScope =
            afterProfile && calendarScheduling(before) !== calendarScheduling(afterProfile)
              ? 'all'
              : 'none';
          const impact = await applyChange({
            label: labelOf('Update', resource, id),
            payload: { resource, action: 'update', id, change: patch },
            baseline,
            after,
            scope,
            client,
          });
          const days = afterProfile?.days ?? (await findCalendarProfileDays(id, client));
          return { item: calendarDto(row, days), impact };
        }
        case 'requirement-overrides': {
          const existingRow = await findRequirementOverrideById(id, client);
          if (!existingRow) notFound('Requirement override');
          const before = baseline.overrides.find((item) => item.id === id);
          if (!before) notFound('Requirement override');
          const patch = parseInput(RequirementOverrideUpdateSchema, body);
          const merged = parseInput(RequirementOverrideCreateSchema, {
            processId: before.processId,
            scope: before.scope,
            date: before.date,
            weekday: before.weekday,
            operates: before.operates,
            minStaff: before.minStaff,
            reason: before.reason ?? null,
            ...patch,
          });
          assertOverrideScope(baseline, merged, id);
          const row = await updateOverrideRepo(
            id,
            {
              process: merged.processId,
              processId: merged.processId,
              scope: merged.scope,
              date: merged.scope === 'DATE' ? (merged.date ?? null) : null,
              weekday: merged.scope === 'WEEKDAY' ? (merged.weekday ?? null) : null,
              operates: merged.operates ?? null,
              minStaff: merged.minStaff ?? null,
              reason: merged.reason ?? null,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const afterOverride = after.overrides.find((item) => item.id === id);
          const scope = overrideScope(before, afterOverride);
          const impact = await applyChange({
            label: labelOf('Update', resource, id),
            payload: { resource, action: 'update', id, change: patch },
            baseline,
            after,
            scope,
            client,
          });
          return { item: overrideDto(row), impact };
        }
        case 'assignments': {
          const existingRow = await findAssignmentById(id, client);
          if (!existingRow) notFound('Assignment');
          const before = baseline.assignments.find((item) => item.id === id);
          if (!before) notFound('Assignment');
          const patch = parseInput(AssignmentUpdateSchema, body);
          const merged = parseInput(AssignmentCreateSchema, {
            employeeId: existingRow.employeeId,
            processId: existingRow.processId,
            allocationPercent: existingRow.allocationPercent,
            isBackupOnly: existingRow.isBackupOnly,
            ...patch,
          });
          assertEmployeeExists(baseline, merged.employeeId);
          assertProcessExists(baseline, merged.processId);
          if (
            baseline.assignments.some(
              (item) =>
                item.id !== id &&
                item.employeeId === merged.employeeId &&
                item.processId === merged.processId,
            )
          ) {
            conflict('This employee already has an assignment to this process.');
          }
          const row = await updateAssignmentRepo(
            id,
            {
              employee: merged.employeeId,
              employeeId: merged.employeeId,
              process: merged.processId,
              processId: merged.processId,
              allocationPercent: merged.allocationPercent,
              isBackupOnly: merged.isBackupOnly ?? existingRow.isBackupOnly,
            },
            client,
          );
          const after = await loadConfigBundle(client);
          const afterAssignment = after.assignments.find((item) => item.id === id);
          const scope: TouchScope =
            afterAssignment &&
            assignmentScheduling(before) !== assignmentScheduling(afterAssignment)
              ? 'all'
              : 'none';
          const impact = await applyChange({
            label: labelOf('Update', resource, id),
            payload: { resource, action: 'update', id, change: patch },
            baseline,
            after,
            scope,
            client,
          });
          return { item: assignmentDto(row), impact };
        }
        case 'holidays': {
          const existing = await findHolidayByDate(id, client);
          if (!existing) notFound('Holiday');
          const patch = parseInput(HolidayUpdateSchema, body);
          const row = await updateHolidayRepo(id, { name: patch.name }, client);
          return { item: holidayDto(row), impact: [] };
        }
      }
    } catch (error) {
      mapDbError(error, 'Duplicate value.');
    }
  });
}

export async function putSettings(body: unknown): Promise<ConfigMutationResult<Settings>> {
  const input = parseInput(SettingsPutSchema, body);
  return withAdvisoryLock(async (client) => {
    const baseline = await loadConfigBundle(client);
    try {
      for (const [key, value] of Object.entries(input)) {
        await updateSetting(key, { value: JSON.stringify(value) }, client);
      }
    } catch (error) {
      mapDbError(error, 'Duplicate setting key.');
    }
    const after = await loadConfigBundle(client);
    const changedKeys = Object.keys(input) as Array<keyof Settings>;
    const schedulingChanged = changedKeys.some(
      (key) =>
        !(NON_SCHEDULING_SETTINGS as readonly string[]).includes(key) &&
        baseline.settings[key] !== after.settings[key],
    );
    const impact = await applyChange({
      label: 'Update settings',
      payload: { resource: 'settings', action: 'update', keys: changedKeys },
      baseline,
      after,
      scope: schedulingChanged ? 'all' : 'none',
      client,
    });
    return { item: after.settings, impact };
  });
}

export async function deleteConfigItem(resourceRaw: string, idRaw: string): Promise<void> {
  const resource = requireResource(resourceRaw);
  if (resource === 'settings') throw new AppError('METHOD_NOT_ALLOWED', 'Method not allowed.');
  const id = parseIdParam(idRaw);

  await withAdvisoryLock(async (client) => {
    const baseline = await loadConfigBundle(client);
    try {
      switch (resource) {
        case 'pods': {
          const existing = await findPodById(id, client);
          if (!existing) notFound('Pod');
          await deletePodRepo(id, client);
          return;
        }
        case 'employees': {
          const existing = await findEmployeeById(id, client);
          if (!existing) notFound('Employee');
          await deleteEmployeeRepo(id, client);
          return;
        }
        case 'brands': {
          const existing = await findBrandById(id, client);
          if (!existing) notFound('Brand');
          await deleteBrandRepo(id, client);
          return;
        }
        case 'process-types': {
          const existing = await findProcessTypeById(id, client);
          if (!existing) notFound('Process type');
          await deleteProcessTypeRepo(id, client);
          return;
        }
        case 'processes': {
          const existing = await findProcessById(id, client);
          if (!existing) notFound('Process');
          const before = baseline.processes.find((process) => process.id === id);
          await deleteProcessRepo(id, client);
          const brandActive = Boolean(
            before && baseline.brands.find((brand) => brand.id === before.brandId)?.isActive,
          );
          if (before?.isActive && brandActive) {
            const after = await loadConfigBundle(client);
            await applyChange({
              label: labelOf('Delete', resource, id),
              payload: { resource, action: 'delete', id },
              baseline,
              after,
              scope: 'all',
              client,
            });
          }
          return;
        }
        case 'calendars': {
          const existing = await findCalendarProfileById(id, client);
          if (!existing) notFound('Calendar');
          await deleteCalendarProfileDays(id, client);
          await deleteCalendarProfileRepo(id, client);
          return;
        }
        case 'requirement-overrides': {
          const existing = await findRequirementOverrideById(id, client);
          if (!existing) notFound('Requirement override');
          const before = baseline.overrides.find((item) => item.id === id);
          await deleteOverrideRepo(id, client);
          const after = await loadConfigBundle(client);
          const scope = overrideScope(before, undefined);
          await applyChange({
            label: labelOf('Delete', resource, id),
            payload: { resource, action: 'delete', id },
            baseline,
            after,
            scope,
            client,
          });
          return;
        }
        case 'assignments': {
          const existing = await findAssignmentById(id, client);
          if (!existing) notFound('Assignment');
          await deleteAssignmentRepo(id, client);
          const after = await loadConfigBundle(client);
          await applyChange({
            label: labelOf('Delete', resource, id),
            payload: { resource, action: 'delete', id },
            baseline,
            after,
            scope: 'all',
            client,
          });
          return;
        }
        case 'holidays': {
          const existing = await findHolidayByDate(id, client);
          if (!existing) notFound('Holiday');
          await deleteHolidayRepo(id, client);
          const after = await loadConfigBundle(client);
          await applyChange({
            label: labelOf('Delete', resource, id),
            payload: { resource, action: 'delete', id },
            baseline,
            after,
            scope: { dates: [id] },
            client,
          });
          return;
        }
      }
    } catch (error) {
      mapDbError(error, 'Duplicate value.');
    }
  });
}
