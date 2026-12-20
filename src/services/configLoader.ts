import { AppError } from '@/lib/errors';
import type {
  Assignment,
  Brand,
  CalendarProfile,
  CalendarProfileDay,
  CompOff,
  Employee,
  EngineConfig,
  EngineInputs,
  Holiday,
  Leave,
  Pod,
  Process,
  ProcessType,
  RequirementOverride,
  Settings,
  Unavailability,
} from '@/domain/types';
import { SETTING_KEYS, SettingsSchema } from '@/types/config';
import { findAllPods } from '@/repositories/podRepository';
import { findAllEmployees } from '@/repositories/employeeRepository';
import { findAllBrands } from '@/repositories/brandRepository';
import { findAllProcessTypes } from '@/repositories/processTypeRepository';
import { findAllProcesses } from '@/repositories/processRepository';
import {
  findAllCalendarProfiles,
  findCalendarProfileDays,
} from '@/repositories/calendarProfileRepository';
import { findAllRequirementOverrides } from '@/repositories/requirementOverrideRepository';
import { findAllAssignments } from '@/repositories/assignmentRepository';
import { findAllHolidays } from '@/repositories/holidayRepository';
import { findAllSettings } from '@/repositories/settingRepository';
import { findAllLeaves } from '@/repositories/leaveRepository';
import { findAllCompOffs } from '@/repositories/compOffRepository';
import { findAllUnavailability } from '@/repositories/unavailabilityRepository';
import type { RepoClient } from '@/repositories/transaction';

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

export async function loadSettings(client?: RepoClient): Promise<Settings> {
  const rows = await findAllSettings(client);
  const raw: Record<string, unknown> = {};
  for (const row of rows) {
    try {
      raw[row.key] = JSON.parse(row.value) as unknown;
    } catch {
      throw new AppError('INTERNAL', 'Stored settings are invalid.');
    }
  }
  const parsed = SettingsSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError('INTERNAL', 'Stored settings are incomplete or invalid.');
  }
  return parsed.data;
}

export interface ConfigBundle {
  settings: Settings;
  employees: Employee[];
  pods: Pod[];
  processTypes: ProcessType[];
  brands: Brand[];
  processes: Process[];
  calendarProfiles: CalendarProfile[];
  overrides: RequirementOverride[];
  assignments: Assignment[];
  holidays: Holiday[];
  leaves: Leave[];
  compOffs: CompOff[];
  unavailability: Unavailability[];
}

export async function loadConfigBundle(client?: RepoClient): Promise<ConfigBundle> {
  const [
    settings,
    employeeRows,
    podRows,
    processTypeRows,
    brandRows,
    processRows,
    calendarRows,
    overrideRows,
    assignmentRows,
    holidayRows,
    leaveRows,
    compOffRows,
    unavailabilityRows,
  ] = await Promise.all([
    loadSettings(client),
    findAllEmployees(client),
    findAllPods(client),
    findAllProcessTypes(client),
    findAllBrands(client),
    findAllProcesses(client),
    findAllCalendarProfiles(client),
    findAllRequirementOverrides(client),
    findAllAssignments(client),
    findAllHolidays(client),
    findAllLeaves(client),
    findAllCompOffs(client),
    findAllUnavailability(client),
  ]);

  const calendarProfiles: CalendarProfile[] = [];
  for (const row of calendarRows) {
    const dayRows = await findCalendarProfileDays(row.id, client);
    const days: CalendarProfileDay[] = dayRows.map((day) => ({
      weekday: day.weekday,
      operates: day.operates,
    }));
    calendarProfiles.push({
      id: row.id,
      name: row.name,
      holidayBehaviour: row.holidayBehaviour === 'CLOSED' ? 'CLOSED' : 'OPERATES',
      days,
    });
  }

  return {
    settings,
    employees: employeeRows.map((row) => ({
      id: row.id,
      fullName: row.fullName,
      employeeCode: row.employeeCode,
      podId: row.podId ?? null,
      isActive: row.isActive,
      weeklyOffPolicy: row.weeklyOffPolicy === 'FIXED_DAYS' ? 'FIXED_DAYS' : 'FLEXIBLE',
      fixedWeeklyOffWeekdays: parseJsonArray(row.fixedWeeklyOffWeekdays),
      weeklyOffsPerWeek: row.weeklyOffsPerWeek ?? null,
      preferredWeeklyOffWeekdays: parseJsonArray(row.preferredWeeklyOffWeekdays),
    })),
    pods: podRows.map((row) => ({
      id: row.id,
      name: row.name,
      leadEmployeeId: row.leadEmployee ?? null,
      isActive: row.isActive,
    })),
    processTypes: processTypeRows.map((row) => ({
      id: row.id,
      name: row.name,
      isActive: row.isActive,
    })),
    brands: brandRows.map((row) => ({
      id: row.id,
      name: row.name,
      isActive: row.isActive,
      notes: row.notes ?? null,
    })),
    processes: processRows.map((row) => ({
      id: row.id,
      brandId: row.brandId,
      processTypeId: row.processTypeId,
      name: row.name,
      calendarProfileId: row.calendarProfileId,
      minStaffDefault: row.minStaffDefault,
      shiftStart: row.shiftStart ?? null,
      shiftEnd: row.shiftEnd ?? null,
      isActive: row.isActive,
    })),
    calendarProfiles,
    overrides: overrideRows.map((row) => ({
      id: row.id,
      processId: row.processId,
      scope: row.scope === 'WEEKDAY' ? 'WEEKDAY' : 'DATE',
      date: row.date ?? null,
      weekday: row.weekday ?? null,
      operates: row.operates ?? null,
      minStaff: row.minStaff ?? null,
      reason: row.reason ?? null,
    })),
    assignments: assignmentRows.map((row) => ({
      id: row.id,
      employeeId: row.employeeId,
      processId: row.processId,
      allocationPercent: row.allocationPercent,
      isBackupOnly: row.isBackupOnly,
    })),
    holidays: holidayRows.map((row) => ({ date: row.date, name: row.name })),
    leaves: leaveRows.map((row) => ({
      id: row.id,
      employeeId: row.employeeId,
      startDate: row.startDate,
      endDate: row.endDate,
      status: row.status as Leave['status'],
      reason: row.reason ?? null,
    })),
    compOffs: compOffRows.map((row) => ({
      id: row.id,
      employeeId: row.employeeId,
      date: row.date,
      status: row.status as CompOff['status'],
      reason: row.reason ?? null,
    })),
    unavailability: unavailabilityRows.map((row) => ({
      id: row.id,
      employeeId: row.employeeId,
      date: row.date,
      reason: row.reason ?? null,
    })),
  };
}

export function buildEngineConfig(bundle: ConfigBundle): EngineConfig {
  return {
    settings: bundle.settings,
    employees: bundle.employees,
    pods: bundle.pods,
    processTypes: bundle.processTypes,
    brands: bundle.brands,
    processes: bundle.processes,
    calendarProfiles: bundle.calendarProfiles,
    overrides: bundle.overrides,
    assignments: bundle.assignments,
    holidays: bundle.holidays,
  };
}

export function buildEngineInputs(bundle: ConfigBundle): EngineInputs {
  return {
    leaves: bundle.leaves,
    compOffs: bundle.compOffs,
    unavailability: bundle.unavailability,
  };
}

export { SETTING_KEYS };
