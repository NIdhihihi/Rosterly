import { addDays, datesInMonth, weekdayIso, weekSegments } from './dates';
import { makeConflict } from './conflictFactory';
import { buildCoverage, deriveResourceModel } from './coverage';
import { activeEmployees } from './dayStatus';
import { maxOverlapTotal } from './hc05';
import { sortConflicts } from './order';
import { activeProcessesOf, buildRequirementIndex, getRequirement } from './requirements';
import type {
  Cause,
  CauseType,
  Conflict,
  CoverAssignment,
  DateStr,
  DayStatus,
  EffectiveRequirement,
  Employee,
  EngineConfig,
  RosterEntry,
  RosterState,
  ValidationScope,
} from './types';

const NON_WORKING_CAUSE: Partial<Record<DayStatus, CauseType>> = {
  WEEKLY_OFF: 'WEEKLY_OFF',
  LEAVE: 'LEAVE',
  COMP_OFF: 'COMP_OFF',
  UNAVAILABLE: 'UNAVAILABLE',
  NON_OPERATING: 'NON_OPERATING',
};

function statusCause(status: DayStatus | undefined): CauseType | null {
  if (!status) return null;
  return NON_WORKING_CAUSE[status] ?? null;
}

function entryKey(employeeId: string, date: string): string {
  return `${employeeId}|${date}`;
}

function scopeMatches(conflict: Conflict, scope: ValidationScope): boolean {
  const dateSet = scope.dates ? new Set(scope.dates) : null;
  const employeeSet = scope.employeeIds ? new Set(scope.employeeIds) : null;
  const processSet = scope.processIds ? new Set(scope.processIds) : null;

  if (dateSet) {
    let dateMatch = false;
    if (conflict.code === 'WEEKLY_OFF_QUOTA_VIOLATION' && conflict.scope.date) {
      for (let i = 0; i < 7; i += 1) {
        if (dateSet.has(addDays(conflict.scope.date, i))) {
          dateMatch = true;
          break;
        }
      }
    } else if (conflict.scope.date && dateSet.has(conflict.scope.date)) {
      dateMatch = true;
    }
    if (!dateMatch) return false;
  }

  if (employeeSet) {
    const employeeMatch =
      (conflict.scope.employeeId !== undefined && employeeSet.has(conflict.scope.employeeId)) ||
      conflict.causes.some(
        (cause) => cause.employeeId !== undefined && employeeSet.has(cause.employeeId),
      );
    if (!employeeMatch) return false;
  }

  if (processSet) {
    if (conflict.scope.processId !== undefined && !processSet.has(conflict.scope.processId))
      return false;
  }
  return true;
}

export function validate(
  roster: RosterState,
  config: EngineConfig,
  scope?: ValidationScope,
): Conflict[] {
  const dates = datesInMonth(roster.month);
  const requirements = buildRequirementIndex(config, dates);
  const coverage = buildCoverage(roster, config);
  const employees = activeEmployees(config);
  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  const activeProcesses = activeProcessesOf(config);
  const processById = new Map(activeProcesses.map((process) => [process.id, process]));
  const activeEmployeeIds = new Set(employees.map((employee) => employee.id));
  const entries = new Map<string, RosterEntry>();
  for (const entry of roster.entries) entries.set(entryKey(entry.employeeId, entry.date), entry);

  const regularByProcess = new Map<string, string[]>();
  for (const process of activeProcesses) regularByProcess.set(process.id, []);
  for (const assignment of config.assignments) {
    if (assignment.isBackupOnly) continue;
    if (!activeEmployeeIds.has(assignment.employeeId) || !processById.has(assignment.processId))
      continue;
    regularByProcess.get(assignment.processId)?.push(assignment.employeeId);
  }
  for (const [processId, list] of regularByProcess) {
    regularByProcess.set(processId, [...new Set(list)].sort());
  }
  const ownRegularByEmployee = new Map<string, string[]>();
  const regularAllocationByKey = new Map<string, number>();
  for (const assignment of config.assignments) {
    if (assignment.isBackupOnly) continue;
    if (!activeEmployeeIds.has(assignment.employeeId) || !processById.has(assignment.processId))
      continue;
    const list = ownRegularByEmployee.get(assignment.employeeId);
    if (list) list.push(assignment.processId);
    else ownRegularByEmployee.set(assignment.employeeId, [assignment.processId]);
    regularAllocationByKey.set(
      `${assignment.employeeId}|${assignment.processId}`,
      assignment.allocationPercent,
    );
  }
  const coversByEmployeeDate = new Map<string, CoverAssignment[]>();
  for (const cover of roster.covers) {
    if (!activeEmployeeIds.has(cover.employeeId) || !processById.has(cover.processId)) continue;
    const coverKey = `${cover.employeeId}|${cover.date}`;
    const list = coversByEmployeeDate.get(coverKey);
    if (list) list.push(cover);
    else coversByEmployeeDate.set(coverKey, [cover]);
  }

  const conflicts: Conflict[] = [];
  const seen = new Set<string>();
  function add(input: Parameters<typeof makeConflict>[0]): Conflict {
    const conflict = makeConflict(input);
    if (seen.has(conflict.id)) return conflict;
    seen.add(conflict.id);
    conflicts.push(conflict);
    return conflict;
  }

  // UNSTAFFED_PROCESS
  for (const process of activeProcesses) {
    if ((regularByProcess.get(process.id) ?? []).length === 0) {
      add({
        code: 'UNSTAFFED_PROCESS',
        severity: 'ERROR',
        scope: { processId: process.id },
        requirementRef: 'HC-06',
        explanationParams: { processName: process.name },
      });
    }
  }

  // SINGLE_POINT_OF_FAILURE
  const resourceModels = deriveResourceModel(config);
  const brandHasRequiredOperatingDay = new Map<string, boolean>();
  for (const brand of config.brands.filter((item) => item.isActive))
    brandHasRequiredOperatingDay.set(brand.id, false);
  for (const process of activeProcesses) {
    for (const date of dates) {
      const requirement = getRequirement(requirements, process.id, date);
      if (requirement?.operates && requirement.requiredStaff > 0) {
        brandHasRequiredOperatingDay.set(process.brandId, true);
        break;
      }
    }
  }
  for (const model of resourceModels) {
    if (model.model !== 'SINGLE_RESOURCE') continue;
    if (!brandHasRequiredOperatingDay.get(model.brandId)) continue;
    const brand = config.brands.find((item) => item.id === model.brandId);
    if (!brand) continue;
    add({
      code: 'SINGLE_POINT_OF_FAILURE',
      severity: 'INFO',
      scope: { brandId: brand.id },
      requirementRef: 'D5',
      explanationParams: { brandName: brand.name },
    });
  }

  const shortfalls: Conflict[] = [];

  // Process-date shortfalls and infeasible requirements
  for (const process of activeProcesses) {
    const assigned = regularByProcess.get(process.id) ?? [];
    for (const date of dates) {
      const requirement = getRequirement(requirements, process.id, date) as
        EffectiveRequirement | undefined;
      if (!requirement || !requirement.operates || requirement.requiredStaff <= 0) continue;
      const required = requirement.requiredStaff;
      const assignedCount = assigned.length;
      const deficit = Math.max(0, required - assignedCount);
      const cell = coverage.cellByKey.get(`${process.id}|${date}`);
      const available = cell?.available ?? 0;

      const absenceCauses: Cause[] = [];
      let absencesContribute = false;
      for (const employeeId of assigned) {
        const entry = entries.get(entryKey(employeeId, date));
        if (entry && entry.status !== 'WORKING') {
          absencesContribute = true;
          const type = statusCause(entry.status);
          if (type) absenceCauses.push({ type, employeeId });
        }
      }

      if (deficit > 0) {
        add({
          code: 'INFEASIBLE_REQUIREMENT',
          severity: 'ERROR',
          scope: { date, processId: process.id },
          requirementRef: 'D6',
          explanationParams: { processName: process.name, date, required, assigned: assignedCount },
        });
      }

      if (available < required && (absencesContribute || deficit === 0)) {
        const causes: Cause[] = [...absenceCauses];
        if (deficit > 0) causes.push({ type: 'NOT_ASSIGNED' });
        const conflict = add({
          code: available === 0 ? 'NO_COVERAGE' : 'BELOW_MINIMUM',
          severity: 'ERROR',
          scope: { date, processId: process.id },
          requirementRef: 'HC-01',
          causes,
          explanationParams: {
            processName: process.name,
            date,
            required,
            available,
            assigned: assignedCount,
          },
        });
        shortfalls.push(conflict);
      }
    }
  }

  // OVERLAPPING_ASSIGNMENT (HC-05)
  for (const employee of employees) {
    const ownProcessIds = ownRegularByEmployee.get(employee.id) ?? [];
    for (const date of dates) {
      const entry = entries.get(entryKey(employee.id, date));
      if (!entry || entry.status !== 'WORKING') continue;
      const obligations: Array<{
        processId: string;
        start: string | null;
        end: string | null;
        allocationPercent: number;
      }> = [];
      for (const processId of ownProcessIds) {
        const processItem = processById.get(processId);
        if (!processItem) continue;
        if (getRequirement(requirements, processId, date)?.operates !== true) continue;
        obligations.push({
          processId,
          start: processItem.shiftStart,
          end: processItem.shiftEnd,
          allocationPercent: regularAllocationByKey.get(`${employee.id}|${processId}`) ?? 100,
        });
      }
      for (const cover of coversByEmployeeDate.get(`${employee.id}|${date}`) ?? []) {
        const processItem = processById.get(cover.processId);
        if (!processItem) continue;
        if (getRequirement(requirements, cover.processId, date)?.operates !== true) continue;
        obligations.push({
          processId: cover.processId,
          start: processItem.shiftStart,
          end: processItem.shiftEnd,
          allocationPercent: cover.allocationPercent,
        });
      }
      if (obligations.length === 0) continue;
      if (maxOverlapTotal(obligations) > 100) {
        add({
          code: 'OVERLAPPING_ASSIGNMENT',
          severity: 'ERROR',
          scope: { date, employeeId: employee.id, podId: employee.podId ?? undefined },
          requirementRef: 'HC-05',
          explanationParams: { employeeName: employee.fullName, date },
        });
      }
    }
  }

  // WEEKLY_OFF_QUOTA_VIOLATION (HC-03)
  const segments = weekSegments(dates, config.settings.weekStartsOn);
  for (const employee of employees) {
    if (employee.weeklyOffPolicy !== 'FLEXIBLE') continue;
    const quota = employee.weeklyOffsPerWeek ?? config.settings.defaultWeeklyOffsPerWeek;
    if (quota <= 0) continue;
    for (const segment of segments) {
      const required =
        segment.dates.length === 7 ? quota : Math.floor((quota * segment.dates.length) / 7);
      if (required <= 0) continue;
      let actual = 0;
      for (const date of segment.dates) {
        const status = entries.get(entryKey(employee.id, date))?.status;
        if (!status) continue;
        if (
          status === 'WEEKLY_OFF' ||
          status === 'LEAVE' ||
          status === 'COMP_OFF' ||
          status === 'UNAVAILABLE'
        )
          actual += 1;
        else if (
          status === 'NON_OPERATING' &&
          config.settings.nonOperatingWeekdaysCountTowardWeeklyOff
        )
          actual += 1;
      }
      if (actual < required) {
        const segmentDate = segment.dates[0] ?? segment.start;
        add({
          code: 'WEEKLY_OFF_QUOTA_VIOLATION',
          severity: 'ERROR',
          scope: { date: segmentDate, employeeId: employee.id, podId: employee.podId ?? undefined },
          requirementRef: 'HC-03',
          explanationParams: {
            employeeName: employee.fullName,
            weekStart: segmentDate,
            actual,
            required,
          },
        });
      }
    }
  }

  // COVER_NOT_REQUIRED
  for (const cover of roster.covers) {
    const process = processById.get(cover.processId);
    const employee = employeeById.get(cover.employeeId);
    const requirement = getRequirement(requirements, cover.processId, cover.date);
    const operates = requirement?.operates === true;
    const required = requirement?.requiredStaff ?? 0;
    if (!operates || required === 0) {
      add({
        code: 'COVER_NOT_REQUIRED',
        severity: 'WARNING',
        scope: {
          date: cover.date,
          processId: cover.processId,
          brandId: process?.brandId,
          employeeId: cover.employeeId,
          podId: employee?.podId ?? undefined,
        },
        requirementRef: 'D6',
        explanationParams: {
          employeeName: employee?.fullName ?? cover.employeeId,
          processName: process?.name ?? cover.processId,
          date: cover.date,
        },
      });
    }
  }

  // PREFERENCE_VIOLATED (SC-01)
  for (const employee of employees) {
    if (employee.preferredWeeklyOffWeekdays.length === 0) continue;
    for (const date of dates) {
      const entry = entries.get(entryKey(employee.id, date));
      if (!entry || entry.status !== 'WEEKLY_OFF') continue;
      if (!employee.preferredWeeklyOffWeekdays.includes(weekdayIso(date))) {
        add({
          code: 'PREFERENCE_VIOLATED',
          severity: 'WARNING',
          scope: { date, employeeId: employee.id, podId: employee.podId ?? undefined },
          requirementRef: 'SC-01',
          explanationParams: { employeeName: employee.fullName, date },
        });
      }
    }
  }

  // CROSS_BRAND_GAP rollup
  const brandGaps = new Map<
    string,
    { date: string; employeeId: string; brandIds: Set<string>; causeType: CauseType }
  >();
  for (const conflict of shortfalls) {
    const date = conflict.scope.date;
    const processId = conflict.scope.processId;
    if (!date || !processId) continue;
    const brandId = processById.get(processId)?.brandId;
    if (!brandId) continue;
    for (const cause of conflict.causes) {
      if (!cause.employeeId || cause.type === 'NOT_ASSIGNED') continue;
      const key = `${date}|${cause.employeeId}`;
      const existing = brandGaps.get(key);
      if (existing) existing.brandIds.add(brandId);
      else
        brandGaps.set(key, {
          date,
          employeeId: cause.employeeId,
          brandIds: new Set([brandId]),
          causeType: cause.type,
        });
    }
  }
  for (const gap of brandGaps.values()) {
    if (gap.brandIds.size < 2) continue;
    const employee = employeeById.get(gap.employeeId);
    const brandIds = [...gap.brandIds].sort();
    const brands = brandIds.map(
      (brandId) => config.brands.find((brand) => brand.id === brandId)?.name ?? brandId,
    );
    add({
      code: 'CROSS_BRAND_GAP',
      severity: 'ERROR',
      isRollup: true,
      scope: {
        date: gap.date,
        employeeId: gap.employeeId,
        podId: employee?.podId ?? undefined,
        brandIds,
      },
      requirementRef: 'D5',
      causes: [{ type: gap.causeType, employeeId: gap.employeeId }],
      explanationParams: {
        employeeName: employee?.fullName ?? gap.employeeId,
        date: gap.date,
        brandCount: brandIds.length,
        brands: brands.join(', '),
      },
    });
  }

  const sorted = sortConflicts(conflicts);
  if (!scope) return sorted;
  return sorted.filter((conflict) => scopeMatches(conflict, scope));
}

export function listProcessEmployees(processId: string, config: EngineConfig): Employee[] {
  const ids = new Set(
    config.assignments
      .filter((assignment) => assignment.processId === processId && !assignment.isBackupOnly)
      .map((assignment) => assignment.employeeId),
  );
  return activeEmployees(config).filter((employee) => ids.has(employee.id));
}

export function segmentOfDate(config: EngineConfig, month: string, date: DateStr): DateStr[] {
  const dates = datesInMonth(month);
  const segments = weekSegments(dates, config.settings.weekStartsOn);
  return segments.find((segment) => segment.dates.includes(date))?.dates ?? [date];
}
