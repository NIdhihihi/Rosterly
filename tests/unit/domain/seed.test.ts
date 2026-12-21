import { describe, expect, it } from 'vitest';
import {
  datesInMonth,
  deriveResourceModel,
  generate,
  severityCounts,
  weekSegments,
  weekdayIso,
} from '@/domain';
import * as dataset from '../../../seed/seed-dataset';
import { seedConfig, seedInputs } from '../../fixtures/mini';

describe('seed dataset checks', () => {
  it('TC-31 checks the dataset counts, links, values and baseline generate', () => {
    const config = seedConfig();
    const inputs = seedInputs();

    // 1. Employees, pods and leads.
    expect(dataset.employees.filter((employee) => employee.isActive)).toHaveLength(34);
    expect(dataset.pods).toHaveLength(5);
    const employeeIds = new Set(dataset.employees.map((employee) => employee.id));
    for (const pod of dataset.pods) {
      expect(pod.isActive).toBe(true);
      expect(employeeIds.has(pod.leadEmployeeId)).toBe(true);
    }
    expect(dataset.employees.every((employee) => Boolean(employee.podId))).toBe(true);

    // 2. Reference data.
    expect(dataset.processTypes.filter((item) => item.isActive)).toHaveLength(4);
    expect(dataset.brands.filter((item) => item.isActive)).toHaveLength(15);
    expect(dataset.brands).toHaveLength(15);
    expect(dataset.calendarProfiles).toHaveLength(3);
    expect(dataset.calendarProfiles.every((profile) => profile.days.length === 7)).toBe(true);

    // 3. Resource model.
    const models = deriveResourceModel(config);
    expect(models.filter((model) => model.model === 'SINGLE_RESOURCE')).toHaveLength(12);
    expect(models.filter((model) => model.model === 'MULTI_RESOURCE')).toHaveLength(3);
    expect(
      models.find((model) => model.brandId === 'brand-novaskin')?.regularEmployeeIds,
    ).toHaveLength(3);
    expect(
      models.find((model) => model.brandId === 'brand-kaya-care')?.regularEmployeeIds,
    ).toHaveLength(3);
    expect(
      models.find((model) => model.brandId === 'brand-rootly')?.regularEmployeeIds,
    ).toHaveLength(2);

    // 4. Assignments and process values.
    const regularAssignments = dataset.assignments.filter((assignment) => !assignment.isBackupOnly);
    for (const brand of dataset.brands) {
      const brandProcessIds = new Set(
        dataset.processes
          .filter((process) => process.brandId === brand.id)
          .map((process) => process.id),
      );
      expect(
        regularAssignments.some((assignment) => brandProcessIds.has(assignment.processId)),
      ).toBe(true);
    }
    expect(
      regularAssignments.filter((assignment) => assignment.processId === 'proc-novaskin-cs'),
    ).toHaveLength(2);
    expect(dataset.processes.some((process) => process.minStaffDefault >= 2)).toBe(true);
    const rohanBrands = new Set(
      regularAssignments
        .filter((assignment) => assignment.employeeId === 'emp-003')
        .map(
          (assignment) =>
            dataset.processes.find((process) => process.id === assignment.processId)?.brandId,
        ),
    );
    expect(rohanBrands.size).toBe(2);

    // 5. Calendar usage.
    const usedCalendars = new Set(dataset.processes.map((process) => process.calendarProfileId));
    expect(usedCalendars.size).toBe(3);
    expect(
      new Set(
        dataset.processes
          .filter((process) => process.brandId === 'brand-novaskin')
          .map((process) => process.calendarProfileId),
      ).size,
    ).toBe(2);
    expect(
      new Set(
        dataset.processes
          .filter((process) => process.brandId === 'brand-kaya-care')
          .map((process) => process.calendarProfileId),
      ).size,
    ).toBe(3);

    // 6. Backup-only coverage and same-pod candidate.
    const backupByType = new Set(
      dataset.assignments
        .filter((assignment) => assignment.isBackupOnly)
        .map(
          (assignment) =>
            dataset.processes.find((process) => process.id === assignment.processId)?.processTypeId,
        ),
    );
    expect(backupByType.size).toBe(4);
    const nisha = dataset.employees.find((employee) => employee.id === 'emp-008');
    const priya = dataset.employees.find((employee) => employee.id === 'emp-020');
    expect(priya?.podId).toBe(nisha?.podId);

    // 7. Availability inputs.
    expect(dataset.leaves.filter((item) => item.status === 'APPROVED')).toHaveLength(5);
    expect(dataset.leaves.filter((item) => item.status === 'REQUESTED')).toHaveLength(3);
    expect(dataset.leaves.filter((item) => item.status === 'REJECTED')).toHaveLength(1);
    expect(dataset.leaves.filter((item) => item.status === 'CANCELLED')).toHaveLength(1);
    expect(dataset.compOffs.filter((item) => item.status === 'APPROVED')).toHaveLength(2);
    expect(dataset.compOffs.filter((item) => item.status === 'REQUESTED')).toHaveLength(1);
    expect(dataset.unavailabilities).toHaveLength(2);

    // 8. Overrides.
    expect(dataset.requirementOverrides).toHaveLength(4);
    expect(dataset.requirementOverrides.filter((item) => item.scope === 'DATE')).toHaveLength(3);
    expect(dataset.requirementOverrides.filter((item) => item.scope === 'WEEKDAY')).toHaveLength(1);
    for (const item of dataset.requirementOverrides) {
      expect(item.operates !== null || item.minStaff !== null).toBe(true);
      if (item.scope === 'DATE') {
        expect(item.date).not.toBeNull();
        expect(item.weekday).toBeNull();
      } else {
        expect(item.weekday).not.toBeNull();
        expect(item.date).toBeNull();
      }
    }

    // 9. Settings.
    expect(dataset.settings).toEqual({
      weekStartsOn: 1,
      timezone: 'Asia/Kolkata',
      defaultWeeklyOffsPerWeek: 1,
      nonOperatingWeekdaysCountTowardWeeklyOff: true,
      generatorUsesBackupCover: true,
      defaultCoverAllocationPercent: 50,
      maxRepairIterations: 500,
      suggestionsPerConflict: 5,
      autoRepairOnInputChange: false,
    });

    // 10. Holidays.
    expect([...dataset.holidayDates].sort()).toEqual(['2026-12-25', '2027-01-01', '2027-01-26']);

    // 11. Baseline FULL generate for December 2026.
    const result = generate(config, inputs, { month: '2026-12', mode: 'FULL' });
    expect(result.roster.entries).toHaveLength(34 * 31);
    const counts = severityCounts(result.conflicts);
    expect(counts).toEqual({ errors: 5, warnings: counts.warnings, info: 12 });
    expect(counts.warnings).toBeLessThanOrEqual(5);

    const errors = result.conflicts.filter(
      (conflict) => conflict.severity === 'ERROR' && !conflict.isRollup,
    );
    expect(errors).toHaveLength(5);
    expect(new Set(errors.map((conflict) => conflict.code))).toEqual(
      new Set(['NO_COVERAGE', 'BELOW_MINIMUM', 'INFEASIBLE_REQUIREMENT']),
    );
    const bloomCs = errors.find(
      (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.processId === 'proc-bloom-cs',
    );
    expect(bloomCs?.scope.date).toBe('2026-12-10');
    expect(bloomCs?.causes).toContainEqual({ type: 'LEAVE', employeeId: 'emp-008' });
    expect(bloomCs?.suggestions[0]?.type).toBe('BACKUP_COVER');
    expect(bloomCs?.suggestions[0]?.summaryParams.employeeName).toBe('Priya Sen');

    const bloomAcc = errors.find(
      (conflict) =>
        conflict.code === 'NO_COVERAGE' && conflict.scope.processId === 'proc-bloom-acc',
    );
    expect(bloomAcc?.scope.date).toBe('2026-12-10');
    expect(bloomAcc?.suggestions[0]?.summaryParams.employeeName).toBe('Nikhil Jain');

    const nova = errors.find(
      (conflict) =>
        conflict.code === 'BELOW_MINIMUM' && conflict.scope.processId === 'proc-novaskin-cs',
    );
    expect(nova?.scope.date).toBe('2026-12-15');
    expect(nova?.explanationParams).toMatchObject({ available: 1, required: 2 });
    expect(nova?.causes).toContainEqual({ type: 'LEAVE', employeeId: 'emp-001' });
    expect(nova?.suggestions[0]?.summaryParams.employeeName).toBe('Sneha Reddy');

    const kayaNdr = errors.find(
      (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.processId === 'proc-kaya-ndr',
    );
    expect(kayaNdr?.scope.date).toBe('2026-12-18');
    expect(kayaNdr?.causes).toContainEqual({ type: 'UNAVAILABLE', employeeId: 'emp-005' });
    expect(kayaNdr?.suggestions[0]?.summaryParams.employeeName).toBe('Sameer Ali');

    const glow = errors.find(
      (conflict) =>
        conflict.code === 'INFEASIBLE_REQUIREMENT' &&
        conflict.scope.processId === 'proc-glowmint-cs',
    );
    expect(glow?.scope.date).toBe('2026-12-31');
    expect(glow?.explanationParams).toMatchObject({ required: 2, assigned: 1 });
    expect(
      glow?.suggestions.some(
        (suggestion) =>
          suggestion.type === 'ADD_ASSIGNMENT' || suggestion.type === 'MANUAL_ESCALATION',
      ),
    ).toBe(true);

    expect(result.conflicts.some((conflict) => conflict.code === 'CROSS_BRAND_GAP')).toBe(false);
    expect(
      result.conflicts.some(
        (conflict) =>
          conflict.code === 'WEEKLY_OFF_QUOTA_VIOLATION' ||
          conflict.code === 'UNSTAFFED_PROCESS' ||
          conflict.code === 'OVERLAPPING_ASSIGNMENT',
      ),
    ).toBe(false);

    const infos = result.conflicts.filter(
      (conflict) => conflict.code === 'SINGLE_POINT_OF_FAILURE',
    );
    expect(infos).toHaveLength(12);
    expect(infos.every((conflict) => conflict.severity === 'INFO')).toBe(true);

    // Fixed weekly offs and locked calendar states on Sundays.
    const devSundays = result.roster.entries.filter(
      (entry) =>
        entry.employeeId === 'emp-013' &&
        ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27'].includes(entry.date),
    );
    expect(devSundays.find((entry) => entry.date === '2026-12-06')?.status).toBe('LEAVE');
    expect(devSundays.find((entry) => entry.date === '2026-12-20')?.status).toBe('UNAVAILABLE');
    expect(devSundays.find((entry) => entry.date === '2026-12-13')).toMatchObject({
      status: 'NON_OPERATING',
      origin: 'INPUT_LOCKED',
    });
    const ananyaSundays = result.roster.entries.filter(
      (entry) =>
        entry.employeeId === 'emp-007' &&
        ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27'].includes(entry.date),
    );
    expect(ananyaSundays.every((entry) => entry.status !== 'WORKING')).toBe(true);
    const aaravSundays = result.roster.entries.filter(
      (entry) => entry.employeeId === 'emp-001' && entry.status === 'WEEKLY_OFF',
    );
    expect(aaravSundays.length).toBeGreaterThanOrEqual(2);

    // Kaya Care ACC operates on 25 Dec and Rohan is working.
    expect(
      result.roster.entries.find(
        (entry) => entry.employeeId === 'emp-003' && entry.date === '2026-12-25',
      )?.status,
    ).toBe('WORKING');
  });

  it('TC-43 produces the documented baseline, enforces HC-03 per segment, and never moves fixed offs', () => {
    const config = seedConfig();
    const inputs = seedInputs();
    const result = generate(config, inputs, { month: '2026-12', mode: 'FULL' });
    const errors = result.conflicts.filter(
      (conflict) => conflict.severity === 'ERROR' && !conflict.isRollup,
    );
    expect(errors).toHaveLength(5);
    expect(new Set(errors.map((conflict) => conflict.code))).toEqual(
      new Set(['NO_COVERAGE', 'BELOW_MINIMUM', 'INFEASIBLE_REQUIREMENT']),
    );
    const infos = result.conflicts.filter(
      (conflict) => conflict.code === 'SINGLE_POINT_OF_FAILURE',
    );
    expect(infos).toHaveLength(12);
    expect(infos.every((conflict) => conflict.severity === 'INFO')).toBe(true);
    expect(
      result.conflicts.some(
        (conflict) =>
          conflict.severity === 'ERROR' &&
          !['NO_COVERAGE', 'BELOW_MINIMUM', 'INFEASIBLE_REQUIREMENT'].includes(conflict.code),
      ),
    ).toBe(false);

    const segments = weekSegments(datesInMonth('2026-12'), config.settings.weekStartsOn);
    const quotaViolations = result.conflicts.filter(
      (conflict) => conflict.code === 'WEEKLY_OFF_QUOTA_VIOLATION',
    );
    for (const employee of config.employees.filter(
      (item) => item.isActive && item.weeklyOffPolicy === 'FLEXIBLE',
    )) {
      const quota = employee.weeklyOffsPerWeek ?? config.settings.defaultWeeklyOffsPerWeek;
      if (quota <= 0) continue;
      for (const segment of segments) {
        const required =
          segment.dates.length === 7 ? quota : Math.floor((quota * segment.dates.length) / 7);
        const rest = segment.dates.filter((date) => {
          const status = result.roster.entries.find(
            (entry) => entry.employeeId === employee.id && entry.date === date,
          )?.status;
          return (
            status === 'WEEKLY_OFF' ||
            status === 'LEAVE' ||
            status === 'COMP_OFF' ||
            status === 'UNAVAILABLE' ||
            (status === 'NON_OPERATING' && config.settings.nonOperatingWeekdaysCountTowardWeeklyOff)
          );
        }).length;
        if (rest < required) {
          expect(
            quotaViolations.some((conflict) => conflict.scope.employeeId === employee.id),
          ).toBe(true);
        }
      }
    }

    for (const employee of config.employees.filter(
      (item) => item.isActive && item.weeklyOffPolicy === 'FIXED_DAYS',
    )) {
      for (const entry of result.roster.entries.filter(
        (item) => item.employeeId === employee.id && item.status === 'WEEKLY_OFF',
      )) {
        expect(employee.fixedWeeklyOffWeekdays).toContain(weekdayIso(entry.date));
      }
    }

    const shortfalls = result.conflicts.filter(
      (conflict) => conflict.code === 'NO_COVERAGE' || conflict.code === 'BELOW_MINIMUM',
    );
    expect(
      shortfalls.some((conflict) => conflict.causes.some((cause) => cause.type === 'WEEKLY_OFF')),
    ).toBe(false);
  });
});
