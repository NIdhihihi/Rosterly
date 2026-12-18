import { datesInMonth, weekdayIso } from './dates';
import { buildRequirementIndex, getRequirement, type RequirementIndex } from './requirements';
import type {
  CompOff,
  CoverAssignment,
  DateStr,
  DayStatus,
  EffectiveRequirement,
  Employee,
  EngineConfig,
  EngineInputs,
  Leave,
  LockedEntry,
  Origin,
  RosterEntry,
  Unavailability,
} from './types';

export function activeEmployees(config: EngineConfig): Employee[] {
  return config.employees
    .filter((employee) => employee.isActive)
    .sort(
      (a, b) =>
        (a.employeeCode < b.employeeCode ? -1 : a.employeeCode > b.employeeCode ? 1 : 0) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
}

/** Active regular (non-backup-only) process IDs served by an employee. */
export function ownRegularProcessIds(config: EngineConfig, employeeId: string): string[] {
  const activeBrandIds = new Set(
    config.brands.filter((brand) => brand.isActive).map((brand) => brand.id),
  );
  const activeProcesses = new Map(
    config.processes
      .filter((process) => process.isActive && activeBrandIds.has(process.brandId))
      .map((process) => [process.id, process]),
  );
  return config.assignments
    .filter(
      (assignment) =>
        assignment.employeeId === employeeId &&
        !assignment.isBackupOnly &&
        activeProcesses.has(assignment.processId),
    )
    .map((assignment) => assignment.processId);
}

export function isBackupOnlyEmployee(config: EngineConfig, employeeId: string): boolean {
  const activeBrandIds = new Set(
    config.brands.filter((brand) => brand.isActive).map((brand) => brand.id),
  );
  const activeProcessIds = new Set(
    config.processes
      .filter((process) => process.isActive && activeBrandIds.has(process.brandId))
      .map((process) => process.id),
  );
  const own = config.assignments.filter(
    (assignment) =>
      assignment.employeeId === employeeId && activeProcessIds.has(assignment.processId),
  );
  return own.every((assignment) => assignment.isBackupOnly);
}

function approvedLeaveDates(
  leaves: Leave[],
): Map<string, Array<{ id: string; startDate: string; endDate: string }>> {
  const map = new Map<string, Array<{ id: string; startDate: string; endDate: string }>>();
  for (const leave of leaves) {
    if (leave.status !== 'APPROVED') continue;
    const list = map.get(leave.employeeId);
    if (list) list.push(leave);
    else map.set(leave.employeeId, [leave]);
  }
  return map;
}

function approvedCompOffDates(compOffs: CompOff[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const compOff of compOffs) {
    if (compOff.status !== 'APPROVED') continue;
    const set = map.get(compOff.employeeId);
    if (set) set.add(compOff.date);
    else map.set(compOff.employeeId, new Set([compOff.date]));
  }
  return map;
}

function unavailabilityDates(records: Unavailability[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const record of records) {
    const set = map.get(record.employeeId);
    if (set) set.add(record.date);
    else map.set(record.employeeId, new Set([record.date]));
  }
  return map;
}

export interface DayResolutionContext {
  config: EngineConfig;
  inputs: EngineInputs;
  requirements: RequirementIndex;
  dates: DateStr[];
  holidayDates: Set<string>;
  leaveByEmployee: Map<string, Array<{ startDate: string; endDate: string }>>;
  compOffByEmployee: Map<string, Set<string>>;
  unavailabilityByEmployee: Map<string, Set<string>>;
}

export function buildDayContext(
  config: EngineConfig,
  inputs: EngineInputs,
  dates: DateStr[],
): DayResolutionContext {
  const sortedDates = [...new Set(dates)].sort();
  const approvalLeaves = approvedLeaveDates(inputs.leaves);
  const leaveByEmployee = new Map<string, Array<{ startDate: string; endDate: string }>>();
  for (const [employeeId, leaves] of approvalLeaves) {
    leaveByEmployee.set(
      employeeId,
      leaves.map((leave) => ({ startDate: leave.startDate, endDate: leave.endDate })),
    );
  }
  return {
    config,
    inputs,
    requirements: buildRequirementIndex(config, sortedDates),
    dates: sortedDates,
    holidayDates: new Set(config.holidays.map((holiday) => holiday.date)),
    leaveByEmployee,
    compOffByEmployee: approvedCompOffDates(inputs.compOffs),
    unavailabilityByEmployee: unavailabilityDates(inputs.unavailability),
  };
}

function anyOwnProcessOperates(
  ownProcessIds: string[],
  date: DateStr,
  requirements: RequirementIndex,
): boolean {
  return ownProcessIds.some(
    (processId) => getRequirement(requirements, processId, date)?.operates === true,
  );
}

/** Rows 1-3 and 5-6 of DOMAIN_RULES section 4. */
export function resolveLockedFromContext(ctx: DayResolutionContext): {
  lockedByKey: Map<string, LockedEntry>;
  lockedEntries: LockedEntry[];
} {
  const lockedByKey = new Map<string, LockedEntry>();
  const lockedEntries: LockedEntry[] = [];

  for (const employee of activeEmployees(ctx.config)) {
    const own = ownRegularProcessIds(ctx.config, employee.id);
    const leaveRanges = ctx.leaveByEmployee.get(employee.id) ?? [];
    const compOffs = ctx.compOffByEmployee.get(employee.id) ?? new Set<string>();
    const unavailable = ctx.unavailabilityByEmployee.get(employee.id) ?? new Set<string>();

    for (const date of ctx.dates) {
      let status: DayStatus | null = null;
      if (leaveRanges.some((range) => date >= range.startDate && date <= range.endDate))
        status = 'LEAVE';
      else if (compOffs.has(date)) status = 'COMP_OFF';
      else if (unavailable.has(date)) status = 'UNAVAILABLE';
      else if (!anyOwnProcessOperates(own, date, ctx.requirements)) {
        status = ctx.holidayDates.has(date) ? 'PUBLIC_HOLIDAY' : 'NON_OPERATING';
      }
      if (!status) continue;
      const entry: LockedEntry = { employeeId: employee.id, date, status, origin: 'INPUT_LOCKED' };
      lockedEntries.push(entry);
      lockedByKey.set(`${employee.id}|${date}`, entry);
    }
  }

  lockedEntries.sort(
    (a, b) =>
      (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
      (a.employeeId < b.employeeId ? -1 : a.employeeId > b.employeeId ? 1 : 0),
  );
  return { lockedByKey, lockedEntries };
}

/** Public resolver for rows 1-3 and 5-6. */
export function resolveLockedEntries(
  config: EngineConfig,
  inputs: EngineInputs,
  dates: DateStr[],
): LockedEntry[] {
  const ctx = buildDayContext(config, inputs, dates);
  return resolveLockedFromContext(ctx).lockedEntries;
}

/** Fixed weekly offs (row 7): only on dates not locked by rows 1-6. */
export function resolveFixedOffs(
  config: EngineConfig,
  inputs: EngineInputs,
  dates: DateStr[],
): RosterEntry[] {
  const ctx = buildDayContext(config, inputs, dates);
  const { lockedByKey } = resolveLockedFromContext(ctx);
  const entries: RosterEntry[] = [];
  for (const employee of activeEmployees(config)) {
    if (employee.weeklyOffPolicy !== 'FIXED_DAYS') continue;
    if (employee.fixedWeeklyOffWeekdays.length === 0) continue;
    if (ownRegularProcessIds(config, employee.id).length === 0) continue;
    for (const date of ctx.dates) {
      if (lockedByKey.has(`${employee.id}|${date}`)) continue;
      if (!employee.fixedWeeklyOffWeekdays.includes(weekdayIso(date))) continue;
      entries.push({ employeeId: employee.id, date, status: 'WEEKLY_OFF', origin: 'GENERATED' });
    }
  }
  return entries;
}

export interface ResolvedDay {
  status: DayStatus;
  origin: Origin;
}

/** Resolve one day status including row 4 (cover-only employee), row 7 and row 10. */
export function resolveDayStatus(
  config: EngineConfig,
  inputs: EngineInputs,
  employeeId: string,
  date: DateStr,
  covers: CoverAssignment[] = [],
): ResolvedDay {
  const ctx = buildDayContext(config, inputs, [date]);
  const { lockedByKey } = resolveLockedFromContext(ctx);
  const locked = lockedByKey.get(`${employeeId}|${date}`);
  if (locked && locked.status !== 'PUBLIC_HOLIDAY' && locked.status !== 'NON_OPERATING') {
    return { status: locked.status, origin: locked.origin };
  }

  const employee = config.employees.find((item) => item.id === employeeId);
  const own = ownRegularProcessIds(config, employeeId);
  const employeeCovers = covers.filter(
    (cover) => cover.employeeId === employeeId && cover.date === date,
  );
  if (employeeCovers.length > 0 && own.length === 0) {
    const origin = employeeCovers.some((cover) => cover.origin === 'MANUAL')
      ? 'MANUAL'
      : 'GENERATED';
    return { status: 'WORKING', origin };
  }
  if (locked) return { status: locked.status, origin: locked.origin };
  if (
    employee &&
    employee.weeklyOffPolicy === 'FIXED_DAYS' &&
    own.length > 0 &&
    employee.fixedWeeklyOffWeekdays.includes(weekdayIso(date))
  ) {
    return { status: 'WEEKLY_OFF', origin: 'GENERATED' };
  }
  return { status: 'WORKING', origin: 'GENERATED' };
}

export function monthLockedEntries(
  config: EngineConfig,
  inputs: EngineInputs,
  month: string,
): LockedEntry[] {
  return resolveLockedEntries(config, inputs, datesInMonth(month));
}

export function effectiveRequirementFor(
  requirements: RequirementIndex,
  processId: string,
  date: DateStr,
): EffectiveRequirement | undefined {
  return getRequirement(requirements, processId, date);
}
