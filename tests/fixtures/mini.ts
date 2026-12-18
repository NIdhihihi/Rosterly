import {
  datesInMonth,
  resolveMonthRequirements,
  type Assignment,
  type Brand,
  type CalendarProfile,
  type CalendarProfileDay,
  type Employee,
  type EngineConfig,
  type EngineInputs,
  type Holiday,
  type Pod,
  type Process,
  type ProcessType,
  type RequirementOverride,
  type RosterEntry,
  type RosterState,
  type Settings,
} from '@/domain';
import * as dataset from '../../seed/seed-dataset';

export const baseSettings: Settings = {
  weekStartsOn: 1,
  timezone: 'Asia/Kolkata',
  defaultWeeklyOffsPerWeek: 0,
  nonOperatingWeekdaysCountTowardWeeklyOff: true,
  generatorUsesBackupCover: false,
  defaultCoverAllocationPercent: 50,
  maxRepairIterations: 20,
  suggestionsPerConflict: 5,
  autoRepairOnInputChange: false,
};

export function makeConfig(overrides: Partial<EngineConfig> = {}): EngineConfig {
  return {
    settings: { ...baseSettings, ...(overrides.settings ?? {}) },
    employees: [],
    pods: [],
    processTypes: [],
    brands: [],
    processes: [],
    calendarProfiles: [],
    overrides: [],
    assignments: [],
    holidays: [],
    ...overrides,
  };
}

export function makeEmployee(id: string, overrides: Partial<Employee> = {}): Employee {
  return {
    id,
    fullName: overrides.fullName ?? `Employee ${id}`,
    employeeCode: overrides.employeeCode ?? id.toUpperCase(),
    podId: overrides.podId ?? 'pod-1',
    isActive: overrides.isActive ?? true,
    weeklyOffPolicy: overrides.weeklyOffPolicy ?? 'FLEXIBLE',
    fixedWeeklyOffWeekdays: overrides.fixedWeeklyOffWeekdays ?? [],
    weeklyOffsPerWeek: overrides.weeklyOffsPerWeek ?? null,
    preferredWeeklyOffWeekdays: overrides.preferredWeeklyOffWeekdays ?? [],
  };
}

export function makePod(id = 'pod-1', overrides: Partial<Pod> = {}): Pod {
  return {
    id,
    name: overrides.name ?? `Pod ${id}`,
    leadEmployeeId: overrides.leadEmployeeId ?? null,
    isActive: overrides.isActive ?? true,
  };
}

export function makeProcessType(id = 'pt-1', overrides: Partial<ProcessType> = {}): ProcessType {
  return { id, name: overrides.name ?? `Type ${id}`, isActive: overrides.isActive ?? true };
}

export function makeBrand(id = 'brand-1', overrides: Partial<Brand> = {}): Brand {
  return {
    id,
    name: overrides.name ?? `Brand ${id}`,
    isActive: overrides.isActive ?? true,
    notes: overrides.notes ?? null,
  };
}

export function makeCalendar(
  id = 'cal-1',
  weekdayFlags: boolean[] = [true, true, true, true, true, true, true],
  holidayBehaviour: 'OPERATES' | 'CLOSED' = 'OPERATES',
): CalendarProfile {
  const days: CalendarProfileDay[] = weekdayFlags.map((operates, index) => ({
    weekday: index + 1,
    operates,
  }));
  return { id, name: `Calendar ${id}`, holidayBehaviour, days };
}

export function makeProcess(
  id: string,
  brandId: string,
  processTypeId: string,
  calendarProfileId: string,
  overrides: Partial<Process> = {},
): Process {
  return {
    id,
    brandId,
    processTypeId,
    name: overrides.name ?? `Process ${id}`,
    calendarProfileId,
    minStaffDefault: overrides.minStaffDefault ?? 1,
    shiftStart: overrides.shiftStart === undefined ? '09:00' : overrides.shiftStart,
    shiftEnd: overrides.shiftEnd === undefined ? '18:00' : overrides.shiftEnd,
    isActive: overrides.isActive ?? true,
  };
}

export function makeAssignment(
  id: string,
  employeeId: string,
  processId: string,
  allocationPercent = 100,
  isBackupOnly = false,
): Assignment {
  return { id, employeeId, processId, allocationPercent, isBackupOnly };
}

export function makeRoster(
  config: EngineConfig,
  month: string,
  entryOverrides: Record<string, Partial<RosterEntry>> = {},
  covers: RosterState['covers'] = [],
): RosterState {
  const entries: RosterEntry[] = [];
  const dates = datesInMonth(month);
  for (const employee of config.employees) {
    if (!employee.isActive) continue;
    for (const date of dates) {
      const override = entryOverrides[`${employee.id}|${date}`];
      entries.push({
        employeeId: employee.id,
        date,
        status: override?.status ?? 'WORKING',
        origin: override?.origin ?? 'GENERATED',
      });
    }
  }
  return { month, entries, covers };
}

/** Build a simple config with one brand/process and the given employees. */
export function simpleSingleProcessConfig(
  employees: Employee[],
  options: {
    minStaff?: number;
    shiftStart?: string | null;
    shiftEnd?: string | null;
    processTypeId?: string;
    calendar?: CalendarProfile;
    settings?: Partial<Settings>;
    assignmentOverrides?: Partial<Assignment>[];
  } = {},
): EngineConfig {
  const processTypeId = options.processTypeId ?? 'pt-1';
  const calendar = options.calendar ?? makeCalendar('cal-1');
  const employeesWithAssignments = employees;
  const assignments: Assignment[] = employeesWithAssignments.map((employee, index) => ({
    id: `asg-${index + 1}`,
    employeeId: employee.id,
    processId: 'proc-1',
    allocationPercent: 100,
    isBackupOnly: false,
    ...(options.assignmentOverrides?.[index] ?? {}),
  }));
  return makeConfig({
    settings: { ...baseSettings, ...(options.settings ?? {}) },
    pods: [makePod()],
    processTypes: [makeProcessType(processTypeId)],
    brands: [makeBrand('brand-1')],
    calendarProfiles: [calendar],
    employees,
    processes: [
      makeProcess('proc-1', 'brand-1', processTypeId, calendar.id, {
        minStaffDefault: options.minStaff ?? 1,
        shiftStart: options.shiftStart === undefined ? '09:00' : options.shiftStart,
        shiftEnd: options.shiftEnd === undefined ? '18:00' : options.shiftEnd,
      }),
    ],
    assignments,
  });
}

export function seedConfig(overrides: Partial<EngineConfig> = {}): EngineConfig {
  return makeConfig({
    settings: { ...dataset.settings, ...(overrides.settings ?? {}) },
    employees: dataset.employees.map((employee) => ({
      id: employee.id,
      fullName: employee.fullName,
      employeeCode: employee.employeeCode,
      podId: employee.podId,
      isActive: employee.isActive,
      weeklyOffPolicy: employee.weeklyOffPolicy as Employee['weeklyOffPolicy'],
      fixedWeeklyOffWeekdays: [...employee.fixedWeeklyOffWeekdays],
      weeklyOffsPerWeek: employee.weeklyOffsPerWeek,
      preferredWeeklyOffWeekdays: [...employee.preferredWeeklyOffWeekdays],
    })),
    pods: dataset.pods.map((pod) => ({
      id: pod.id,
      name: pod.name,
      leadEmployeeId: pod.leadEmployeeId,
      isActive: pod.isActive,
    })),
    processTypes: dataset.processTypes.map((item) => ({ ...item })),
    brands: dataset.brands.map((item) => ({ ...item })),
    processes: dataset.processes.map((item) => ({ ...item })),
    calendarProfiles: dataset.calendarProfiles.map((item) => ({
      id: item.id,
      name: item.name,
      holidayBehaviour: item.holidayBehaviour as CalendarProfile['holidayBehaviour'],
      days: item.days.map((day) => ({ ...day })),
    })),
    overrides: dataset.requirementOverrides.map((item) => ({
      ...item,
      scope: item.scope as RequirementOverride['scope'],
    })),
    assignments: dataset.assignments.map((item) => ({ ...item })),
    holidays: dataset.holidays.map((item) => ({ ...item })),
    ...overrides,
  });
}

export function seedInputs(overrides: Partial<EngineInputs> = {}): EngineInputs {
  return {
    leaves: dataset.leaves.map((item) => ({
      ...item,
      status: item.status as EngineInputs['leaves'][number]['status'],
    })),
    compOffs: dataset.compOffs.map((item) => ({
      ...item,
      status: item.status as EngineInputs['compOffs'][number]['status'],
    })),
    unavailability: dataset.unavailabilities.map((item) => ({ ...item })),
    ...overrides,
  };
}

export function requirement(config: EngineConfig, processId: string, date: string) {
  const index = resolveMonthRequirements(config, date.slice(0, 7));
  return index.byProcessDate.get(`${processId}|${date}`);
}

export function holiday(date: string): Holiday {
  return { date, name: 'Holiday' };
}
