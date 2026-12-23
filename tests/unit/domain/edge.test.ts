import { describe, expect, it } from 'vitest';
import {
  computeCoverage,
  datesInMonth,
  generate,
  resolveDayStatus,
  resolveLockedEntries,
  validate,
  weekSegments,
  weekdayIso,
} from '@/domain';
import {
  backupOnlyConfig,
  closedDayWithCoverConfig,
  fixedSoleEmployeeOnOperatingConfig,
  fixedWeekdayOnClosedHolidayConfig,
  manualOffConfig,
  noInputs,
  overlapNoShiftConfig,
  quotaConfig,
  sharedEmployeeTwoBrandsConfig,
  singleResource365Config,
  twoHeadcountConfig,
  zeroMinStaffWithCoverConfig,
} from '../../fixtures/edge';
import { makeCalendar, makeConfig, makeEmployee, makePod, makeRoster } from '../../fixtures/mini';

function offsIn(config: ReturnType<typeof quotaConfig>, result: ReturnType<typeof generate>) {
  const segments = weekSegments(datesInMonth(result.roster.month), config.settings.weekStartsOn);
  return segments.map((segment) => ({
    length: segment.dates.length,
    dates: segment.dates,
    offs: result.roster.entries.filter(
      (entry) =>
        entry.employeeId === 'e1' &&
        entry.status === 'WEEKLY_OFF' &&
        segment.dates.includes(entry.date),
    ).length,
  }));
}

describe('edge cases', () => {
  it('TC-21 floors required rest for a 2-day partial week segment and gives 2 offs in full weeks', () => {
    // August 2026 starts on Saturday: the first segment is 2 days, the last is 1 day.
    const config = quotaConfig(2);
    const result = generate(config, noInputs, { month: '2026-08', mode: 'FULL' });
    const segments = offsIn(config, result);
    expect(segments[0]).toMatchObject({ length: 2, offs: 0 });
    expect(segments[segments.length - 1]).toMatchObject({ length: 1, offs: 0 });
    for (const segment of segments.filter((item) => item.length === 7)) {
      expect(segment.offs).toBe(2);
    }
  });

  it('TC-21 floors the first 6-day segment of December as floor(2 x 6 / 7) = 1', () => {
    const config = quotaConfig(2);
    const result = generate(config, noInputs, { month: '2026-12', mode: 'FULL' });
    const segments = offsIn(config, result);
    expect(segments[0]).toMatchObject({ length: 6, offs: 1 });
    for (const segment of segments.filter((item) => item.length === 7)) {
      expect(segment.offs).toBe(2);
    }
    // Offs only exist inside the viewed month, never carried over from another month.
    expect(result.roster.entries.every((entry) => entry.date.startsWith('2026-12'))).toBe(true);
  });

  it('TC-33 covers a single-resource 365-day process with backup cover, or flags a quota violation', () => {
    const withCover = generate(singleResource365Config(true), noInputs, {
      month: '2026-12',
      mode: 'FULL',
    });
    expect(
      withCover.roster.covers.some(
        (cover) =>
          cover.processId === 'p1' && cover.employeeId === 'backup' && cover.origin === 'GENERATED',
      ),
    ).toBe(true);
    expect(
      withCover.conflicts.some((conflict) => conflict.code === 'WEEKLY_OFF_QUOTA_VIOLATION'),
    ).toBe(false);
    expect(
      computeCoverage(withCover.roster, singleResource365Config(true)).cells.some(
        (cell) => cell.processId === 'p1' && cell.status === 'GAP',
      ),
    ).toBe(false);

    const withoutCover = generate(singleResource365Config(false), noInputs, {
      month: '2026-12',
      mode: 'FULL',
    });
    expect(withoutCover.roster.covers).toHaveLength(0);
    expect(
      withoutCover.conflicts.some(
        (conflict) =>
          conflict.code === 'WEEKLY_OFF_QUOTA_VIOLATION' && conflict.severity === 'ERROR',
      ),
    ).toBe(true);
    expect(
      computeCoverage(withoutCover.roster, singleResource365Config(false)).cells.some(
        (cell) => cell.processId === 'p1' && cell.status === 'GAP',
      ),
    ).toBe(false);
  });

  it('TC-05 keeps PUBLIC_HOLIDAY on a fixed off weekday when the calendar is closed, with no error', () => {
    const config = fixedWeekdayOnClosedHolidayConfig();
    const result = generate(config, noInputs, { month: '2026-12', mode: 'FULL' });
    expect(
      result.roster.entries.find(
        (entry) => entry.employeeId === 'fixed' && entry.date === '2026-12-25',
      ),
    ).toMatchObject({ status: 'PUBLIC_HOLIDAY', origin: 'INPUT_LOCKED' });
    expect(
      result.roster.entries.find(
        (entry) => entry.employeeId === 'fixed' && entry.date === '2026-12-04',
      ),
    ).toMatchObject({ status: 'WEEKLY_OFF', origin: 'GENERATED' });
    expect(result.conflicts.filter((conflict) => conflict.severity === 'ERROR')).toHaveLength(0);
  });

  it('TC-04 keeps a fixed off on a sole-employee operating day and flags NO_COVERAGE without moving it', () => {
    const config = fixedSoleEmployeeOnOperatingConfig();
    const result = generate(config, noInputs, { month: '2026-12', mode: 'FULL' });
    for (const sunday of ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27']) {
      expect(
        result.roster.entries.find(
          (entry) => entry.employeeId === 'fixed' && entry.date === sunday,
        ),
      ).toMatchObject({ status: 'WEEKLY_OFF', origin: 'GENERATED' });
      const shortfall = result.conflicts.find(
        (conflict) =>
          conflict.code === 'NO_COVERAGE' &&
          conflict.scope.processId === 'p1' &&
          conflict.scope.date === sunday,
      );
      expect(shortfall).toBeDefined();
      expect(shortfall?.causes).toContainEqual({ type: 'WEEKLY_OFF', employeeId: 'fixed' });
    }
  });

  it('TC-16 generates every day of leap February and a 31-day month without date overflow', () => {
    const config = quotaConfig(0);
    const leap = generate(config, noInputs, { month: '2028-02', mode: 'FULL' });
    expect(leap.roster.entries).toHaveLength(2 * 29);
    expect(
      leap.roster.entries.some((entry) => entry.date === '2028-02-29' && entry.employeeId === 'e1'),
    ).toBe(true);
    expect(leap.roster.entries.every((entry) => entry.date <= '2028-02-29')).toBe(true);

    const long = generate(config, noInputs, { month: '2027-01', mode: 'FULL' });
    expect(long.roster.entries).toHaveLength(2 * 31);
    expect(long.roster.entries.some((entry) => entry.date === '2027-01-31')).toBe(true);
    expect(long.roster.entries.every((entry) => entry.date <= '2027-01-31')).toBe(true);
  });

  it('TC-02 flags both brands and one rollup when a shared employee is off and both brands need them', () => {
    const config = sharedEmployeeTwoBrandsConfig();
    const roster = makeRoster(config, '2026-12', { 'e1|2026-12-16': { status: 'WEEKLY_OFF' } });
    const conflicts = validate(roster, config);
    const shortfalls = conflicts.filter(
      (conflict) =>
        conflict.code === 'NO_COVERAGE' &&
        conflict.scope.date === '2026-12-16' &&
        !conflict.isRollup,
    );
    expect(shortfalls).toHaveLength(2);
    expect(shortfalls.map((item) => item.scope.processId).sort()).toEqual(['p1', 'p2']);
    const rollups = conflicts.filter((conflict) => conflict.code === 'CROSS_BRAND_GAP');
    expect(rollups).toHaveLength(1);
    expect(rollups[0]).toMatchObject({
      isRollup: true,
      scope: { date: '2026-12-16', employeeId: 'e1', brandIds: ['b1', 'b2'] },
      causes: [{ type: 'WEEKLY_OFF', employeeId: 'e1' }],
    });
  });

  it('TC-15 raises COVER_NOT_REQUIRED for a cover on a non-operating day and ignores it in coverage and HC-05', () => {
    const config = closedDayWithCoverConfig();
    const roster = makeRoster(config, '2026-12', {}, [
      {
        processId: 'p1',
        employeeId: 'e1',
        date: '2026-12-06',
        allocationPercent: 50,
        origin: 'MANUAL',
      },
    ]);
    const conflicts = validate(roster, config);
    expect(
      conflicts.some(
        (conflict) =>
          conflict.code === 'COVER_NOT_REQUIRED' &&
          conflict.severity === 'WARNING' &&
          conflict.scope.processId === 'p1' &&
          conflict.scope.date === '2026-12-06',
      ),
    ).toBe(true);
    expect(
      conflicts.some(
        (conflict) =>
          conflict.code === 'OVERLAPPING_ASSIGNMENT' && conflict.scope.date === '2026-12-06',
      ),
    ).toBe(false);
    const cell = computeCoverage(roster, config).cells.find(
      (item) => item.processId === 'p1' && item.date === '2026-12-06',
    );
    expect(cell).toMatchObject({
      required: 0,
      available: 0,
      availableEmployeeIds: [],
      status: 'NOT_REQUIRED',
    });
  });

  it('TC-15 raises COVER_NOT_REQUIRED when a minStaff 0 override is set and a cover exists', () => {
    const config = zeroMinStaffWithCoverConfig();
    const roster = makeRoster(config, '2026-12', {}, [
      {
        processId: 'p1',
        employeeId: 'backup',
        date: '2026-12-16',
        allocationPercent: 50,
        origin: 'MANUAL',
      },
    ]);
    const conflicts = validate(roster, config);
    expect(
      conflicts.some(
        (conflict) =>
          conflict.code === 'COVER_NOT_REQUIRED' &&
          conflict.severity === 'WARNING' &&
          conflict.scope.processId === 'p1' &&
          conflict.scope.date === '2026-12-16',
      ),
    ).toBe(true);
    const cell = computeCoverage(roster, config).cells.find(
      (item) => item.processId === 'p1' && item.date === '2026-12-16',
    );
    expect(cell).toMatchObject({ required: 0, status: 'NOT_REQUIRED' });
  });

  it('TC-10 flags OVERLAPPING_ASSIGNMENT for 60% + 50% when one process has no shift window', () => {
    const config = overlapNoShiftConfig();
    const conflicts = validate(makeRoster(config, '2026-12'), config);
    expect(
      conflicts.some(
        (conflict) =>
          conflict.code === 'OVERLAPPING_ASSIGNMENT' &&
          conflict.scope.employeeId === 'e1' &&
          conflict.scope.date === '2026-12-16',
      ),
    ).toBe(true);
  });

  it('TC-06 resolves two overlapping approved leaves to one LEAVE status with no extra error', () => {
    const config = makeConfig({
      brands: [],
      processTypes: [],
      pods: [makePod('pod-1')],
      calendarProfiles: [makeCalendar('always')],
      processes: [],
      employees: [makeEmployee('e1')],
      assignments: [],
    });
    const dates = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
    const inputs = {
      leaves: [
        {
          id: 'l1',
          employeeId: 'e1',
          startDate: '2026-12-10',
          endDate: '2026-12-12',
          status: 'APPROVED' as const,
        },
        {
          id: 'l2',
          employeeId: 'e1',
          startDate: '2026-12-11',
          endDate: '2026-12-13',
          status: 'APPROVED' as const,
        },
      ],
      compOffs: [],
      unavailability: [],
    };
    const locked = resolveLockedEntries(config, inputs, dates);
    expect(locked).toHaveLength(4);
    expect(new Set(locked.map((entry) => entry.date)).size).toBe(4);
    expect(locked.every((entry) => entry.status === 'LEAVE')).toBe(true);
    const roster = makeRoster(config, '2026-12', {
      'e1|2026-12-10': { status: 'LEAVE', origin: 'INPUT_LOCKED' },
      'e1|2026-12-11': { status: 'LEAVE', origin: 'INPUT_LOCKED' },
      'e1|2026-12-12': { status: 'LEAVE', origin: 'INPUT_LOCKED' },
      'e1|2026-12-13': { status: 'LEAVE', origin: 'INPUT_LOCKED' },
    });
    expect(
      validate(roster, config).filter((conflict) => conflict.severity === 'ERROR'),
    ).toHaveLength(0);
  });

  it('TC-32 counts two 50% employees as two heads against requirement 2 (AT_MINIMUM)', () => {
    const config = twoHeadcountConfig();
    const roster = makeRoster(config, '2026-12');
    const cell = computeCoverage(roster, config).cells.find(
      (item) => item.processId === 'p1' && item.date === '2026-12-15',
    );
    expect(cell).toMatchObject({
      required: 2,
      available: 2,
      status: 'AT_MINIMUM',
      availableEmployeeIds: ['e1', 'e2'],
    });
  });

  it('TC-20 replaces a manual off when FULL generate runs and respects the quota', () => {
    const config = manualOffConfig();
    const existing = makeRoster(config, '2026-12', {
      'e1|2026-12-16': { status: 'WEEKLY_OFF', origin: 'MANUAL' },
    });
    const result = generate(config, noInputs, { month: '2026-12', mode: 'FULL', existing });
    expect(result.roster.entries.some((entry) => entry.origin === 'MANUAL')).toBe(false);
    expect(
      result.roster.entries.find(
        (entry) => entry.employeeId === 'e1' && entry.date === '2026-12-16',
      )?.origin,
    ).not.toBe('MANUAL');
    const segments = weekSegments(datesInMonth('2026-12'), config.settings.weekStartsOn);
    for (const segment of segments) {
      const required = segment.dates.length === 7 ? 1 : Math.floor((1 * segment.dates.length) / 7);
      const offs = result.roster.entries.filter(
        (entry) =>
          entry.employeeId === 'e1' &&
          entry.status === 'WEEKLY_OFF' &&
          segment.dates.includes(entry.date),
      ).length;
      expect(offs).toBe(required);
    }
  });

  it('TC-39 restores NON_OPERATING when a backup-only employee cover is removed', () => {
    const config = backupOnlyConfig();
    expect(resolveDayStatus(config, noInputs, 'backup', '2026-12-16')).toEqual({
      status: 'NON_OPERATING',
      origin: 'INPUT_LOCKED',
    });
    expect(
      resolveDayStatus(config, noInputs, 'backup', '2026-12-16', [
        {
          processId: 'p1',
          employeeId: 'backup',
          date: '2026-12-16',
          allocationPercent: 50,
          origin: 'MANUAL',
        },
      ]),
    ).toEqual({ status: 'WORKING', origin: 'MANUAL' });
    expect(resolveDayStatus(config, noInputs, 'backup', '2026-12-16')).toEqual({
      status: 'NON_OPERATING',
      origin: 'INPUT_LOCKED',
    });
  });

  it('TC-04 does not hardcode weekdays: a fixed off weekday follows the data', () => {
    const config = fixedSoleEmployeeOnOperatingConfig();
    const result = generate(config, noInputs, { month: '2026-12', mode: 'FULL' });
    const offs = result.roster.entries.filter(
      (entry) => entry.employeeId === 'fixed' && entry.status === 'WEEKLY_OFF',
    );
    expect(offs.length).toBeGreaterThan(0);
    expect(offs.every((entry) => weekdayIso(entry.date) === 7)).toBe(true);
  });
});
