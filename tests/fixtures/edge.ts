import type { EngineConfig } from '@/domain';
import {
  baseSettings,
  holiday,
  makeAssignment,
  makeBrand,
  makeCalendar,
  makeConfig,
  makeEmployee,
  makePod,
  makeProcess,
  makeProcessType,
} from './mini';

/** Shared builders for the TEST_PLAN section 5 edge cases. */

export const noInputs = { leaves: [], compOffs: [], unavailability: [] };

function alwaysOpen() {
  return makeCalendar('always');
}

function sundayClosed() {
  return makeCalendar('no-sunday', [true, true, true, true, true, true, false], 'CLOSED');
}

/** Two flexible employees with a weekly quota on one all-days process. */
export function quotaConfig(quota: number): EngineConfig {
  return makeConfig({
    settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 0, generatorUsesBackupCover: false },
    brands: [makeBrand('b1')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [alwaysOpen()],
    processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
    employees: [
      makeEmployee('e1', { employeeCode: 'E1', weeklyOffsPerWeek: quota }),
      makeEmployee('e2', { employeeCode: 'E2', weeklyOffsPerWeek: quota }),
    ],
    assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1')],
  });
}

/** Sole regular employee on a 365-day process, with a backup-only candidate. */
export function singleResource365Config(generatorUsesBackupCover: boolean): EngineConfig {
  return makeConfig({
    settings: {
      ...baseSettings,
      defaultWeeklyOffsPerWeek: 0,
      generatorUsesBackupCover,
      maxRepairIterations: 50,
    },
    brands: [makeBrand('b1')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [alwaysOpen()],
    processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
    employees: [
      makeEmployee('e1', { employeeCode: 'E1', weeklyOffsPerWeek: 1 }),
      makeEmployee('backup', { employeeCode: 'B1' }),
    ],
    assignments: [
      makeAssignment('a1', 'e1', 'p1'),
      makeAssignment('a2', 'backup', 'p1', 100, true),
    ],
  });
}

/** Fixed weekly off on a closed holiday: the holiday is not overridden. */
export function fixedWeekdayOnClosedHolidayConfig(): EngineConfig {
  return makeConfig({
    settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 1 },
    brands: [makeBrand('b1')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [
      makeCalendar('closed', [true, true, true, true, true, true, true], 'CLOSED'),
    ],
    processes: [makeProcess('p1', 'b1', 'pt1', 'closed', { minStaffDefault: 0 })],
    employees: [
      makeEmployee('fixed', {
        employeeCode: 'E1',
        weeklyOffPolicy: 'FIXED_DAYS',
        fixedWeeklyOffWeekdays: [5],
      }),
    ],
    assignments: [makeAssignment('a1', 'fixed', 'p1')],
    holidays: [holiday('2026-12-25')],
  });
}

/** Fixed weekly off on a sole-employee operating day: kept and flagged. */
export function fixedSoleEmployeeOnOperatingConfig(): EngineConfig {
  return makeConfig({
    settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 1 },
    brands: [makeBrand('b1')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [alwaysOpen()],
    processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
    employees: [
      makeEmployee('fixed', {
        employeeCode: 'E1',
        weeklyOffPolicy: 'FIXED_DAYS',
        fixedWeeklyOffWeekdays: [7],
      }),
    ],
    assignments: [makeAssignment('a1', 'fixed', 'p1')],
  });
}

/** One regular employee serving two single-resource brands. */
export function sharedEmployeeTwoBrandsConfig(): EngineConfig {
  return makeConfig({
    settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 1 },
    brands: [makeBrand('b1'), makeBrand('b2')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [alwaysOpen()],
    processes: [
      makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 }),
      makeProcess('p2', 'b2', 'pt1', 'always', { minStaffDefault: 1 }),
    ],
    employees: [makeEmployee('e1', { employeeCode: 'E1' })],
    assignments: [makeAssignment('a1', 'e1', 'p1', 50), makeAssignment('a2', 'e1', 'p2', 50)],
  });
}

/** A cover on a closed day is ignored for coverage and HC-05. */
export function closedDayWithCoverConfig(): EngineConfig {
  return makeConfig({
    settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 0 },
    brands: [makeBrand('b1'), makeBrand('b2')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [alwaysOpen(), sundayClosed()],
    processes: [
      makeProcess('p1', 'b1', 'pt1', 'no-sunday', { minStaffDefault: 1 }),
      makeProcess('p2', 'b2', 'pt1', 'always', { minStaffDefault: 1 }),
    ],
    employees: [makeEmployee('e1', { employeeCode: 'E1' })],
    assignments: [makeAssignment('a1', 'e1', 'p2', 100)],
  });
}

/** A minStaff 0 override on an operating day with a cover present. */
export function zeroMinStaffWithCoverConfig(): EngineConfig {
  return makeConfig({
    settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 0 },
    brands: [makeBrand('b1')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [alwaysOpen()],
    processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
    employees: [
      makeEmployee('e1', { employeeCode: 'E1' }),
      makeEmployee('backup', { employeeCode: 'B1' }),
    ],
    assignments: [
      makeAssignment('a1', 'e1', 'p1'),
      makeAssignment('a2', 'backup', 'p1', 100, true),
    ],
    overrides: [
      {
        id: 'o1',
        processId: 'p1',
        scope: 'DATE',
        date: '2026-12-16',
        weekday: null,
        operates: null,
        minStaff: 0,
        reason: null,
      },
    ],
  });
}

/** 60% + 50% across two overlapping processes where one has no shift window. */
export function overlapNoShiftConfig(): EngineConfig {
  return makeConfig({
    settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 0 },
    brands: [makeBrand('b1')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [alwaysOpen()],
    processes: [
      makeProcess('p1', 'b1', 'pt1', 'always', {
        minStaffDefault: 0,
        shiftStart: null,
        shiftEnd: null,
      }),
      makeProcess('p2', 'b1', 'pt1', 'always', { minStaffDefault: 0 }),
    ],
    employees: [makeEmployee('e1', { employeeCode: 'E1' })],
    assignments: [makeAssignment('a1', 'e1', 'p1', 60), makeAssignment('a2', 'e1', 'p2', 50)],
  });
}

/** Two employees at 50% each count as two heads against a requirement of 2. */
export function twoHeadcountConfig(): EngineConfig {
  return makeConfig({
    settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 0 },
    brands: [makeBrand('b1')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [alwaysOpen()],
    processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 2 })],
    employees: [
      makeEmployee('e1', { employeeCode: 'E1' }),
      makeEmployee('e2', { employeeCode: 'E2' }),
    ],
    assignments: [makeAssignment('a1', 'e1', 'p1', 50), makeAssignment('a2', 'e2', 'p1', 50)],
  });
}

/** Backup-only employee with a single backup-only assignment. */
export function backupOnlyConfig(): EngineConfig {
  return makeConfig({
    settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 0 },
    brands: [makeBrand('b1')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [alwaysOpen()],
    processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
    employees: [
      makeEmployee('regular', { employeeCode: 'E1' }),
      makeEmployee('backup', { employeeCode: 'B1' }),
    ],
    assignments: [
      makeAssignment('a1', 'regular', 'p1'),
      makeAssignment('a2', 'backup', 'p1', 100, true),
    ],
  });
}

/** Manual off on an editable day, replaced when FULL generate runs. */
export function manualOffConfig(): EngineConfig {
  return makeConfig({
    settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 0, generatorUsesBackupCover: false },
    brands: [makeBrand('b1')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [alwaysOpen()],
    processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
    employees: [
      makeEmployee('e1', { employeeCode: 'E1', weeklyOffsPerWeek: 1 }),
      makeEmployee('e2', { employeeCode: 'E2', weeklyOffsPerWeek: 1 }),
    ],
    assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1')],
  });
}
