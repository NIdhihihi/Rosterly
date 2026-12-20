import { z } from 'zod';
import { AppError } from '@/lib/errors';
import { parseInput } from '@/lib/validation';
import { analyzeImpact } from '@/domain/impact';
import type { ImpactReport, MonthStr, RosterState } from '@/domain/types';
import {
  AllocationSchema,
  DateSchema,
  IdSchema,
  NameSchema,
  ReasonSchema,
  strictObject,
} from '@/types/common';
import {
  AssignmentCreateSchema,
  AvailabilityStatusSchema,
  CalendarDaysSchema,
  HolidayBehaviourSchema,
  HolidayCreateSchema,
  RequirementOverrideCreateSchema,
} from '@/types/config';
import {
  CompOffCreateSchema,
  LeaveCreateSchema,
  UnavailabilityCreateSchema,
} from '@/types/availability';
import { ImpactPreviewSchema, type ImpactChangeType } from '@/types/roster';
import {
  buildEngineConfig,
  buildEngineInputs,
  loadConfigBundle,
  type ConfigBundle,
} from './configLoader';
import { transformRosterState, type StoredEntry, type StoredCover } from './changeApplier';
import { findRosterByMonth } from '@/repositories/rosterRepository';
import { findRosterEntriesByRosterId } from '@/repositories/rosterEntryRepository';
import { findCoverAssignmentsByRosterId } from '@/repositories/coverAssignmentRepository';

const IdOnlySchema = strictObject({ id: IdSchema });

const LeaveUpdatePayloadSchema = strictObject({
  id: IdSchema,
  employeeId: IdSchema.optional(),
  startDate: DateSchema.optional(),
  endDate: DateSchema.optional(),
  status: AvailabilityStatusSchema.optional(),
  reason: ReasonSchema.nullable().optional(),
});

const CompOffUpdatePayloadSchema = strictObject({
  id: IdSchema,
  employeeId: IdSchema.optional(),
  date: DateSchema.optional(),
  status: AvailabilityStatusSchema.optional(),
  reason: ReasonSchema.nullable().optional(),
});

const EmployeeDeactivatePayloadSchema = strictObject({ employeeId: IdSchema });

const AssignmentUpdatePayloadSchema = strictObject({
  id: IdSchema,
  employeeId: IdSchema.optional(),
  processId: IdSchema.optional(),
  allocationPercent: AllocationSchema.optional(),
  isBackupOnly: z.boolean().optional(),
});

const CalendarUpdatePayloadSchema = strictObject({
  id: IdSchema,
  name: NameSchema.optional(),
  holidayBehaviour: HolidayBehaviourSchema.optional(),
  days: CalendarDaysSchema.optional(),
});

const HolidayRemovePayloadSchema = strictObject({ date: DateSchema });

function invalid(message: string): never {
  throw new AppError('VALIDATION_ERROR', message);
}

function conf(message: string): never {
  throw new AppError('CONFLICT', message);
}

function notFound(message: string): never {
  throw new AppError('NOT_FOUND', message);
}

function previewId(prefix: string, bundle: ConfigBundle): string {
  return `${prefix}-preview-${Date.now()}-${bundle.leaves.length + bundle.compOffs.length + bundle.unavailability.length}`;
}

function assertEmployee(bundle: ConfigBundle, employeeId: string): void {
  if (!bundle.employees.some((employee) => employee.id === employeeId)) {
    invalid('employeeId does not match an employee.');
  }
}

function assertProcess(bundle: ConfigBundle, processId: string): void {
  if (!bundle.processes.some((process) => process.id === processId)) {
    invalid('processId does not match a process.');
  }
}

function applyChangeToBundle(
  bundle: ConfigBundle,
  type: ImpactChangeType,
  payload: Record<string, unknown>,
): { deactivatedEmployeeId?: string } {
  switch (type) {
    case 'LEAVE_ADD': {
      const input = parseInput(LeaveCreateSchema, payload);
      assertEmployee(bundle, input.employeeId);
      bundle.leaves.push({
        id: previewId('leave', bundle),
        employeeId: input.employeeId,
        startDate: input.startDate,
        endDate: input.endDate,
        status: input.status ?? 'REQUESTED',
        reason: input.reason ?? null,
      });
      return {};
    }
    case 'LEAVE_UPDATE': {
      const input = parseInput(LeaveUpdatePayloadSchema, payload);
      const index = bundle.leaves.findIndex((leave) => leave.id === input.id);
      if (index === -1) notFound('Leave not found.');
      const existing = bundle.leaves[index]!;
      const merged = parseInput(LeaveCreateSchema, {
        employeeId: existing.employeeId,
        startDate: existing.startDate,
        endDate: existing.endDate,
        status: existing.status,
        reason: existing.reason ?? null,
        ...(input.employeeId !== undefined ? { employeeId: input.employeeId } : {}),
        ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
        ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.reason !== undefined ? { reason: input.reason } : {}),
      });
      assertEmployee(bundle, merged.employeeId);
      bundle.leaves[index] = {
        id: existing.id,
        employeeId: merged.employeeId,
        startDate: merged.startDate,
        endDate: merged.endDate,
        status: merged.status ?? 'REQUESTED',
        reason: merged.reason ?? null,
      };
      return {};
    }
    case 'LEAVE_REMOVE': {
      const input = parseInput(IdOnlySchema, payload);
      const index = bundle.leaves.findIndex((leave) => leave.id === input.id);
      if (index === -1) notFound('Leave not found.');
      bundle.leaves.splice(index, 1);
      return {};
    }
    case 'COMP_OFF_ADD': {
      const input = parseInput(CompOffCreateSchema, payload);
      assertEmployee(bundle, input.employeeId);
      const status = input.status ?? 'REQUESTED';
      if (
        status !== 'CANCELLED' &&
        bundle.compOffs.some(
          (item) =>
            item.employeeId === input.employeeId &&
            item.date === input.date &&
            item.status !== 'CANCELLED',
        )
      ) {
        conf('This employee already has a comp-off on this date.');
      }
      bundle.compOffs.push({
        id: previewId('comp-off', bundle),
        employeeId: input.employeeId,
        date: input.date,
        status,
        reason: input.reason ?? null,
      });
      return {};
    }
    case 'COMP_OFF_UPDATE': {
      const input = parseInput(CompOffUpdatePayloadSchema, payload);
      const index = bundle.compOffs.findIndex((item) => item.id === input.id);
      if (index === -1) notFound('Comp-off not found.');
      const existing = bundle.compOffs[index]!;
      const merged = parseInput(CompOffCreateSchema, {
        employeeId: existing.employeeId,
        date: existing.date,
        status: existing.status,
        reason: existing.reason ?? null,
        ...(input.employeeId !== undefined ? { employeeId: input.employeeId } : {}),
        ...(input.date !== undefined ? { date: input.date } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.reason !== undefined ? { reason: input.reason } : {}),
      });
      assertEmployee(bundle, merged.employeeId);
      const status = merged.status ?? existing.status;
      if (
        status !== 'CANCELLED' &&
        bundle.compOffs.some(
          (item) =>
            item.id !== existing.id &&
            item.employeeId === merged.employeeId &&
            item.date === merged.date &&
            item.status !== 'CANCELLED',
        )
      ) {
        conf('This employee already has a comp-off on this date.');
      }
      bundle.compOffs[index] = {
        id: existing.id,
        employeeId: merged.employeeId,
        date: merged.date,
        status,
        reason: merged.reason ?? null,
      };
      return {};
    }
    case 'COMP_OFF_REMOVE': {
      const input = parseInput(IdOnlySchema, payload);
      const index = bundle.compOffs.findIndex((item) => item.id === input.id);
      if (index === -1) notFound('Comp-off not found.');
      bundle.compOffs.splice(index, 1);
      return {};
    }
    case 'UNAVAILABILITY_ADD': {
      const input = parseInput(UnavailabilityCreateSchema, payload);
      assertEmployee(bundle, input.employeeId);
      if (
        bundle.unavailability.some(
          (item) => item.employeeId === input.employeeId && item.date === input.date,
        )
      ) {
        conf('This employee already has an unavailability record on this date.');
      }
      bundle.unavailability.push({
        id: previewId('unavailability', bundle),
        employeeId: input.employeeId,
        date: input.date,
        reason: input.reason ?? null,
      });
      return {};
    }
    case 'UNAVAILABILITY_REMOVE': {
      const input = parseInput(IdOnlySchema, payload);
      const index = bundle.unavailability.findIndex((item) => item.id === input.id);
      if (index === -1) notFound('Unavailability not found.');
      bundle.unavailability.splice(index, 1);
      return {};
    }
    case 'EMPLOYEE_DEACTIVATE': {
      const input = parseInput(EmployeeDeactivatePayloadSchema, payload);
      const index = bundle.employees.findIndex((item) => item.id === input.employeeId);
      if (index === -1) notFound('Employee not found.');
      const ledPod = bundle.pods.find(
        (pod) => pod.isActive && pod.leadEmployeeId === input.employeeId,
      );
      if (ledPod) {
        conf(`This employee is the lead of active pod ${ledPod.name}. Set another lead first.`);
      }
      const employee = bundle.employees[index]!;
      bundle.employees[index] = { ...employee, isActive: false };
      return { deactivatedEmployeeId: input.employeeId };
    }
    case 'ASSIGNMENT_ADD': {
      const input = parseInput(AssignmentCreateSchema, payload);
      assertEmployee(bundle, input.employeeId);
      assertProcess(bundle, input.processId);
      if (
        bundle.assignments.some(
          (item) => item.employeeId === input.employeeId && item.processId === input.processId,
        )
      ) {
        conf('This employee already has an assignment to this process.');
      }
      bundle.assignments.push({
        id: previewId('assignment', bundle),
        employeeId: input.employeeId,
        processId: input.processId,
        allocationPercent: input.allocationPercent,
        isBackupOnly: input.isBackupOnly ?? false,
      });
      return {};
    }
    case 'ASSIGNMENT_UPDATE': {
      const input = parseInput(AssignmentUpdatePayloadSchema, payload);
      const index = bundle.assignments.findIndex((item) => item.id === input.id);
      if (index === -1) notFound('Assignment not found.');
      const existing = bundle.assignments[index]!;
      const merged = parseInput(AssignmentCreateSchema, {
        employeeId: existing.employeeId,
        processId: existing.processId,
        allocationPercent: existing.allocationPercent,
        isBackupOnly: existing.isBackupOnly,
        ...(input.employeeId !== undefined ? { employeeId: input.employeeId } : {}),
        ...(input.processId !== undefined ? { processId: input.processId } : {}),
        ...(input.allocationPercent !== undefined
          ? { allocationPercent: input.allocationPercent }
          : {}),
        ...(input.isBackupOnly !== undefined ? { isBackupOnly: input.isBackupOnly } : {}),
      });
      assertEmployee(bundle, merged.employeeId);
      assertProcess(bundle, merged.processId);
      if (
        bundle.assignments.some(
          (item) =>
            item.id !== existing.id &&
            item.employeeId === merged.employeeId &&
            item.processId === merged.processId,
        )
      ) {
        conf('This employee already has an assignment to this process.');
      }
      bundle.assignments[index] = {
        id: existing.id,
        employeeId: merged.employeeId,
        processId: merged.processId,
        allocationPercent: merged.allocationPercent,
        isBackupOnly: merged.isBackupOnly ?? existing.isBackupOnly,
      };
      return {};
    }
    case 'ASSIGNMENT_REMOVE': {
      const input = parseInput(IdOnlySchema, payload);
      const index = bundle.assignments.findIndex((item) => item.id === input.id);
      if (index === -1) notFound('Assignment not found.');
      bundle.assignments.splice(index, 1);
      return {};
    }
    case 'REQUIREMENT_OVERRIDE_ADD': {
      const input = parseInput(RequirementOverrideCreateSchema, payload);
      assertProcess(bundle, input.processId);
      bundle.overrides.push({
        id: previewId('override', bundle),
        processId: input.processId,
        scope: input.scope,
        date: input.scope === 'DATE' ? (input.date ?? null) : null,
        weekday: input.scope === 'WEEKDAY' ? (input.weekday ?? null) : null,
        operates: input.operates ?? null,
        minStaff: input.minStaff ?? null,
        reason: input.reason ?? null,
      });
      return {};
    }
    case 'REQUIREMENT_OVERRIDE_REMOVE': {
      const input = parseInput(IdOnlySchema, payload);
      const index = bundle.overrides.findIndex((item) => item.id === input.id);
      if (index === -1) notFound('Requirement override not found.');
      bundle.overrides.splice(index, 1);
      return {};
    }
    case 'CALENDAR_PROFILE_UPDATE': {
      const input = parseInput(CalendarUpdatePayloadSchema, payload);
      const index = bundle.calendarProfiles.findIndex((item) => item.id === input.id);
      if (index === -1) notFound('Calendar profile not found.');
      const existing = bundle.calendarProfiles[index]!;
      bundle.calendarProfiles[index] = {
        id: existing.id,
        name: input.name ?? existing.name,
        holidayBehaviour: input.holidayBehaviour ?? existing.holidayBehaviour,
        days: input.days ?? existing.days,
      };
      return {};
    }
    case 'HOLIDAY_ADD': {
      const input = parseInput(HolidayCreateSchema, payload);
      if (bundle.holidays.some((holiday) => holiday.date === input.date)) {
        conf('A holiday on this date already exists.');
      }
      bundle.holidays.push({ date: input.date, name: input.name });
      return {};
    }
    case 'HOLIDAY_REMOVE': {
      const input = parseInput(HolidayRemovePayloadSchema, payload);
      const index = bundle.holidays.findIndex((holiday) => holiday.date === input.date);
      if (index === -1) notFound('Holiday not found.');
      bundle.holidays.splice(index, 1);
      return {};
    }
  }
}

export async function previewImpact(
  body: unknown,
): Promise<{ month: MonthStr; impact: ImpactReport }> {
  const input = parseInput(ImpactPreviewSchema, body);
  const month = input.month as MonthStr;
  const roster = await findRosterByMonth(month);
  if (!roster) notFound('Roster not found.');

  const baseline = await loadConfigBundle();
  const after: ConfigBundle = structuredClone(baseline);
  const { deactivatedEmployeeId } = applyChangeToBundle(
    after,
    input.change.type,
    input.change.payload,
  );

  const entryRows = await findRosterEntriesByRosterId(roster.id);
  const coverRows = await findCoverAssignmentsByRosterId(roster.id);
  const storedEntries: StoredEntry[] = entryRows.map((row) => ({
    id: row.id,
    employeeId: row.employeeId,
    date: row.date,
    status: row.status,
    origin: row.origin,
  }));
  const storedCovers: StoredCover[] = coverRows.map((row) => ({
    id: row.id,
    processId: row.processId,
    employeeId: row.employeeId,
    date: row.date,
    allocationPercent: row.allocationPercent,
    origin: row.origin,
  }));
  const baselineState: RosterState = {
    month,
    entries: storedEntries.map((entry) => ({
      employeeId: entry.employeeId,
      date: entry.date,
      status: entry.status as RosterState['entries'][number]['status'],
      origin: entry.origin as RosterState['entries'][number]['origin'],
    })),
    covers: storedCovers.map((cover) => ({
      processId: cover.processId,
      employeeId: cover.employeeId,
      date: cover.date,
      allocationPercent: cover.allocationPercent,
      origin: cover.origin as RosterState['covers'][number]['origin'],
    })),
  };

  const baselineConfig = buildEngineConfig(baseline);
  const afterConfig = buildEngineConfig(after);
  const afterInputs = buildEngineInputs(after);
  const transformed = transformRosterState({
    month,
    entries: storedEntries,
    covers: storedCovers,
    afterConfig,
    afterInputs,
    ...(deactivatedEmployeeId ? { deactivatedEmployeeId } : {}),
  });
  const hypotheticalState: RosterState = {
    month,
    entries: transformed.entries.map((entry) => ({
      employeeId: entry.employeeId,
      date: entry.date,
      status: entry.status as RosterState['entries'][number]['status'],
      origin: entry.origin as RosterState['entries'][number]['origin'],
    })),
    covers: transformed.covers.map((cover) => ({
      processId: cover.processId,
      employeeId: cover.employeeId,
      date: cover.date,
      allocationPercent: cover.allocationPercent,
      origin: cover.origin as RosterState['covers'][number]['origin'],
    })),
  };

  const impact = analyzeImpact(
    baselineState,
    hypotheticalState,
    afterConfig,
    month,
    baselineConfig,
    afterConfig,
  );
  return { month, impact };
}
